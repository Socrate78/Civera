// Connexion au serveur multijoueur (WebSocket) avec reconnexion automatique.
export class Net {
  constructor(url, on) { this.url = url; this.on = on; this.ws = null; this.ready = false; this.queue = []; this.closedByUs = false; }
  connect() {
    return new Promise(res => {
      let done = false;
      const ws = this.ws = new WebSocket(this.url);
      const t = setTimeout(() => { if (!done) { done = true; res(false); try { ws.close(); } catch (e) { /* */ } } }, 5000);
      ws.onopen = () => { this.ready = true; if (!done) { done = true; clearTimeout(t); res(true); } };
      ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } this.on(m); };
      ws.onclose = () => { this.ready = false; if (!done) { done = true; clearTimeout(t); res(false); } if (!this.closedByUs) this.on({ t: 'disconnected' }); };
      ws.onerror = () => {};
    });
  }
  send(m) { if (this.ready && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
}
