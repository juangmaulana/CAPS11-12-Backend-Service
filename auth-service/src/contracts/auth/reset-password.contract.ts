import Type, { type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import type { FastifySchema } from 'fastify';

const ResetPasswordBodySchema = Type.Object({
  resetToken: Type.String(),
  newPassword: Type.String({ minLength: 8 }),
});
export type ResetPasswordBody = Static<typeof ResetPasswordBodySchema>;

const ResetPasswordResponseSchema = Type.Object({});

export const ResetPasswordSchema = {
  tags: ['Auth'],
  body: ResetPasswordBodySchema,
  response: {
    200: SuccessResponseSchema(ResetPasswordResponseSchema),
    400: ErrorResponseSchema,
  },
} satisfies FastifySchema;
