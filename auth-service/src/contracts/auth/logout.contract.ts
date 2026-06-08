import Type from "typebox";
import { ErrorResponseSchema, SuccessResponseSchema } from "../common/response.contract.js";
import type { FastifySchema } from "fastify";

const LogoutResponseSchema = Type.Object({});

export const LogoutSchema = {
  tags: ['Auth'],
  response: {
    200: SuccessResponseSchema(LogoutResponseSchema),
    401: ErrorResponseSchema,
  }
} satisfies FastifySchema;