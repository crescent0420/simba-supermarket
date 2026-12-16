import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import type { Role, UserStatus } from '../generated/prisma/client.js';
import { Me, type CurrentUser } from '../auth/current-user.js';
import { RequirePermission } from '../auth/require-permission.js';
import { optionalInt, optionalString } from '../common/query.js';
import { UsersService, type CreateStaffInput } from './users.service.js';

// Admin-only account management (scope "all").
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('user.read')
  list(@Query() query: Record<string, unknown>) {
    return this.users.list({
      q: optionalString(query.q),
      role: optionalString(query.role) as Role | undefined,
      status: optionalString(query.status) as UserStatus | undefined,
      page: optionalInt(query.page),
      pageSize: optionalInt(query.pageSize),
    });
  }

  @Post('staff')
  @RequirePermission('staff.manage')
  createStaff(@Body() body: CreateStaffInput) {
    return this.users.createStaff(body);
  }

  @Patch(':userId/role')
  @RequirePermission('staff.manage')
  changeRole(@Param('userId', ParseIntPipe) userId: number, @Body() body: { role: Role; branchId?: number | null }) {
    return this.users.changeRole(userId, body.role, body.branchId);
  }

  @Patch(':userId/status')
  @RequirePermission('user.suspend')
  setStatus(@Me() me: CurrentUser, @Param('userId', ParseIntPipe) userId: number, @Body() body: { status: UserStatus; reason?: string }) {
    return this.users.setStatus(me, userId, body.status);
  }
}
