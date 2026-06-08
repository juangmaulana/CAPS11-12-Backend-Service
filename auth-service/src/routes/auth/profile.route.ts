import { ProfileSchema } from '@/contracts/auth/profile.contract.js';
import { authenticate } from '@/middlewares/authenticate.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import { type AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Fetch current authenticated user endpoint.
 * 
 * Security notes:
 * - Must be authenticated
 */
export const profileRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get('/profile', {
    preHandler: authenticate,
    schema: ProfileSchema,
  }, async (req, reply) => {
    const decoded = await req.jwtVerify<AccessTokenPayload>();
    
    const data = await AuthService.user.profile(
      { userId: decoded.sub },
      { userRepo }
    );

    return reply.status(200).send({
      success: true,
      data,
    })
  });
}