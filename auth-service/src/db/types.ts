import type { ColumnType, Insertable, Selectable, Updateable } from "kysely";

export type Generated<T> = T extends ColumnType<infer S, infer I, infer U>
  ? ColumnType<S, I | undefined, U>
  : ColumnType<T, T | undefined, T>;

export type Timestamp = ColumnType<Date, Date | string, Date | string>;

export interface Roles {
  id: Generated<number>;
  name: string;
  description: string;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
};
export type RoleSelect = Selectable<Roles>;

export interface Users {
  id: Generated<number>;
  role_id: number;
  name: string;
  email: string;
  password_hash: string;
  last_login_at: Timestamp | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
};
export type UserSelect = Selectable<Users>;
export type UserInsert = Insertable<Users>;
export type UserUpdate = Updateable<Users>;

export interface UserWithRole {
  id: Generated<number>;
  role_id: number;
  role_name: string;
  name: string;
  email: string;
  password_hash: string;
  last_login_at: Timestamp | null;
  created_at: Generated<Timestamp>;
  updated_at: Generated<Timestamp>;
}
export type UserWithRoleSelect = Selectable<UserWithRole>;

export interface DB {
  roles: Roles;
  users: Users;
};