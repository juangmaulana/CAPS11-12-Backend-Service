import { authConfig } from '@/config/auth.js';
import { AuthServiceError } from '@/errors/auth.js';
import type { IUserRepo } from '@/repositories/user.repository.js';
import type { AccessTokenPayload, RefreshTokenPayload } from '@/types/token.type.js';
import type { JWT } from '@fastify/jwt';
import type { FastifyRedis } from '@fastify/redis';
import { randomBytes } from 'node:crypto';

export function generateAccessToken(
  input: AccessTokenPayload,
  deps: {
    jwt: JWT,
  },
) {
  const payload: AccessTokenPayload = {
    sub: String(input.sub),
    email: input.email,
    role: input.role,
  }

  return deps.jwt.sign(
    payload, 
    { expiresIn: authConfig.accessTokenTtl }
  );
}

export function verifyAccessToken(
  input: { accessToken: string },
  deps: { jwt: JWT },
): AccessTokenPayload {
  const payload = deps.jwt.verify<AccessTokenPayload>(input.accessToken);

  if (
    !payload.sub ||
    !payload.email ||
    !payload.role
  ) {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid access token payload'
    );
  }

  return payload;
}

function generateRefreshKey(refreshToken: string) {
  return `refresh:${refreshToken}`;
}

function generateUserRefreshKey(userId: string) {
  return `user_refresh:${userId}`;
}

export function generateRefreshToken(): string {
  return randomBytes(32).toString('hex');
}

export async function storeRefreshToken(
  input: { 
    refreshToken: string,
    userId: string,
  },
  deps: { redis: FastifyRedis },
) {
  await deps.redis.set(
    generateRefreshKey(input.refreshToken),
    JSON.stringify({
      userId: input.userId,
    }),
    'EX',
    authConfig.refreshTokenTtl,
  );

  await deps.redis.sadd(
    generateUserRefreshKey(input.userId),
    input.refreshToken,
  );
}

export async function clearRefreshToken(
  input: { refreshToken: string },
  deps: { redis: FastifyRedis },
) {
  const payload = await verifyRefreshToken(
    { refreshToken: input.refreshToken },
    { redis: deps.redis }
  );

  await deps.redis.srem(
    generateUserRefreshKey(payload.userId),
    input.refreshToken,
  );

  await deps.redis.del(generateRefreshKey(input.refreshToken));
}

export async function verifyRefreshToken(
  input: { refreshToken: string },
  deps: { redis: FastifyRedis },
): Promise<RefreshTokenPayload> {
  const key = generateRefreshKey(input.refreshToken);
  const payload = await deps.redis.get(key);
  if (!payload) {
    throw new AuthServiceError(
      'UNAUTHORIZED',
      'Invalid refresh token payload'
    );
  }

  return JSON.parse(payload);
}

export async function rotateTokens(
  input: { refreshToken: string },
  deps: {
    userRepo: IUserRepo,
    jwt: JWT,
    redis: FastifyRedis,
  }
) {
  const refreshData = await verifyRefreshToken(
    { refreshToken: input.refreshToken }, 
    { redis: deps.redis }
  );

  const user = await deps.userRepo.findById(Number(refreshData.userId));
  if (!user) {
    throw new AuthServiceError(
      'USER_NOT_FOUND',
      'User not found'
    );
  }

  const newRefreshToken = generateRefreshToken();

  const pipeline = deps.redis.pipeline();

  pipeline.set(
    generateRefreshKey(newRefreshToken),
    JSON.stringify({
      userId: refreshData.userId,
    }),
    'EX',
    authConfig.refreshTokenTtl,
  );

  pipeline.sadd(
    generateUserRefreshKey(refreshData.userId),
    newRefreshToken,
  );

  // Delete old token
  pipeline.del(generateRefreshKey(input.refreshToken));

  pipeline.srem(
    generateUserRefreshKey(refreshData.userId),
    input.refreshToken,
  );

  await pipeline.exec();

  const accessToken = generateAccessToken(
    {
      sub: user.id.toString(),
      email: user.email,
      role: user.role.name,
    },
    { jwt: deps.jwt }
  );

  return {
    accessToken,
    refreshToken: newRefreshToken
  }
}

export async function invalidateAllUserRefreshToken(
  input: { userId: string },
  deps: { redis: FastifyRedis },
) {
  const userRefreshKey = generateUserRefreshKey(input.userId);
  const tokens = await deps.redis.smembers(userRefreshKey);

  if (tokens.length) {
    const pipeline = deps.redis.pipeline();

    for (const token of tokens) {
      pipeline.del(generateRefreshKey(token));
    }

    pipeline.del(userRefreshKey);

    await pipeline.exec();
  }
}