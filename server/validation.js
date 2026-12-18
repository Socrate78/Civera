// Validation des coordonnées utilisées par le serveur multijoueur.
export const MAP_SIZE = 192;

export function isMapCoordinate(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < MAP_SIZE;
}
