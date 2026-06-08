import { errorResponse } from '@/shared/helpers/create-response.js';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

export function isValidationError(err: FastifyError) {
  return err.validation;
}
export function handleValidationError(
  err: FastifyError, 
  req: FastifyRequest, 
  reply: FastifyReply,
) {
  req.log.error(err, 'Validation error');
  return reply.status(400).send(
    errorResponse(
      400,
      err.code,
      err.message
    )
  );
}