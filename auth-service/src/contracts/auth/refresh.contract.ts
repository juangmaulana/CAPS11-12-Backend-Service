import Type from "typebox";
import { ErrorResponseSchema, SuccessResponseSchema } from "../common/response.contract.js";
import type { FastifySchema } from "fastify";

export const RefreshResponseSchema = Type.Object({
  accessToken: Type.String(),
  refreshToken: Type.String(),
});

export const RefreshSchema = {
  tags: ['Auth'],
  response: {
    200: SuccessResponseSchema(RefreshResponseSchema),
    401: ErrorResponseSchema,
  },
} satisfies FastifySchema;