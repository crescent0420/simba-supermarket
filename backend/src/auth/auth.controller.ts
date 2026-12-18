import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { AuthService, type RegisterInput, type DemoAccount } from './auth.service.js';
import { TokenService } from './token.service.js';
import { Me, type CurrentUser } from './current-user.js';
import { RequirePermission } from './require-permission.js';

// Request bodies are already checked against openapi.yaml by express-openapi-validator,
// so the controllers only pass the values on.
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
  ) {}

  @Post('register')
  @RequirePermission('auth.register')
  register(@Body() body: RegisterInput) {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(200)
  @RequirePermission('auth.login')
  login(@Body() body: { phone: string; password: string }) {
    return this.auth.login(body.phone, body.password);
  }

  /** Logs in as the demo shopper or the demo branch rep, with no password (see AuthService.demoLogin). */
  @Post('demo')
  @HttpCode(200)
  @RequirePermission('auth.demo')
  demo(@Body() body: { account: DemoAccount }) {
    return this.auth.demoLogin(body.account);
  }

  @Post('refresh')
  @HttpCode(200)
  @RequirePermission('public')
  refresh(@Body() body: { refreshToken: string }) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @RequirePermission('profile.manage')
  async logout(@Me() me: CurrentUser, @Body() body: { refreshToken: string }) {
    await this.tokens.revoke(me.id, body.refreshToken);
  }
}
