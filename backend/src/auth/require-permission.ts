import { SetMetadata } from '@nestjs/common';
import type { Permission } from './permissions.js';

export const PERMISSION_KEY = 'permission';

/**
 * Names the permission a route needs, exactly as in docs/api/openapi.yaml (`x-permission`).
 * 'public' means anyone, with or without a token.
 * Every route must have one: the guard refuses routes that forget it.
 */
export const RequirePermission = (permission: Permission | 'public') => SetMetadata(PERMISSION_KEY, permission);
