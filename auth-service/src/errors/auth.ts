import { errorResponse } from '@/shared/helpers/create-response.js';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';

export type AuthServiceErrorCode =
  | 'BAD_REQUEST'
  | 'INVALID_CREDENTIAL'
  | 'EMAIL_EXIST'
  | 'USER_NOT_FOUND'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'

export const errorMeta: Record<AuthServiceErrorCode, { status: number }> = {
  BAD_REQUEST: { status: 400 },
  INVALID_CREDENTIAL: { status: 400 },
  UNAUTHORIZED: { status: 401 },
  FORBIDDEN: { status: 403 },
  USER_NOT_FOUND: { status: 404 },
  EMAIL_EXIST: { status: 409 },
} satisfies Record<AuthServiceErrorCode, { status: number }>;

export class AuthServiceError extends Error {
  public code: AuthServiceErrorCode;

  constructor(code: AuthServiceErrorCode, message: string = code) {
    super(message);

    this.name = 'AuthServiceError';
    this.code = code;

    // important for stack traces in TS
    Object.setPrototypeOf(this, AuthServiceError.prototype);
  }
}

export const isAuthServiceError = (
  err: FastifyError,
): err is AuthServiceError => {
  return err instanceof AuthServiceError;
}
export const handleAuthServiceError = (
  err: AuthServiceError,
  req: FastifyRequest,
  reply: FastifyReply,
) => {
  req.log.error(err, 'Auth service error');
  
  const meta = errorMeta[err.code];
  const status = meta?.status ?? 500;

  return reply.status(status).send(
    errorResponse(
      status, 
      err.code, 
      err.message ?? 'Unhandled auth service error'
    )
  );
};