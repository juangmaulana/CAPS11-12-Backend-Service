import { errorResponse } from '@/shared/helpers/create-response.js';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

export function isRateLimitError(err: FastifyError) {
  return err.statusCode === 429 || err.code === 'FST_ERR_RATE_LIMIT';
}
export function handleRateLimitError(
  err: FastifyError, 
  req: FastifyRequest, 
  reply: FastifyReply,
) {
  req.log.error(err, 'Rate limit error');
  return reply.status(429).send(
    errorResponse(
      429, 
      err.code, 
      err.message
    )
  );
}