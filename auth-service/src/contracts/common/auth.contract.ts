import { Type, type Static } from 'typebox';

export const AuthUserSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  email: Type.String({ format: 'email' }),
  role: Type.Object({
    id: Type.Number(),
    name: Type.String(),
  }),
});

export type AuthUser = Static<typeof AuthUserSchema>;