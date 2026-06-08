import { RegisterSchema } from '@/contracts/auth/register.contract.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Register user authentication endpoint.
 *
 * Security notes:
 * - Rate limited (5 requests/min)
 * - Password is never returned in response
 * - Intended for admin signup flow only
 */
export const registerRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/register', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      },
    },
    schema: RegisterSchema,
  }, async (req, reply) => {
      const input = req.body;
      const data = await AuthService.user.register(input, {
        repo: userRepo,
        jwt: fastify.jwt,
      });
    
      return reply.status(201).send({
        success: true,
        data,
      });
  });
}