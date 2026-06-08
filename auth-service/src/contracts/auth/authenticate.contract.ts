import Type from "typebox";
import { ErrorResponseSchema, SuccessResponseSchema } from "../common/response.contract.js";
import type { FastifySchema } from "fastify";

const AuthenticateResponseSchema = Type.Object({
  userId: Type.Number({ min: 1 }),
  email: Type.String({ format: 'email' }),
  role: Type.String(),
});

export const AuthenticateSchema = {
  tags: ['Auth'],
  security: [{ bearerAuth: [] }],
  response: {
    200: SuccessResponseSchema(AuthenticateResponseSchema),
    401: ErrorResponseSchema,
  },
} satisfies FastifySchema;