import { RefreshSchema } from '@/contracts/auth/refresh.contract.js';
import { AuthServiceError } from '@/errors/auth.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Refresh access token endpoint.
 */
export const refreshRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.post('/refresh', {
    schema: RefreshSchema,
  }, async (req, reply) => {
    const refreshToken = req.cookies['refresh_token'];
    if (!refreshToken) {
      throw new AuthServiceError(
        'UNAUTHORIZED',
        'Expired refresh token'
      );
    }

    const { accessToken, refreshToken: newRefreshToken } = await AuthService.token.rotate(
      { refreshToken }, 
      { 
        userRepo,
        jwt: fastify.jwt,        
        redis: fastify.redis 
      }
    );

    return reply.status(200).send({
      success: true,
      data: {
        accessToken,
        refreshToken: newRefreshToken
      },
    });
  });
}