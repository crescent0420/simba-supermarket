import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../config.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LoginAttempts } from './login-attempts.js';
import { PermissionGuard } from './permission.guard.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.jwtSecret,
        signOptions: { expiresIn: config.accessTokenSeconds, algorithm: 'HS256' },
        // Only accept the algorithm we sign with (blocks "alg: none" style tricks).
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    // One shared counter of wrong passwords per phone number (see login-attempts.ts).
    {
      provide: LoginAttempts,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => new LoginAttempts(config.loginMaxFailures, config.loginLockMinutes),
    },
    // Registered as APP_GUARD, the PermissionGuard runs before every route in the app.
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
  exports: [TokenService],
})
export class AuthModule {}
