import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import type { AuthedRequest } from './current-user.js';
import { PERMISSION_KEY } from './require-permission.js';
import { type Permission, type RoleName, scopeFor } from './permissions.js';
import { TokenService } from './token.service.js';

// Suspended users may still browse, and look at their profile and orders; everything else is refused.
const ALLOWED_WHEN_SUSPENDED: Permission[] = ['catalogue.read', 'profile.manage', 'order.read'];

// Runs before every route:
// 1. find the route's permission (a route without one is refused, so none is forgotten)
// 2. work out the caller's role from the access token (no token = GUEST)
// 3. look the permission up in the matrix (src/auth/permissions.ts)
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const permission = this.reflector.getAllAndOverride<Permission | 'public' | undefined>(PERMISSION_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!permission) throw new ApiError('FORBIDDEN', 'This route has no permission set');
    if (permission === 'public') return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const header = req.headers.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      if (scopeFor(permission, 'GUEST')) return true;
      throw new ApiError('UNAUTHENTICATED', 'Please log in first');
    }

    const payload = await this.tokens.verifyAccess(token);
    // Read the user fresh, so a role change or suspension takes effect at once.
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new ApiError('UNAUTHENTICATED', 'Please log in again');

    const scope = scopeFor(permission, user.role as RoleName);
    if (!scope) {
      throw new ApiError('FORBIDDEN', `You do not have permission ${permission}`, { permission });
    }
    if (user.status === 'SUSPENDED' && !ALLOWED_WHEN_SUSPENDED.includes(permission)) {
      throw new ApiError('FORBIDDEN', 'This account is suspended', { permission });
    }
    if (scope === 'own-branch' && user.branchId === null) {
      throw new ApiError('FORBIDDEN', 'You are not assigned to a branch yet', { permission });
    }
    req.user = { id: user.id, role: user.role, status: user.status, branchId: user.branchId, scope };
    return true;
  }
}
