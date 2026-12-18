import { randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config.js';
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

// The two demo accounts behind the "Try the demo" buttons on the login page. They are created
// the first time someone uses them, with a long random password that nobody knows, so the only
// way in is the demo button. Their phone numbers cannot be registered by anyone else.
export type DemoAccount = 'buyer' | 'staff';
export const DEMO_ACCOUNTS = {
  buyer: { phone: '0799000001', fullName: 'Demo Shopper', role: 'BUYER' },
  staff: { phone: '0799000002', fullName: 'Demo Branch Staff', role: 'BRANCH_REP' },
} as const;
const DEMO_PHONES = new Set<string>(Object.values(DEMO_ACCOUNTS).map((a) => a.phone));

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly attempts: LoginAttempts,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Creates a BUYER account (staff are created by an admin) and logs it in. */
  async register(input: RegisterInput) {
    if (DEMO_PHONES.has(input.phone)) {
      throw new ApiError('CONFLICT', 'An account with this phone already exists', { field: 'phone' });
    }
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

  /**
   * Logs in as a demo account without a password, creating it on first use.
   * The demo branch rep works at the first active branch, so a visitor can try the staff dashboard.
   */
  async demoLogin(account: DemoAccount) {
    if (!this.config.demoLogin) throw new ApiError('NOT_FOUND', 'Demo login is turned off');
    const demo = DEMO_ACCOUNTS[account];
    let user = await this.prisma.user.findUnique({ where: { phone: demo.phone }, include: userInclude });
    if (!user) {
      const branch =
        demo.role === 'BRANCH_REP'
          ? await this.prisma.branch.findFirst({ where: { isActive: true }, orderBy: { id: 'asc' } })
          : null;
      if (demo.role === 'BRANCH_REP' && !branch) throw new ApiError('NOT_FOUND', 'There is no branch for the demo staff account');
      user = await this.prisma.user.upsert({
        where: { phone: demo.phone },
        update: {},
        create: {
          phone: demo.phone,
          fullName: demo.fullName,
          role: demo.role,
          branchId: branch?.id ?? null,
          passwordHash: await hashPassword(randomBytes(32).toString('hex')),
        },
        include: userInclude,
      });
    }
    // Never hand out an account that is not the demo one (for example a real account made
    // with this phone before the number was reserved).
    if (user.role !== demo.role || user.fullName !== demo.fullName) {
      throw new ApiError('CONFLICT', 'This demo account is not available');
    }
    return { ...(await this.tokens.issue(user)), user: userView(user) };
  }

  /** Swaps a refresh token for a new pair. The old refresh token stops working. */
  async refresh(refreshToken: string) {
    const userId = await this.tokens.consumeRefresh(refreshToken);
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: userInclude });
    return { ...(await this.tokens.issue(user)), user: userView(user) };
  }
}
