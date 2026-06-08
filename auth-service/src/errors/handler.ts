import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { errorResponse } from '@/shared/helpers/create-response.js';
import { handleValidationError, isValidationError } from './validation.js';
import { handleAuthServiceError, isAuthServiceError } from './auth.js';
import { handleRateLimitError, isRateLimitError } from './ratelimit.js';

export const handleError = (
  err: FastifyError,
  req: FastifyRequest,
  reply: FastifyReply
) => {
  if (isAuthServiceError(err)) {
    return handleAuthServiceError(err, req, reply);
  }
  if (isRateLimitError(err)) {
    return handleRateLimitError(err, req, reply);
  }
  if (isValidationError(err)) {
    return handleValidationError(err, req, reply);
  };

  req.log.error(err, 'Unhandled server error');

  return reply.status(500).send(
    errorResponse(
      500,
      'INTERNAL_SERVER_ERROR',
      'Internal server error'
    )
  );
};