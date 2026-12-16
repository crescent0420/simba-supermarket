import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import { hashPassword, verifyPassword } from '../common/password.js';
import { coordinatePair } from '../common/coordinates.js';
import { addressView, userInclude, userView } from '../common/views.js';
import { TokenService } from '../auth/token.service.js';

export interface AddressInput {
  label: string;
  street: string;
  sector?: string;
  district: string;
  city?: string;
  instructions?: string;
  latitude?: number;
  longitude?: number;
  isDefault?: boolean;
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
  ) {}

  async getMe(userId: number) {
    return userView(await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userInclude }));
  }

  async updateMe(userId: number, input: { fullName?: string; email?: string | null }) {
    if (input.email) {
      const other = await this.prisma.user.findFirst({ where: { email: input.email, id: { not: userId } } });
      if (other) throw new ApiError('CONFLICT', 'An account with this email already exists', { field: 'email' });
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { fullName: input.fullName?.trim(), email: input.email },
      include: userInclude,
    });
    return userView(user);
  }

  /** Changing the password logs out every device (all refresh tokens are revoked). */
  async changePassword(userId: number, currentPassword: string, newPassword: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await verifyPassword(currentPassword, user.passwordHash))) {
      throw new ApiError('VALIDATION_FAILED', 'Some fields are invalid', [
        { field: 'currentPassword', message: 'Current password is wrong' },
      ]);
    }
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: await hashPassword(newPassword) } });
    await this.tokens.revokeAll(userId);
  }

  // ---------------------------------------------------------------- addresses
  async listAddresses(userId: number) {
    const rows = await this.prisma.address.findMany({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { id: 'asc' }] });
    return rows.map(addressView);
  }

  async createAddress(userId: number, input: AddressInput) {
    return this.prisma.$transaction(async (tx) => {
      // Only one default address: setting a new one clears the old one.
      if (input.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return addressView(await tx.address.create({ data: { ...this.clean(input), userId } }));
    });
  }

  async updateAddress(userId: number, addressId: number, input: AddressInput) {
    return this.prisma.$transaction(async (tx) => {
      // Looking up by id AND owner: someone else's address is simply "not found".
      const existing = await tx.address.findFirst({ where: { id: addressId, userId } });
      if (!existing) throw ApiError.notFound('Address');
      if (input.isDefault) await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      return addressView(await tx.address.update({ where: { id: addressId }, data: this.clean(input) }));
    });
  }

  async deleteAddress(userId: number, addressId: number) {
    const { count } = await this.prisma.address.deleteMany({ where: { id: addressId, userId } });
    if (count === 0) throw ApiError.notFound('Address');
  }

  /** The full address replaces the old one; missing optional fields are cleared. */
  private clean(input: AddressInput) {
    coordinatePair(input.latitude, input.longitude);
    return {
      label: input.label,
      street: input.street,
      sector: input.sector ?? null,
      district: input.district,
      city: input.city ?? 'Kigali',
      instructions: input.instructions ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      isDefault: input.isDefault ?? false,
    };
  }
}
