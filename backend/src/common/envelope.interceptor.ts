import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { map } from 'rxjs';

// Wraps every successful result as { success: true, data }, except 204 No Content.
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(map((data) => (res.statusCode === 204 ? undefined : { success: true, data: data ?? null })));
  }
}
