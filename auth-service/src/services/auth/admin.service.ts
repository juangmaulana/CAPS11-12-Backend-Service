import { AuthServiceError } from '@/errors/auth.js';
import type { IUserRepo } from '@/repositories/user.repository.js';
import type { User } from '@/models/user.model.js';

/**
 * Roles an admin may assign through the API. `admin` is intentionally excluded
 * to prevent privilege escalation — admins are provisioned out-of-band.
 */
export const ASSIGNABLE_ROLES = ['visitor', 'ranger'] as const;
type AssignableRole = typeof ASSIGNABLE_ROLES[number];

const toAdminUser = (user: User) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: { id: user.role.id, name: user.role.name },
  createdAt: user.createdAt.toISOString(),
  updatedAt: user.updatedAt.toISOString(),
});

export async function listUsers(
  input: { page: number; limit: number },
  deps: { userRepo: IUserRepo },
) {
  const page = Math.max(1, input.page);
  const limit = Math.min(Math.max(1, input.limit), 100);
  const offset = (page - 1) * limit;

  const { users, total } = await deps.userRepo.listUsers({ limit, offset });

  return {
    users: users.map(toAdminUser),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function assignRole(
  input: { actorId: string; targetUserId: number; role: string },
  deps: { userRepo: IUserRepo },
) {
  if (!ASSIGNABLE_ROLES.includes(input.role as AssignableRole)) {
    throw new AuthServiceError(
      'BAD_REQUEST',
      `Role must be one of: ${ASSIGNABLE_ROLES.join(', ')}`,
    );
  }

  // An admin must not demote/lock themselves out of their own admin role.
  if (input.actorId === input.targetUserId.toString()) {
    throw new AuthServiceError(
      'BAD_REQUEST',
      'You cannot change your own role',
    );
  }

  const target = await deps.userRepo.findById(input.targetUserId);
  if (!target) {
    throw new AuthServiceError('USER_NOT_FOUND', 'User not found');
  }

  const role = await deps.userRepo.findRoleByName(input.role);
  if (!role) {
    throw new AuthServiceError(
      'BAD_REQUEST',
      `Role "${input.role}" does not exist`,
    );
  }

  const updated = await deps.userRepo.updateRole(input.targetUserId, role.id);
  if (!updated) {
    throw new AuthServiceError('USER_NOT_FOUND', 'User not found');
  }

  return { user: toAdminUser(updated) };
}
