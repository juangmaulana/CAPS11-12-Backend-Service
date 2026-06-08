import type { UserInsert } from '@/db/types.js'

export type RegisterDTO = {
  roleId: number,
  name: string,
  email: string,
  passwordHash: string
};

export const toRegisterDb = (input: RegisterDTO): UserInsert => ({
  role_id: input.roleId,
  name: input.name,
  email: input.email,
  password_hash: input.passwordHash,
});