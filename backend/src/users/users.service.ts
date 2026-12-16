import { Injectable } from '@nestjs/common';
import type { Prisma, Role, UserStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import { paging } from '../common/paging.js';
import { hashPassword } from '../common/password.js';
import { userInclude, userView } from '../common/views.js';
import type { CurrentUser } from '../auth/current-user.js';
import { TokenService } from '../auth/token.service.js';

export interface CreateStaffInput {
  phone: string;
  password: string;
  fullName: string;
  email?: string;
  role: 'BRANCH_REP' | 'ADMIN';
  branchId?: number;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async list(query: { q?: string; role?: Role; status?: UserStatus; page?: number; pageSize?: number }) {
    const { page, pageSize, skip, take } = paging(query);
    const where: Prisma.UserWhereInput = {
      ...(query.q && { OR: [{ fullName: { contains: query.q, mode: 'insensitive' } }, { phone: { contains: query.q } }] }),
      ...(query.role && { role: query.role }),
      ...(query.status && { status: query.status }),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({ where, include: userInclude, orderBy: { id: 'desc' }, skip, take }),
      this.prisma.user.count({ where }),
    ]);
    return { items: rows.map(userView), page, pageSize, total };
  }

  async createStaff(input: CreateStaffInput) {
    const branchId = await this.checkBranchForRole(input.role, input.branchId ?? null);
    const taken = await this.prisma.user.findFirst({
      where: { OR: [{ phone: input.phone }, ...(input.email ? [{ email: input.email }] : [])] },
    });
    if (taken) {
      const field = taken.phone === input.phone ? 'phone' : 'email';
      throw new ApiError('CONFLICT', `An account with this ${field} already exists`, { field });
    }
    const user = await this.prisma.user.create({
      data: {
        phone: input.phone,
        fullName: input.fullName.trim(),
        email: input.email ?? null,
        role: input.role,
        branchId,
        passwordHash: await hashPassword(input.password),
      },
      include: userInclude,
    });
    return userView(user);
  }

  /** Changes role and branch. The shop must always keep at least one active admin. */
  async changeRole(userId: number, role: Role, branchId: number | null | undefined) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User');
    const newBranchId = await this.checkBranchForRole(role, branchId ?? null);
    if (user.role === 'ADMIN' && role !== 'ADMIN' && user.status === 'ACTIVE') await this.requireAnotherActiveAdmin(userId);
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { role, branchId: newBranchId }, include: userInclude });
    return userView(updated);
  }

  /** Suspending logs the user out everywhere. Admins cannot suspend themselves or the last admin. */
  async setStatus(me: CurrentUser, userId: number, status: UserStatus) {
    if (userId === me.id) throw new ApiError('CONFLICT', 'You cannot change the status of your own account');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw ApiError.notFound('User');
    if (status === 'SUSPENDED' && user.role === 'ADMIN' && user.status === 'ACTIVE') await this.requireAnotherActiveAdmin(userId);
    const updated = await this.prisma.user.update({ where: { id: userId }, data: { status }, include: userInclude });
    if (status === 'SUSPENDED') await this.tokens.revokeAll(userId);
    return userView(updated);
  }

  /** A branch rep needs an open branch; every other role must have none (the database checks this too). */
  private async checkBranchForRole(role: Role, branchId: number | null) {
    if (role !== 'BRANCH_REP') {
      if (branchId !== null) {
        throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [{ field: 'branchId', message: 'Only branch reps have a branch' }]);
      }
      return null;
    }
    const branch = branchId === null ? null : await this.prisma.branch.findFirst({ where: { id: branchId, isActive: true } });
    if (!branch) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [{ field: 'branchId', message: 'A branch rep needs an open branch' }]);
    }
    return branch.id;
  }

  private async requireAnotherActiveAdmin(userId: number) {
    const others = await this.prisma.user.count({ where: { role: 'ADMIN', status: 'ACTIVE', id: { not: userId } } });
    if (others === 0) throw new ApiError('CONFLICT', 'This is the last active admin. Make someone else an admin first.');
  }
}
