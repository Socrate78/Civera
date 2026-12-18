// Intérieurs accessibles (données partagées client / serveur).
// Chaque pièce occupe une zone de la grille hors de la ville (x >= 110), invisible depuis la rue.
// door : case de la rue devant la porte du bâtiment ; exit : case de la pièce devant la porte de sortie.
export const ROOMS = {
  donsbar: { name: 'The Don’s Bar', ox: 110, oz: 4, w: 10, d: 8, door: { x: 8, y: 27 }, exit: { x: 111, y: 4 } },
  appart: { name: 'Appartement', ox: 126, oz: 4, w: 8, d: 7, door: { x: 3, y: 27 }, exit: { x: 131, y: 4 } },
  pawnshop: { name: 'Pawn Shop', ox: 110, oz: 24, w: 10, d: 8, door: { x: 17, y: 27 }, exit: { x: 111, y: 24 } }
};
export const ROOM_MIN_X = 110;
export function roomAt(x, y) {
  for (const [id, r] of Object.entries(ROOMS)) if (x >= r.ox && x < r.ox + r.w && y >= r.oz && y < r.oz + r.d) return id;
  return null;
}
