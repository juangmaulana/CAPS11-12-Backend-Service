import { Type, type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import { AuthUserSchema } from '../common/auth.contract.js';
import type { FastifySchema } from 'fastify';

const RegisterBodySchema = Type.Object({
  name: Type.String(),
  email: Type.String({ format: 'email' }),
  password: Type.String({ minLength: 8 }),
  // Optional: defaults to the visitor role server-side. Privileged roles
  // (ranger/admin) are rejected — they are granted via the admin endpoints.
  roleId: Type.Optional(Type.Number({ minimum: 1 })),
});
export type RegisterBody = Static<typeof RegisterBodySchema>;

const RegisterResponseSchema = Type.Object({
  user: AuthUserSchema,
});

export const RegisterSchema = {
  tags: ['Auth'],
  body: RegisterBodySchema,
  response: {
    201: SuccessResponseSchema(RegisterResponseSchema),
    400: ErrorResponseSchema,
    409: ErrorResponseSchema,
    500: ErrorResponseSchema,
  },
} satisfies FastifySchema;