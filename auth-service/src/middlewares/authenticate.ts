import { AuthServiceError } from '@/errors/auth.js';
import type { AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyRequest } from "fastify";

export async function authenticate(
  req: FastifyRequest,
) {
  try {
    await req.jwtVerify();
  } catch {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid or expired token',
    )
  }
}

/**
 * Authorize by role. Verifies the JWT and rejects with 403 when the token's
 * role is not in `allowedRoles`. Use as a preHandler after (or instead of)
 * `authenticate`, e.g. `preHandler: [authenticate, requireRole('admin')]`.
 */
export function requireRole(...allowedRoles: string[]) {
  return async (req: FastifyRequest) => {
    let payload: AccessTokenPayload;
    try {
      payload = await req.jwtVerify<AccessTokenPayload>();
    } catch {
      throw new AuthServiceError(
        'UNAUTHORIZED',
        'Invalid or expired token',
      );
    }

    if (!allowedRoles.includes(payload.role)) {
      throw new AuthServiceError(
        'FORBIDDEN',
        'Access denied. Insufficient permissions.',
      );
    }
  };
}
