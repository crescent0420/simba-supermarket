// Every error leaves the API in the same envelope, and server details never reach the client.
import { BadRequestException, ForbiddenException, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import type { ArgumentsHost } from '@nestjs/common';
import { ApiExceptionFilter } from '../../src/common/api-exception.filter.js';
import { ApiError } from '../../src/common/api-error.js';

function send(exception: unknown) {
  const res = { statusCode: 0, body: undefined as unknown, status(code: number) { this.statusCode = code; return this; }, json(body: unknown) { this.body = body; return this; } };
  const host = { switchToHttp: () => ({ getResponse: () => res }) } as unknown as ArgumentsHost;
  new ApiExceptionFilter().catch(exception, host);
  return res as { statusCode: number; body: { success: boolean; error: { code: string; message: string; details?: unknown } } };
}

beforeAll(() => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined); // keep the test output quiet
});

test('passes our own errors through unchanged', () => {
  const res = send(new ApiError('OUT_OF_STOCK', 'Sold out', { productId: 3 }));
  expect(res.statusCode).toBe(409);
  expect(res.body).toEqual({ success: false, error: { code: 'OUT_OF_STOCK', message: 'Sold out', details: { productId: 3 } } });
});

test.each([
  ['P2002', 409, 'CONFLICT'],
  ['P2025', 404, 'NOT_FOUND'],
  ['P2003', 409, 'CONFLICT'],
])('maps the database error %s to %i %s', (code, status, apiCode) => {
  const res = send(Object.assign(new Error('prisma said something internal'), { code }));
  expect(res.statusCode).toBe(status);
  expect(res.body.error.code).toBe(apiCode);
  expect(res.body.error.message).not.toContain('internal');
});

test.each([
  [new NotFoundException(), 404, 'NOT_FOUND'],
  [new UnauthorizedException('Log in first'), 401, 'UNAUTHENTICATED'],
  [new ForbiddenException('No'), 403, 'FORBIDDEN'],
  [new BadRequestException('Bad JSON'), 400, 'VALIDATION_FAILED'],
])('maps a framework error to %#', (exception, status, code) => {
  const res = send(exception);
  expect(res.statusCode).toBe(status);
  expect(res.body.error.code).toBe(code);
});

test('maps request validation errors to field messages', () => {
  const res = send({ status: 400, errors: [{ path: '/body/phone', message: 'must match pattern' }], message: 'bad' });
  expect(res.statusCode).toBe(400);
  expect(res.body.error).toEqual({ code: 'VALIDATION_FAILED', message: 'Some fields are invalid', details: [{ field: 'phone', message: 'must match pattern' }] });
});

test('an unexpected crash is a plain 500 with no details', () => {
  const res = send(new TypeError('Cannot read properties of undefined (reading "secret")'));
  expect(res.statusCode).toBe(500);
  expect(res.body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong' });
  const invalidResponse = send({ status: 500, errors: [{ path: '/response/data', message: 'leak' }] });
  expect(invalidResponse.body.error).toEqual({ code: 'INTERNAL_ERROR', message: 'Something went wrong' });
});
