import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('ResponseTime');

/** Logs how long every request took, including failed ones. */
export function responseTime(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const startedAt = performance.now();
  res.on('finish', () => {
    const elapsedMs = (performance.now() - startedAt).toFixed(2);
    logger.log(
      `${req.method} ${req.originalUrl} ${res.statusCode} ${elapsedMs} ms`,
    );
  });
  next();
}
