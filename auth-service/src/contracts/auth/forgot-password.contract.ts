import Type, { type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import type { FastifySchema } from 'fastify';

const ForgotPasswordBodySchema = Type.Object({
  email: Type.String({ format: 'email' }),
});
export type ForgotPasswordBody = Static<typeof ForgotPasswordBodySchema>;

const ForgotPasswordResponseSchema = Type.Object({});

export const ForgotPasswordSchema = {
  tags: ['Auth'],
  body: ForgotPasswordBodySchema,
  response: {
    200: SuccessResponseSchema(ForgotPasswordResponseSchema),
    400: ErrorResponseSchema,
  },
} satisfies FastifySchema;
