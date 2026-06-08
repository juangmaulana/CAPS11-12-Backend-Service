import Type, { type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import type { FastifySchema } from 'fastify';

const VerifyResetCodeBodySchema = Type.Object({
  email: Type.String({ format: 'email' }),
  code: Type.String({ minLength: 6 }),
});
export type VerifyResetCodeBody = Static<typeof VerifyResetCodeBodySchema>;

const VerifyResetCodeResponseSchema = Type.Object({
  resetToken: Type.String(),
});

export const VerifyResetCodeSchema = {
  tags: ['Auth'],
  body: VerifyResetCodeBodySchema,
  response: {
    200: SuccessResponseSchema(VerifyResetCodeResponseSchema),
    400: ErrorResponseSchema,
  },
} satisfies FastifySchema;
