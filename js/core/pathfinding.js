// Grille de navigation + A* (8 directions, sans couper les coins des obstacles).
export class NavGrid {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.blocked = new Uint8Array(w * h);
    this.dynamic = new Map(); // occupants mobiles (PNJ) : id -> {x,y}
    this.seats = new Map();   // cases assises : "x,y" -> {facing, z}
    this.exits = new Map();   // cases de sortie : "x,y" -> roomId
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
    const W = this.w, key = (x, y) => y * W + x;
    const open = [{ x: sx, y: sy, g: 0, f: 0 }];
    const came = new Map(), gs = new Map([[key(sx, sy), 0]]);
    const h = (x, y) => { const dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    const dirs = four ? [[1,0],[-1,0],[0,1],[0,-1]] : [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
    let guard = 0;
    while (open.length && guard++ < 5000) {
      let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur.x === tx && cur.y === ty) {
        const path = [{ x: tx, y: ty }]; let k = key(tx, ty);
        while (came.has(k)) { const p = came.get(k); path.unshift(p); k = key(p.x, p.y); }
        path.shift(); // retire la case de départ
        return path;
      }
      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx, ny = cur.y + dy;
        const goal = nx === tx && ny === ty;
        if (this.isBlocked(nx, ny, ignoreId) && !(goal && seatGoal)) continue;
        if (dx && dy && (this.isBlocked(cur.x + dx, cur.y, ignoreId) || this.isBlocked(cur.x, cur.y + dy, ignoreId))) continue;
        const g = cur.g + (dx && dy ? 1.414 : 1), nk = key(nx, ny);
        if (g < (gs.get(nk) ?? Infinity)) {
          gs.set(nk, g); came.set(nk, { x: cur.x, y: cur.y });
          const ex = open.find(o => o.x === nx && o.y === ny);
          if (ex) { ex.g = g; ex.f = g + h(nx, ny); } else open.push({ x: nx, y: ny, g, f: g + h(nx, ny) });
        }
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
