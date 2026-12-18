import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';

async function freePort() {
  const probe = createServer();
  await new Promise((resolveListen, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolveListen);
  });
  const port = probe.address().port;
  await new Promise(resolveClose => probe.close(resolveClose));
  return port;
}

function waitMessage(ws, predicate, timeout = 4000) {
  return new Promise((resolveMessage, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMessage);
      reject(new Error('Timed out waiting for expected WebSocket message'));
    }, timeout);
    function onMessage(raw) {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (!predicate(message)) return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolveMessage(message);
    }
    ws.on('message', onMessage);
  });
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolveOpen, reject) => {
    ws.once('open', resolveOpen);
    ws.once('error', reject);
  });
  return ws;
}

test('two clients authenticate, synchronize movement and exchange global chat', async t => {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'civora-integration-')) + '/';
  const server = spawn(process.execPath, ['index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverOutput = '';
  server.stdout.on('data', chunk => { serverOutput += chunk.toString(); });
  server.stderr.on('data', chunk => { serverOutput += chunk.toString(); });
  const sockets = [];
  t.after(async () => {
    for (const ws of sockets) if (ws.readyState === WebSocket.OPEN) ws.close();
    if (server.exitCode === null) {
      server.kill('SIGTERM');
      await new Promise(resolveExit => {
        if (server.exitCode !== null) return resolveExit();
        server.once('exit', resolveExit);
      });
    }
    rmSync(dataDir, { recursive: true, force: true });
  });

  let ready = false;
  for (let attempt = 0; attempt < 60; attempt++) {
    if (server.exitCode !== null) throw new Error('Server exited early: ' + serverOutput);
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/');
      if (response.ok) { ready = true; break; }
    } catch { /* server is still starting */ }
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  assert.equal(ready, true, 'server did not become ready: ' + serverOutput);

  const url = 'ws://127.0.0.1:' + port;
  const first = await connect(url); sockets.push(first);
  const firstAuth = waitMessage(first, m => m.t === 'auth');
  first.send(JSON.stringify({ t: 'register', name: 'TestPlayerOne', pass: 'test-password-1' }));
  assert.equal((await firstAuth).ok, true);

  const second = await connect(url); sockets.push(second);
  const secondAuth = waitMessage(second, m => m.t === 'auth');
  const joined = waitMessage(first, m => m.t === 'join');
  second.send(JSON.stringify({ t: 'register', name: 'TestPlayerTwo', pass: 'test-password-2' }));
  assert.equal((await secondAuth).ok, true);
  assert.equal((await joined).p.name, 'TestPlayerTwo');

  const movement = waitMessage(second, m => m.t === 'pos');
  first.send(JSON.stringify({ t: 'pos', x: 159.5, y: 89.5, path: [], car: null }));
  const moved = await movement;
  assert.equal(moved.x, 159.5);

  const correction = waitMessage(first, m => m.t === 'correct');
  let receivedTeleport = false;
  const onPosition = raw => {
    try { if (JSON.parse(raw.toString()).t === 'pos') receivedTeleport = true; } catch { /* ignore */ }
  };
  second.on('message', onPosition);
  first.send(JSON.stringify({ t: 'pos', x: 10, y: 10, path: [], car: null }));
  await correction;
  await new Promise(resolveWait => setTimeout(resolveWait, 150));
  second.off('message', onPosition);
  assert.equal(receivedTeleport, false, 'server broadcast an impossible teleport');

  const chat = waitMessage(second, m => m.t === 'chat' && m.text === 'Hello CIVORA');
  first.send(JSON.stringify({ t: 'chat', scope: 'global', text: 'Hello CIVORA' }));
  assert.equal((await chat).name, 'TestPlayerOne');

  const privateLimit = waitMessage(first, m => m.t === 'sys' && m.text.includes('messages privés'));
  for (let i = 0; i < 9; i++) first.send(JSON.stringify({ t: 'pm', to: 'TestPlayerTwo', text: 'Private ' + i }));
  assert.match((await privateLimit).text, /Trop de messages privés/);

  const reportLimit = waitMessage(first, m => m.t === 'sys' && m.text.includes('signalements'));
  for (let i = 0; i < 4; i++) first.send(JSON.stringify({ t: 'report', target: 'TestPlayerTwo', reason: 'Test report' }));
  assert.match((await reportLimit).text, /Limite de signalements atteinte/);
});
