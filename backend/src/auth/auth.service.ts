import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApiError } from '../common/api-error.js';
import { hashPassword, verifyPassword } from '../common/password.js';
import { userInclude, userView } from '../common/views.js';
import { LoginAttempts } from './login-attempts.js';
import { TokenService } from './token.service.js';

export interface RegisterInput {
  phone: string;
  password: string;
  fullName: string;
  email?: string;
}

// A real hash of a random password: used when the phone number is unknown, so a wrong
// phone takes as long as a wrong password and attackers cannot tell which one exists.
const DUMMY_HASH = hashPassword('not-a-real-password-' + Math.random());

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttempts,
  ) {}

  /** Creates a BUYER account (staff are created by an admin) and logs it in. */
  async register(input: RegisterInput) {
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
        passwordHash: await hashPassword(input.password),
      },
      include: userInclude,
    });
    return { ...(await this.tokens.issue(user)), user: userView(user) };
  }

  async login(phone: string, password: string) {
    // Refuse before checking the password, so a locked number cannot keep guessing.
    this.attempts.check(phone);
    // Count the attempt as a failure BEFORE the slow password check. Otherwise 100 requests
    // sent at the same moment would all pass check() before any failure was counted.
    this.attempts.recordFailure(phone);
    const user = await this.prisma.user.findUnique({ where: { phone }, include: userInclude });
    const ok = await verifyPassword(password, user?.passwordHash ?? (await DUMMY_HASH));
    if (!user || !ok) throw new ApiError('UNAUTHENTICATED', 'Phone number or password is wrong');
    this.attempts.recordSuccess(phone); // right password: forget the count
    return { ...(await this.tokens.issue(user)), user: userView(user) };
  }

  /** Swaps a refresh token for a new pair. The old refresh token stops working. */
  async refresh(refreshToken: string) {
    const userId = await this.tokens.consumeRefresh(refreshToken);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userInclude });
    return { ...(await this.tokens.issue(user)), user: userView(user) };
  }
}
