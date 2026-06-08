import { ForgotPasswordSchema } from '@/contracts/auth/forgot-password.contract.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

export const forgotPasswordRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/forgot-password', {
    config: {
      rateLimit: {
        max: 5,
        timeWindow: '1 minute',
      }
    },
    schema: ForgotPasswordSchema,
  }, async (req, reply) => {
    const input = req.body;
    await AuthService.password.forgot(
      input, 
      { 
        userRepo, 
        redis: fastify.redis 
      }
    );

    return reply.status(200).send({
      success: true,
      data: {},
    });
  });
}