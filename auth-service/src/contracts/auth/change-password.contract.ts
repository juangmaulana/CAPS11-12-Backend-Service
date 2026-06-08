import Type, { type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import type { FastifySchema } from 'fastify';

const ChangePasswordParamsSchema = Type.Object({
  id: Type.Number(),
});

const ChangePasswordBodySchema = Type.Object({
  newPassword: Type.String({ minLength: 8 }),
});
export type ChangePasswordBody = Static<typeof ChangePasswordBodySchema>;

const ChangePasswordResponseSchema = Type.Object({});

export const ChangePasswordSchema = {
  tags: ['Auth'],
  security: [{ bearerAuth: [] }],
  params: ChangePasswordParamsSchema,
  body: ChangePasswordBodySchema,
  response: {
    200: SuccessResponseSchema(ChangePasswordResponseSchema),
    400: ErrorResponseSchema,
  },
} satisfies FastifySchema;
