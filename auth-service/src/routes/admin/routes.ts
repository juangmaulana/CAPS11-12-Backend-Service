import { type FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';
import { listUsersRoute } from './users.route.js';
import { assignRoleRoute } from './assign-role.route.js';

export const adminRoutes: FastifyPluginAsyncTypebox = async (fastify) => {
  await fastify.register(listUsersRoute);
  await fastify.register(assignRoleRoute);
};
