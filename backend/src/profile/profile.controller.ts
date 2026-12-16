import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { Me, type CurrentUser } from '../auth/current-user.js';
import { RequirePermission } from '../auth/require-permission.js';
import { ProfileService, type AddressInput } from './profile.service.js';

// Everything here works on the caller's own account only (scope "own"), so the user id
// always comes from the access token, never from the URL.
@Controller('me')
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Get()
  @RequirePermission('profile.manage')
  getMe(@Me() me: CurrentUser) {
    return this.profile.getMe(me.id);
  }

  @Patch()
  @RequirePermission('profile.manage')
  updateMe(@Me() me: CurrentUser, @Body() body: { fullName?: string; email?: string | null }) {
    return this.profile.updateMe(me.id, body);
  }

  @Post('change-password')
  @HttpCode(204)
  @RequirePermission('profile.manage')
  async changePassword(@Me() me: CurrentUser, @Body() body: { currentPassword: string; newPassword: string }) {
    await this.profile.changePassword(me.id, body.currentPassword, body.newPassword);
  }

  @Get('addresses')
  @RequirePermission('address.manage')
  listAddresses(@Me() me: CurrentUser) {
    return this.profile.listAddresses(me.id);
  }

  @Post('addresses')
  @RequirePermission('address.manage')
  createAddress(@Me() me: CurrentUser, @Body() body: AddressInput) {
    return this.profile.createAddress(me.id, body);
  }

  @Patch('addresses/:addressId')
  @RequirePermission('address.manage')
  updateAddress(@Me() me: CurrentUser, @Param('addressId', ParseIntPipe) addressId: number, @Body() body: AddressInput) {
    return this.profile.updateAddress(me.id, addressId, body);
  }

  @Delete('addresses/:addressId')
  @HttpCode(204)
  @RequirePermission('address.manage')
  async deleteAddress(@Me() me: CurrentUser, @Param('addressId', ParseIntPipe) addressId: number) {
    await this.profile.deleteAddress(me.id, addressId);
  }
}
