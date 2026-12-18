// Intérieurs accessibles. Les commerces sont reliés à leurs façades existantes dans zone.js.
// Les pièces sont construites hors de la zone visible de la ville, sur une grille réservée.
export const ROOMS = {
  donsbar: { name: 'The Don’s Bar', ox: 110, oz: 4, w: 10, d: 8, door: { x: 8, y: 27 }, exit: { x: 111, y: 4 } },
  appart: { name: 'Appartement', ox: 126, oz: 4, w: 8, d: 7, door: { x: 3, y: 27 }, exit: { x: 131, y: 4 } },
  billards: { name: 'Billards Club', ox: 110, oz: 14, w: 10, d: 8, door: { x: 12, y: 27 }, exit: { x: 111, y: 14 } },
  pawnshop: { name: 'Pawn Shop', ox: 110, oz: 24, w: 10, d: 8, door: { x: 17, y: 27 }, exit: { x: 111, y: 24 } },
  notte: { name: 'Club Notte', ox: 110, oz: 34, w: 10, d: 8, door: { x: 22, y: 27 }, exit: { x: 111, y: 34 } },
  boutique: { name: 'Boutique Vice', ox: 110, oz: 44, w: 10, d: 8, door: { x: 48, y: 13 }, exit: { x: 111, y: 44 } },
  hotel: { name: 'Vice Hotel — Hall', ox: 110, oz: 54, w: 10, d: 8, door: { x: 39, y: 27 }, exit: { x: 111, y: 54 } },
  miamiclub: { name: 'Miami Club', ox: 110, oz: 64, w: 10, d: 8, door: { x: 46, y: 27 }, exit: { x: 111, y: 64 } }
};
export const ROOM_MIN_X = 110;
export function roomAt(x, y) {
  for (const [id, r] of Object.entries(ROOMS)) if (x >= r.ox && x < r.ox + r.w && y >= r.oz && y < r.oz + r.d) return id;
  return null;
}
