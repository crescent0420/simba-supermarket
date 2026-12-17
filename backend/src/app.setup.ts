import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import swaggerUi from 'swagger-ui-express';
import { APP_CONFIG, type AppConfig } from './config.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { EnvelopeInterceptor } from './common/envelope.interceptor.js';

// The API design from Step 3. The same file documents the API and validates every request.
export const OPENAPI_SPEC = join(__dirname, '..', '..', 'docs', 'api', 'openapi.yaml');

/**
 * Everything the app needs around the controllers. Used by main.ts and by the e2e tests,
 * so the tests run the exact same setup as production.
 * The app must be created with `bodyParser: false`: the JSON parser is added here,
 * before the validator, so the validator sees the parsed body.
 */
export function configureApp(app: NestExpressApplication) {
  const config = app.get<AppConfig>(APP_CONFIG);

  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: config.corsOrigin });

  // Basic security headers on every answer (the same idea as the "helmet" package, without a new
  // dependency: the API only returns JSON, plus the docs page).
  app.disable('x-powered-by'); // do not advertise that this is Express
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); // the browser must trust our Content-Type
    res.setHeader('X-Frame-Options', 'DENY'); // no other site can show our pages in a frame
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  // Health check for the hosting platform (Render calls it to see that the server is up).
  // It does not touch the database, so it never wakes a sleeping free database.
  app.use('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });
  app.useBodyParser('json', { limit: '100kb' });

  // Interactive API docs (not under /api/v1, so the validator ignores them).
  app.useStaticAssets(join(OPENAPI_SPEC, '..'), { prefix: '/api/spec/', index: false });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerOptions: { url: '/api/spec/openapi.yaml' } }));

  // Contract-first validation: a request that does not match openapi.yaml never reaches a controller.
  app.use(
    OpenApiValidator.middleware({
      apiSpec: OPENAPI_SPEC,
      validateRequests: { allowUnknownQueryParameters: false, coerceTypes: true, removeAdditional: false, allErrors: true },
      validateResponses: config.validateResponses,
      // The PermissionGuard checks tokens, using the role-permission matrix.
      validateSecurity: false,
      validateFormats: true,
    }),
  );

  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new EnvelopeInterceptor());
  app.enableShutdownHooks();
  return app;
}
