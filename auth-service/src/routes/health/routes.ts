import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { healthCheckRoute } from './check.routes.js';

export const healthRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  await fastify.register(healthCheckRoute);
};