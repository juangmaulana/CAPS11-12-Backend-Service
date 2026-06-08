import type { AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Return and inspect Cookie endpoint for DEV
 */
export const cookieRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get('/cookie', { 
    schema: { 
      security: [{ bearerAuth: [] }] 
    }, 
  }, async (req, reply) => {
    const sessionId = req.cookies['session_id'];
    const refreshToken = await fastify.redis.get(`session:${sessionId}`);
    if (!refreshToken) return reply.status(404).send();

    const data = fastify.jwt.verify(refreshToken);
    const decoded = await req.jwtVerify<AccessTokenPayload>();

    return reply.status(200).send({
      sessionId,
      refreshToken,
      data,
      decoded,
    })
  });
}