import { AuthServiceError } from '@/errors/auth.js';
import type { IUserRepo } from '@/repositories/user.repository.js';
import type { FastifyRedis } from '@fastify/redis';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { sendPasswordResetEmail } from '../email.js';
import { invalidateAllUserRefreshToken } from './token.service.js';
import { authConfig } from '@/config/auth.js';

function generateResetCode() {
  return randomInt(100000, 1000000).toString();
}

function hashResetCode(code: string) {
  return createHash('sha256')
    .update(code)
    .digest('hex');
}

function generateResetPasswordToken() {
  return randomBytes(32).toString('hex');
}

function generateForgotPasswordKey(token: string) {
  return `forgot-password:${token}`;
}

function generateResetPasswordKey(token: string) {
  return `reset-password:${token}`;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function forgotPassword(
  input: { 
    email: string,
  },
  deps: { 
    userRepo: IUserRepo,
    redis: FastifyRedis,
  },
) {
  const user = await deps.userRepo.findByEmail(input.email);
  if (!user) {
    return;
  }
  
  const code = generateResetCode();
  const key = generateForgotPasswordKey(input.email);
  await deps.redis.set(
    key, 
    JSON.stringify({
      userId: user.id,
      codeHash: hashResetCode(code),
    }),
    'EX',
    authConfig.resetCodeTtl
  );

  await sendPasswordResetEmail(user.email, user.name, code);
}

export async function verifyResetCode(
  input: {
    email: string, 
    code: string,
  },
  deps: { 
    redis: FastifyRedis 
  },
) {
  const forgotKey = generateForgotPasswordKey(input.email);
  const payload = await deps.redis.get(forgotKey);
  if (!payload) {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid or expired forgot password token'
    );
  }
  const data = JSON.parse(payload);
  if (!data.userId) {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid forgot password token'
    );
  }

  if (hashResetCode(input.code) !== data.codeHash) {
    throw new AuthServiceError(
      'BAD_REQUEST',
      'Invalid code'
    );
  }

  await deps.redis.del(forgotKey);

  const resetToken = generateResetPasswordToken();
  const resetKey = generateResetPasswordKey(resetToken);
  await deps.redis.set(resetKey, 
    JSON.stringify({
      userId: data.userId,
    }),
    'EX',
    authConfig.resetTokenTtl
  );

  return { resetToken }
}

export async function resetPassword(
  input: { 
    resetToken: string,
    newPassword: string,
  },
  deps: { 
    userRepo: IUserRepo,
    redis: FastifyRedis,
  },
): Promise<void> {
  const resetKey = generateResetPasswordKey(input.resetToken);
  const payload = await deps.redis.get(resetKey);
  if (!payload) {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid or expired reset token'
    );
  }
  
  const data = JSON.parse(payload);
  const user = await deps.userRepo.findById(Number(data.userId));
  if (!user) {
    throw new AuthServiceError(
      'USER_NOT_FOUND',
      'User not found'
    );
  }

  await deps.redis.del(resetKey);

  const passwordHash = await hashPassword(input.newPassword);
  await deps.userRepo.updatePassword(user.id, passwordHash);

  await invalidateAllUserRefreshToken(
    { userId: user.id.toString() }, 
    { redis: deps.redis }
  );
}

export async function changePassword(
  input: {
    userId: string,
    newPassword: string,
  },
  deps: { 
    userRepo: IUserRepo,
    redis: FastifyRedis
   }
) {
  const userId = Number(input.userId);

  const user = await deps.userRepo.findById(userId);
  if (!user) {
    throw new AuthServiceError(
      'USER_NOT_FOUND',
      'User not found'
    )
  }

  const passwordHash = await hashPassword(input.newPassword);

  await deps.userRepo.updatePassword(userId, passwordHash);
  
  await invalidateAllUserRefreshToken(
    { userId: userId.toString() }, 
    { redis: deps.redis }
  );
}