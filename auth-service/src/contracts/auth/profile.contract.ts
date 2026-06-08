import Type from "typebox";
import { ErrorResponseSchema, SuccessResponseSchema } from "../common/response.contract.js";
import type { FastifySchema } from "fastify";

const ProfileResponseSchema = Type.Object({
  id: Type.Number({ min: 1 }),
  name: Type.String(),
  email: Type.String({ format: 'email' }),
  role: Type.String(),
  lastLoginAt: Type.Optional(Type.String({ format: 'date-time' })),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

export const ProfileSchema = {
  tags: ['Auth'],
  security: [{ bearerAuth: [] }],
  response: {
    200: SuccessResponseSchema(ProfileResponseSchema),
    401: ErrorResponseSchema,
  },
} satisfies FastifySchema;