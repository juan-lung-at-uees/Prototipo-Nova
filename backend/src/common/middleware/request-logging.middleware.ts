import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export function requestLoggingMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const requestId = randomUUID();
  const startedAt = process.hrtime.bigint();
  response.setHeader('X-Request-Id', requestId);
  response.on('finish', () => {
    const route = typeof request.route?.path === 'string'
      ? `${request.baseUrl}${request.route.path}` || '/'
      : 'unmatched';
    const statusCode = response.statusCode;

    process.stdout.write(
      `${JSON.stringify({
        timestamp: new Date().toISOString(),
        level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
        event: 'http.request',
        requestId,
        method: request.method,
        route,
        statusCode,
        durationMs: Number(process.hrtime.bigint() - startedAt) / 1_000_000,
      })}\n`,
    );
  });
  next();
}
