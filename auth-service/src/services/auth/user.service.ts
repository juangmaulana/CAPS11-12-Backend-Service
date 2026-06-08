import { AuthServiceError } from '@/errors/auth.js';
import type { IUserRepo } from '@/repositories/user.repository.js';
import { DUMMY_HASH } from '@/shared/constants/dummy-hash.js';
import { comparePassword, hashPassword } from './password.service.js';
import type { JWT } from '@fastify/jwt';
import type { LoginBody } from '@/contracts/auth/login.contract.js';
import { toRegisterDb } from '@/dto/register.dto.js';
import type { RegisterBody } from '@/contracts/auth/register.contract.js';
import { generateAccessToken, generateRefreshToken, storeRefreshToken } from './token.service.js';
import type { FastifyRedis } from '@fastify/redis';

export async function getUserProfile(
  input: { userId: string },
  deps: { userRepo: IUserRepo },
) {
  const user = await deps.userRepo.findById(Number(input.userId));
  if (!user) {
    throw new AuthServiceError(
      'USER_NOT_FOUND',
      'User not found'
    );
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role.name,
    ...(user.lastLoginAt && { lastLoginAt: user.lastLoginAt?.toISOString(), }),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  }
}

export async function login(
  input: LoginBody,
  deps: {
    repo: IUserRepo,
    jwt: JWT,
    redis: FastifyRedis,
  },
 ) {
  const user = await deps.repo.findByEmail(input.email);
  const passwordHash = user ? user.passwordHash : DUMMY_HASH;
  const isValidPassword = await comparePassword(input.password, passwordHash);
  if (!user || !isValidPassword) {
    throw new AuthServiceError(
      'INVALID_CREDENTIAL',
      `Invalid email or password`
    );
  };

  const refreshToken = generateRefreshToken();
  await storeRefreshToken(
    { refreshToken, userId: user.id.toString() },
    { redis: deps.redis },
  );

  const accessToken = generateAccessToken(
    {
      sub: user.id.toString(),
      email: user.email,
      role: user.role.name,
    }, { jwt: deps.jwt }
  );

  await deps.repo.markNewLogin(user.id);

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id, 
      email: user.email,
      name: user.name,
      role: {
        id: user.role.id,
        name: user.role.name
      },
    },
  };
}

/**
 * Roles a user may self-register with. Privileged roles (`ranger`, `admin`) are
 * never self-served — they are granted by an admin via the admin endpoints.
 */
const SELF_REGISTERABLE_ROLES = ['visitor'];

export async function register(
  input: RegisterBody,
  deps: {
    repo: IUserRepo,
    jwt: JWT,
  },
) {
  const emailExist = await deps.repo.findByEmail(input.email);
  if (emailExist) {
    throw new AuthServiceError(
      'EMAIL_EXIST',
      'This email is already registered'
    );
  };

  // Resolve & gate the role: registration is limited to non-privileged roles.
  // An omitted roleId defaults to visitor; a privileged/unknown roleId is
  // rejected so a client can't self-provision a ranger/admin account.
  let roleId: number;
  if (input.roleId === undefined) {
    const visitor = await deps.repo.findRoleByName('visitor');
    if (!visitor) {
      throw new AuthServiceError('BAD_REQUEST', 'Default role is not configured');
    }
    roleId = visitor.id;
  } else {
    const role = await deps.repo.findRoleById(input.roleId);
    if (!role) {
      throw new AuthServiceError('BAD_REQUEST', 'Invalid role');
    }
    if (!SELF_REGISTERABLE_ROLES.includes(role.name)) {
      throw new AuthServiceError(
        'FORBIDDEN',
        'You cannot self-register with this role',
      );
    }
    roleId = role.id;
  }

  const passwordHash = await hashPassword(input.password);

  const newUser = await deps.repo.create(
    toRegisterDb({
      roleId,
      name: input.name,
      email: input.email,
      passwordHash,
    })
  );

  return {
    user: {
      id: newUser.id, 
      email: newUser.email,
      name: newUser.name,
      role: {
        id: newUser.role.id,
        name: newUser.role.name
      },
    },
  };
}