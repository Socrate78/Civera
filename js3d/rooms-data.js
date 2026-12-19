// Intérieurs accessibles. Les pièces sont isolées au sud de la ville dans la grille de navigation.
export const ROOMS = {
  donsbar: { name: 'The Don’s Bar', ox: 160, oz: 4, w: 10, d: 8, door: { x: 8, y: 27 }, exit: { x: 161, y: 4 } },
  appart: { name: 'Appartement', ox: 176, oz: 4, w: 8, d: 7, door: { x: 3, y: 27 }, exit: { x: 181, y: 4 } },
  pawnshop: { name: 'Pawn Shop', ox: 160, oz: 24, w: 10, d: 8, door: { x: 17, y: 27 }, exit: { x: 161, y: 24 } },
  barber_men: { name: 'Barber Club · Homme', ox: 176, oz: 24, w: 10, d: 8, door: { x: 42, y: 94 }, exit: { x: 177, y: 24 } },
  barber_women: { name: 'Salon Élégance · Femme', ox: 160, oz: 44, w: 10, d: 8, door: { x: 84, y: 94 }, exit: { x: 161, y: 44 } },
  clothing_store: { name: 'Vice Fashion · Boutique', ox: 176, oz: 44, w: 10, d: 8, door: { x: 124, y: 94 }, exit: { x: 177, y: 44 } },
  miami_club: { name: 'Miami Club · Nightlife', ox: 160, oz: 64, w: 14, d: 10, door: { x: 47, y: 27 }, exit: { x: 161, y: 64 } },
  vice_hotel: { name: 'Vice Hotel · Réception', ox: 176, oz: 64, w: 14, d: 12, door: { x: 40, y: 27 }, exit: { x: 177, y: 64 } },
  motel: { name: 'Sunset Motel · Réception', ox: 160, oz: 88, w: 14, d: 12, door: { x: 28, y: 13 }, exit: { x: 161, y: 88 } },
  hospital: { name: 'Hôpital · Vice Medical', ox: 200, oz: 4, w: 12, d: 10, door: { x: 53, y: 94 }, exit: { x: 201, y: 4 } },
  gym: { name: 'Vice Fitness · Salle de sport', ox: 176, oz: 88, w: 14, d: 12, door: { x: 151, y: 114 }, exit: { x: 177, y: 88 } }
};
export const ROOM_MIN_X = 160;
export function roomAt(x, y) {
  for (const [id, r] of Object.entries(ROOMS)) if (x >= r.ox && x < r.ox + r.w && y >= r.oz && y < r.oz + r.d) return id;
  return null;
}
