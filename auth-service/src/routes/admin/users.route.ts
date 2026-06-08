import { ListUsersSchema } from '@/contracts/admin/users.contract.js';
import { authenticate, requireRole } from '@/middlewares/authenticate.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * List users (paginated). Admin only.
 */
export const listUsersRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.get('/users', {
    preHandler: [authenticate, requireRole('admin')],
    schema: ListUsersSchema,
  }, async (req, reply) => {
    const { page = 1, limit = 20 } = req.query;

    const data = await AuthService.admin.listUsers(
      { page, limit },
      { userRepo },
    );

    return reply.status(200).send({
      success: true,
      data,
    });
  });
};
