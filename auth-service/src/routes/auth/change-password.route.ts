import { ChangePasswordSchema } from '@/contracts/auth/change-password.contract.js';
import { AuthServiceError } from '@/errors/auth.js';
import { authenticate } from '@/middlewares/authenticate.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

export const changePasswordRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/change-password/:id', {
    preHandler: authenticate,
    schema: ChangePasswordSchema,
  }, async (req, reply) => {
    const { id } = req.params;
    const { newPassword } = req.body;

    const decoded = await req.jwtVerify<AccessTokenPayload>();
    if (decoded.sub !== id.toString()) {
      throw new AuthServiceError(
        'FORBIDDEN',
        'Unable to change password'
      )
    }

    await AuthService.password.change(
      {
        userId: id.toString(),
        newPassword
      }, 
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