import { LoginSchema } from '@/contracts/auth/login.contract.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Login user authentication endpoint.
 *
 * Security notes:
 * - Rate limited (5 requests/min)
 */
export const loginRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/login', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      }
    },
    schema: LoginSchema,
  }, async (req, reply) => {
    const input = req.body;
    const data = await AuthService.user.login(
      input, 
      { 
        repo: userRepo, 
        jwt: fastify.jwt,
        redis: fastify.redis,
      }
    );

    return reply.status(200).send({
      success: true,
      data,
    });
  });
}