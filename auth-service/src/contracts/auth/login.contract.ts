import Type, { type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import { AuthUserSchema } from '../common/auth.contract.js';
import type { FastifySchema } from 'fastify';

const LoginBodySchema = Type.Object({
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 8 }),
});
export type LoginBody = Static<typeof LoginBodySchema>;

const LoginResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
  user: AuthUserSchema,
});

export const LoginSchema = {
  tags: ['Auth'],
  body: LoginBodySchema,
  response: {
    200: SuccessResponseSchema(LoginResponseSchema),
    400: ErrorResponseSchema,
  },
} satisfies FastifySchema;
