import { AssignRoleSchema } from '@/contracts/admin/users.contract.js';
import { authenticate, requireRole } from '@/middlewares/authenticate.js';
import { userRepo } from '@/repositories/user.repository.js';
import { AuthService } from '@/services/auth/index.js';
import type { AccessTokenPayload } from '@/types/token.type.js';
import type { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox';

/**
 * Assign a user's role (visitor | ranger). Admin only.
 * `admin` is not assignable, and an admin cannot change their own role.
 */
export const assignRoleRoute: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.patch('/users/:id/role', {
    preHandler: [authenticate, requireRole('admin')],
    schema: AssignRoleSchema,
  }, async (req, reply) => {
    const { id } = req.params;
    const { role } = req.body;

    const decoded = await req.jwtVerify<AccessTokenPayload>();

    const data = await AuthService.admin.assignRole(
      { actorId: decoded.sub, targetUserId: id, role },
      { userRepo },
    );

    return reply.status(200).send({
      success: true,
      data,
    });
  });
};
