import { LogoutSchema } from '@/contracts/auth/logout.contract.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Logout user authentication endpoint.
 */
export const logoutRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/logout', {
    schema: LogoutSchema,
  }, async (req, reply) => {
    const refreshToken = req.cookies['refresh_token'];
    if (refreshToken) {
      await AuthService.token.clearRefreshToken(
        { refreshToken },
        { redis: fastify.redis },
      );
    }

    return reply.status(200).send({
      success: true,
      data: {}
    });
  });
}