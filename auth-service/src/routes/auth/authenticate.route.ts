import { AuthenticateSchema } from '@/contracts/auth/authenticate.contract.js';
import { authenticate } from '@/middlewares/authenticate.js';
import { type AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Authenticated user and return token payload.
 * 
 * Security notes:
 * - Must be authenticated
 */
export const authenticateRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get('/authenticate', {
    preHandler: authenticate,
    schema: AuthenticateSchema,
  }, async (req, reply) => {
    const decoded = await req.jwtVerify<AccessTokenPayload>();

    return reply.status(200).send({
      success: true,
      data: {
        userId: Number(decoded.sub),
        email: decoded.email,
        role: decoded.role,
      },
    })
  });
}