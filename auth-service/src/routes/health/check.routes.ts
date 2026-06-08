import { Type, type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Auth service health check/ping endpoint.
 */
export const healthCheckRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get('/', {
    schema: { 
      tags: ['Health'],
      response: {
        200: Type.Object({
          success: Type.Literal(true),
        }),
      }
    }, 
  }, async (_, reply) => {
    return reply.status(200).send({ 
      success: true, 
    })
  });
};