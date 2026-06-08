import { Type, type Static } from 'typebox';
import { ErrorResponseSchema, SuccessResponseSchema } from '../common/response.contract.js';
import type { FastifySchema } from 'fastify';

export const AdminUserSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  email: Type.String({ format: 'email' }),
  role: Type.Object({
    id: Type.Number(),
    name: Type.String(),
  }),
  createdAt: Type.String({ format: 'date-time' }),
  updatedAt: Type.String({ format: 'date-time' }),
});

// ── GET /api/admin/users ────────────────────────────────────────────
const ListUsersQuerySchema = Type.Object({
  page: Type.Optional(Type.Number({ minimum: 1, default: 1 })),
  limit: Type.Optional(Type.Number({ minimum: 1, maximum: 100, default: 20 })),
});
export type ListUsersQuery = Static<typeof ListUsersQuerySchema>;

const ListUsersResponseSchema = Type.Object({
  users: Type.Array(AdminUserSchema),
  pagination: Type.Object({
    page: Type.Number(),
    limit: Type.Number(),
    total: Type.Number(),
    totalPages: Type.Number(),
  }),
});

export const ListUsersSchema = {
  tags: ['Admin'],
  security: [{ bearerAuth: [] }],
  querystring: ListUsersQuerySchema,
  response: {
    200: SuccessResponseSchema(ListUsersResponseSchema),
    401: ErrorResponseSchema,
    403: ErrorResponseSchema,
  },
} satisfies FastifySchema;

// ── PATCH /api/admin/users/:id/role ─────────────────────────────────
const AssignRoleParamsSchema = Type.Object({
  id: Type.Number(),
});

const AssignRoleBodySchema = Type.Object({
  role: Type.Union([Type.Literal('visitor'), Type.Literal('ranger')]),
});
export type AssignRoleBody = Static<typeof AssignRoleBodySchema>;

const AssignRoleResponseSchema = Type.Object({
  user: AdminUserSchema,
});

export const AssignRoleSchema = {
  tags: ['Admin'],
  security: [{ bearerAuth: [] }],
  params: AssignRoleParamsSchema,
  body: AssignRoleBodySchema,
  response: {
    200: SuccessResponseSchema(AssignRoleResponseSchema),
    400: ErrorResponseSchema,
    401: ErrorResponseSchema,
    403: ErrorResponseSchema,
    404: ErrorResponseSchema,
  },
} satisfies FastifySchema;
