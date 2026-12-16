import { ApiError } from './api-error.js';

// express-openapi-validator has already checked query values against openapi.yaml,
// but Express hands them over as strings. These helpers turn them into numbers and booleans.

export function optionalInt(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid');
  return n;
}

export function optionalBool(value: unknown): boolean | undefined {
  if (value === undefined || value === '') return undefined;
  return value === true || value === 'true';
}

export function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}
