// Grille de navigation + A* (8 directions, sans couper les coins des obstacles).
export class NavGrid {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.blocked = new Uint8Array(w * h);
    this.dynamic = new Map(); // occupants mobiles (PNJ) : id -> {x,y}
    this.seats = new Map();   // cases assises : "x,y" -> {facing, z}
    this.exits = new Map();   // cases de sortie : "x,y" -> roomId
    this.triggers = new Map(); // cases qui ouvrent un menu : "x,y" -> 'panel:…' / 'plot:…'
    this.edges = new Set();   // murs entre deux cases voisines
  }
  blockEdge(ax, ay, bx, by) { this.edges.add(ax + ',' + ay + '>' + bx + ',' + by); this.edges.add(bx + ',' + by + '>' + ax + ',' + ay); }
  edgeBlocked(ax, ay, bx, by) { return this.edges.size > 0 && this.edges.has(ax + ',' + ay + '>' + bx + ',' + by); }
  // Peut-on passer de (x,y) à (x+dx,y+dy) ? (cases, murs, coins)
  canStep(x, y, dx, dy, ignoreId, allowGoalSeat) {
    const nx = x + dx, ny = y + dy;
    if (this.isBlocked(nx, ny, ignoreId) && !allowGoalSeat) return false;
    if (!dx || !dy) return !this.edgeBlocked(x, y, nx, ny);
    if (this.isBlocked(x + dx, y, ignoreId) || this.isBlocked(x, y + dy, ignoreId)) return false;
    return !this.edgeBlocked(x, y, x + dx, y) && !this.edgeBlocked(x + dx, y, nx, ny) && !this.edgeBlocked(x, y, x, y + dy) && !this.edgeBlocked(x, y + dy, nx, ny);
  }
  clear() { this.blocked.fill(0); this.seats.clear(); }
  seatAt(x, y) { return this.seats.get(x + ',' + y); }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  block(x, y, w = 1, d = 1) {
    for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) if (this.inside(i, j)) this.blocked[j * this.w + i] = 1;
  }
  isStaticBlocked(x, y) { return !this.inside(x, y) || this.blocked[y * this.w + x] === 1; }
  isBlocked(x, y, ignoreId) {
    if (this.isStaticBlocked(x, y)) return true;
    for (const [id, p] of this.dynamic) if (id !== ignoreId && p.x === x && p.y === y) return true;
    return false;
  }
  setOccupant(id, x, y) { this.dynamic.set(id, { x, y }); }
  occupiedBy(x, y, ignoreId) { for (const [id, p] of this.dynamic) if (id !== ignoreId && p.x === x && p.y === y) return id; return null; }

  findPath(sx, sy, tx, ty, ignoreId, four = false) {
    const seatGoal = this.seatAt(tx, ty) && !this.occupiedBy(tx, ty, ignoreId);
    if (!this.inside(tx, ty) || (!seatGoal && this.isBlocked(tx, ty, ignoreId))) return null;
    if (sx === tx && sy === ty) return [];
    const W = this.w, N = this.w * this.h;
    const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const weight = Math.max(Math.abs(sx-tx),Math.abs(sy-ty)) > 100 ? 1.12 : 1;
    const h = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return weight * (four ? dx + dy : Math.max(dx, dy) + 0.414 * Math.min(dx, dy)); };
    // tas binaire (f, index)
    const hf = [], hi = [];
    const push = (f, i) => { hf.push(f); hi.push(i); let k = hf.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [hf[p], hf[k]] = [hf[k], hf[p]]; [hi[p], hi[k]] = [hi[k], hi[p]]; k = p; } };
    const pop = () => { const i = hi[0], lf = hf.pop(), li = hi.pop(); if (hf.length) { hf[0] = lf; hi[0] = li; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hf.length && hf[l] < hf[m]) m = l; if (r < hf.length && hf[r] < hf[m]) m = r; if (m === k) break; [hf[m], hf[k]] = [hf[k], hf[m]]; [hi[m], hi[k]] = [hi[k], hi[m]]; k = m; } } return i; };
    const dirs = four ? [[1,0],[-1,0],[0,1],[0,-1]] : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    const s0 = sy * W + sx, goal = ty * W + tx;
    g[s0] = 0; push(h(sx, sy), s0);
    // Chaque case est clôturée au plus une fois ; aucune limite arbitraire sur les grands trajets.
    while (hf.length) {
      const cur = pop(); if (closed[cur]) continue; closed[cur] = 1;
      if (cur === goal) {
        const path = []; let k = cur;
        while (k !== s0) { path.unshift({ x: k % W, y: (k / W) | 0 }); k = came[k]; }
        return path;
      }
      const cx = cur % W, cy = (cur / W) | 0;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy; if (!this.inside(nx, ny)) continue;
        const ni = ny * W + nx; if (closed[ni]) continue;
        if (!this.canStep(cx, cy, dx, dy, ignoreId, ni === goal && seatGoal)) continue;
        const ng = g[cur] + (dx && dy ? 1.414 : 1);
        if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; push(ng + h(nx, ny), ni); }
      }
    }
    return null;
  }

  // Case libre accessible la plus proche d'une cible (pour parler à un PNJ derrière un comptoir, etc.).
  approach(sx, sy, tx, ty, range, ignoreId) {
    const cands = [];
    const r = Math.ceil(range);
    for (let j = ty - r; j <= ty + r; j++) for (let i = tx - r; i <= tx + r; i++) {
      if (i === tx && j === ty) continue;
      const d = Math.hypot(i - tx, j - ty);
      if (d <= range && !this.isBlocked(i, j, ignoreId)) cands.push({ x: i, y: j, d });
    }
    cands.sort((a, b) => (a.d - b.d) || (Math.hypot(a.x - sx, a.y - sy) - Math.hypot(b.x - sx, b.y - sy)));
    for (const c of cands) {
      if (c.x === sx && c.y === sy) return { tile: c, path: [] };
      const p = this.findPath(sx, sy, c.x, c.y, ignoreId);
      if (p) return { tile: c, path: p };
    }
    return null;
  }
}

