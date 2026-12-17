// Projection isométrique 2:1.
// Coordonnées monde continues : la tuile (i, j) couvre [i, i+1) × [j, j+1).
// L'axe x part vers le bas-droite de l'écran, l'axe y vers le bas-gauche.
export const TW = 96;
export const TH = 48;

export function toScreen(x, y) {
  return { x: (x - y) * TW / 2, y: (x + y) * TH / 2 };
}

export function toWorld(sx, sy) {
  return { x: sy / TH + sx / TW, y: sy / TH - sx / TW };
}

// Profondeur de tri : plus la somme x+y est grande, plus l'objet est devant.
export function depthOf(x, y, bias = 0) {
  return (x + y) * 100 + bias;
}

// Choix de la vue (4 vues : face, profil droit, dos, profil gauche) selon la direction à l'écran.
export function facingFromDelta(dx, dy) {
  const sx = dx - dy, sy = dx + dy;
  if (Math.abs(sx) < 1e-6 && Math.abs(sy) < 1e-6) return null;
  const a = Math.atan2(sy, sx) * 180 / Math.PI;
  if (a > -150 && a <= -30) return 'north';
  if (a > -30 && a <= 60) return 'east';
  if (a > 60 && a <= 120) return 'south';
  return 'west';
}
