import { ApiError } from './api-error.js';

/** A map position is both numbers or neither: half a position is a mistake. */
export function coordinatePair(latitude: number | null | undefined, longitude: number | null | undefined) {
  const hasLat = latitude !== undefined && latitude !== null;
  const hasLon = longitude !== undefined && longitude !== null;
  if (hasLat !== hasLon) {
    throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
      { field: hasLat ? 'longitude' : 'latitude', message: 'Send latitude and longitude together' },
    ]);
  }
}
