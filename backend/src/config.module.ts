import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from './config.js';

// Makes the settings from src/config.ts injectable everywhere with @Inject(APP_CONFIG).
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: loadConfig }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
