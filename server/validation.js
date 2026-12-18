// Validation des coordonnées, déplacements et limites de débit du serveur multijoueur.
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

// Fenêtre fixe simple, stockée par connexion et par type d'action.
export function consumeWindowLimit(bucket, now, limit, windowMs) {
  if (!bucket || !Number.isFinite(now) || !Number.isInteger(limit) || limit < 1 ||
      !Number.isFinite(windowMs) || windowMs <= 0) return false;
  if (!Number.isFinite(bucket.startedAt) || now - bucket.startedAt >= windowMs || now < bucket.startedAt) {
    bucket.startedAt = now;
    bucket.count = 0;
  }
  if (bucket.count >= limit) return false;
  bucket.count++;
  return true;
}
