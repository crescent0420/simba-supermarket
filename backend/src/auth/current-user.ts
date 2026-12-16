import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { Role, UserStatus } from '../generated/prisma/client.js';
import type { Scope } from './permissions.js';

/** Who is calling, as worked out by the PermissionGuard. */
export interface CurrentUser {
  id: number;
  role: Role;
  status: UserStatus;
  branchId: number | null;
  /** The scope the matrix gives this role for the route's permission. */
  scope: Scope;
}

export type AuthedRequest = Request & { user?: CurrentUser };

/** Injects the logged-in user into a controller method. */
export const Me = createParamDecorator((_: unknown, ctx: ExecutionContext): CurrentUser => {
  // Undefined for guests on public routes such as the catalogue.
  return ctx.switchToHttp().getRequest<AuthedRequest>().user as CurrentUser;
});
