import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { ApiError, type ErrorCode } from './api-error.js';

// Turns every error into the one error envelope from the API design.
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Errors');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const error = this.toApiError(exception);
    if (error.status >= 500) this.logger.error(exception instanceof Error ? `${exception.message} ${JSON.stringify((exception as { errors?: unknown }).errors ?? '')}\n${exception.stack}` : exception);
    res.status(error.status).json({
      success: false,
      error: { code: error.code, message: error.message, ...(error.details !== undefined && { details: error.details }) },
    });
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof ApiError) return exception;

    // Errors from express-openapi-validator (request does not match openapi.yaml).
    const e = exception as { status?: number; errors?: { path: string; message: string }[]; message?: string; code?: string };
    if (e && Array.isArray(e.errors) && typeof e.status === 'number') {
      const code: ErrorCode = e.status === 404 ? 'NOT_FOUND' : e.status === 405 ? 'NOT_FOUND' : e.status === 401 ? 'UNAUTHENTICATED' : 'VALIDATION_FAILED';
      if (e.status >= 500) {
        // Details go to the server log (see catch()), never to the client.
        return new ApiError('INTERNAL_ERROR', 'Something went wrong');
      }
      return new ApiError(code, code === 'VALIDATION_FAILED' ? 'Some fields are invalid' : 'Not found',
        code === 'VALIDATION_FAILED' ? e.errors.map((x) => ({ field: x.path.replace(/^\/(body|query|params)\/?/, ''), message: x.message })) : undefined);
    }

    // Database rule violations that slipped past the services.
    if (e?.code === 'P2002') return new ApiError('CONFLICT', 'That value is already in use');
    if (e?.code === 'P2025') return new ApiError('NOT_FOUND', 'Not found');
    if (e?.code === 'P2003') return new ApiError('CONFLICT', 'A related record does not exist or is still in use');

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 404) return new ApiError('NOT_FOUND', 'Not found');
      if (status === 401) return new ApiError('UNAUTHENTICATED', exception.message);
      if (status === 403) return new ApiError('FORBIDDEN', exception.message);
      if (status < 500) return new ApiError('VALIDATION_FAILED', exception.message);
    }
    return new ApiError('INTERNAL_ERROR', 'Something went wrong');
  }
}
