import { ResetPasswordSchema } from '@/contracts/auth/reset-password.contract.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

export const resetPasswordRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/reset-password', {
    schema: ResetPasswordSchema,
  }, async (req, reply) => {
    const input = req.body;
    await AuthService.password.reset(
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