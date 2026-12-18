// Validation des coordonnées et déplacements utilisés par le serveur multijoueur.
export const MAP_SIZE = 192;

export function isMapCoordinate(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < MAP_SIZE;
}

export function isMovementWithinLimit(fromX, fromY, toX, toY, elapsedSeconds, speed, margin = 2) {
  if (![fromX, fromY, toX, toY, elapsedSeconds, speed, margin].every(Number.isFinite)) return false;
  if (elapsedSeconds < 0 || speed < 0 || margin < 0) return false;
  const maxDistance = speed * Math.max(0.05, elapsedSeconds) + margin;
  return Math.hypot(toX - fromX, toY - fromY) <= maxDistance;
}
