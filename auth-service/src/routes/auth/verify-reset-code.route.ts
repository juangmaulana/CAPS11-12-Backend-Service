import { VerifyResetCodeSchema } from '@/contracts/auth/verify-reset-code.contract.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

export const verifyResetCodeRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/verify-reset-code', {
    schema: VerifyResetCodeSchema,
  }, async (req, reply) => {
    const input = req.body;
    const data = await AuthService.password.verifyResetCode(
      input, 
      { redis: fastify.redis }
    );

    return reply.status(200).send({
      success: true,
      data,
    });
  });
}