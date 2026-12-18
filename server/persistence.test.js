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

async function startServer(port, dataDir) {
  const child = spawn(process.execPath, ['index.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let output = '';
  child.stdout.on('data', chunk => { output += chunk.toString(); });
  child.stderr.on('data', chunk => { output += chunk.toString(); });
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw new Error('Server exited: ' + output);
    try {
      const response = await fetch('http://127.0.0.1:' + port + '/');
      if (response.ok) { ready = true; break; }
    } catch { /* wait for startup */ }
    await new Promise(resolveWait => setTimeout(resolveWait, 100));
  }
  assert.equal(ready, true, 'Server did not start: ' + output);
  const health = await fetch('http://127.0.0.1:' + port + '/health');
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'ok');
  return child;
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill('SIGTERM');
  await Promise.race([
    new Promise(resolveExit => child.once('exit', resolveExit)),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Server did not shut down cleanly')), 5000))
  ]);
  assert.equal(child.exitCode, 0);
}

async function connect(port) {
  const ws = new WebSocket('ws://127.0.0.1:' + port);
  await new Promise((resolveOpen, reject) => {
    ws.once('open', resolveOpen);
    ws.once('error', reject);
  });
  return ws;
}

function waitForAuth(ws) {
  return new Promise((resolveAuth, reject) => {
    const timer = setTimeout(() => reject(new Error('Authentication timed out')), 4000);
    ws.on('message', function onMessage(raw) {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (message.t !== 'auth') return;
      clearTimeout(timer);
      ws.off('message', onMessage);
      resolveAuth(message);
    });
  });
}

test('profile survives disconnect and a full server restart', async t => {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'civora-persistence-')) + '/';
  let server;
  let ws;
  t.after(async () => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.terminate();
    if (server && server.exitCode === null) await stopServer(server);
    rmSync(dataDir, { recursive: true, force: true });
  });

  server = await startServer(port, dataDir);
  ws = await connect(port);
  const firstAuth = waitForAuth(ws);
  ws.send(JSON.stringify({ t: 'register', name: 'PersistPlayer', pass: 'persist-password' }));
  assert.equal((await firstAuth).ok, true);

  ws.send(JSON.stringify({ t: 'pos', x: 159.5, y: 89.5, path: [], car: null }));
  await new Promise(resolveWait => setTimeout(resolveWait, 100));
  const clientClosed = new Promise(resolveClose => ws.once('close', resolveClose));
  ws.close();
  await clientClosed;
  await new Promise(resolveWait => setTimeout(resolveWait, 100));
  await stopServer(server);
  server = null;

  server = await startServer(port, dataDir);
  ws = await connect(port);
  const secondAuth = waitForAuth(ws);
  ws.send(JSON.stringify({ t: 'login', name: 'PersistPlayer', pass: 'persist-password' }));
  const restored = await secondAuth;
  assert.equal(restored.ok, true);
  assert.equal(restored.profile.x, 159);
  assert.equal(restored.profile.y, 89);
  ws.close();
});
