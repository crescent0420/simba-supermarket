import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../config.js';
import type { Role } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';

export interface AccessPayload {
  sub: number;
  role: Role;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

// Access tokens are short-lived JWTs. Refresh tokens are random strings; only their
// SHA-256 hash is stored, so a database leak does not leak usable tokens.
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async issue(user: { id: number; role: Role }) {
    const accessToken = await this.jwt.signAsync({ sub: user.id, role: user.role } satisfies AccessPayload);
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + this.config.refreshTokenDays * 86_400_000),
      },
    });
    return { accessToken, refreshToken, expiresIn: this.config.accessTokenSeconds };
  }

  async verifyAccess(token: string): Promise<AccessPayload> {
    try {
      return await this.jwt.verifyAsync<AccessPayload>(token);
    } catch {
      throw new ApiError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');
    }
  }

  /** Revokes a valid refresh token and returns its user id, or throws 401. */
  async consumeRefresh(refreshToken: string): Promise<number> {
    const tokenHash = sha256(refreshToken);
    // Revoke and check in ONE statement, so two requests with the same token cannot both succeed.
    const revoked = await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
      data: { revokedAt: new Date() },
    });
    if (revoked.count !== 1) throw new ApiError('UNAUTHENTICATED', 'Your session has expired. Please log in again.');
    const stored = await this.prisma.refreshToken.findUniqueOrThrow({ where: { tokenHash } });
    return stored.userId;
  }

  async revoke(userId: number, refreshToken: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId, tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAll(userId: number) {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
