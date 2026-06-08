import { db } from '@/db/kysely.js';
import type { DB, UserInsert } from '@/db/types.js';
import type { User } from '@/models/user.model.js';
import { toUser, toUserOrNull } from '@/shared/mappers/to-model.js';
import type { Kysely } from 'kysely';

export interface IUserRepo {
  findById(id: number): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  create(data: UserInsert): Promise<User>;
  markNewLogin(id: number): Promise<boolean>;
  updatePassword(id: number, passwordHash: string): Promise<boolean>;
  listUsers(input: { limit: number; offset: number }): Promise<{ users: User[]; total: number }>;
  updateRole(id: number, roleId: number): Promise<User | null>;
  findRoleByName(name: string): Promise<{ id: number; name: string } | null>;
  findRoleById(id: number): Promise<{ id: number; name: string } | null>;
};

export const createUserRepo = (db: Kysely<DB>): IUserRepo => ({
  findById: async (id: number) => 
    db.selectFrom('users')
      .innerJoin('roles', 'roles.id', 'users.role_id')
      .selectAll('users')
      .select(['roles.name as role_name'])
      .where('users.id', '=', id)
      .executeTakeFirst()
      .then(toUserOrNull),

  findByEmail: async (email: string) => 
    db.selectFrom('users')
      .innerJoin('roles', 'roles.id', 'users.role_id')
      .selectAll('users')
      .select(['roles.name as role_name'])
      .where('users.email', '=', email)
      .executeTakeFirst()
      .then(toUserOrNull),

  create: async (data: UserInsert) => {
    return db.transaction().execute(async (trx) => {
      const user = await trx
        .insertInto('users')
        .values(data)
        .returning('id')
        .executeTakeFirstOrThrow();

      return trx
        .selectFrom('users')
        .innerJoin('roles', 'roles.id', 'users.role_id')
        .selectAll('users')
        .select(['roles.name as role_name'])
        .where('users.id', '=', user.id)
        .executeTakeFirstOrThrow()
        .then(toUser);
    });
  },

  markNewLogin: async (id) => {
    const result = await db.updateTable('users')
      .set({
        last_login_at: new Date(),
      })
      .where('id', '=', id)
      .executeTakeFirst();

    if (Number(result.numUpdatedRows) === 0) {
      return false;
    }

    return true;
  },

  updatePassword: async (id, passwordHash) => {
    const result = await db.updateTable('users')
      .set({
        password_hash: passwordHash
      })
      .where('id', '=', id)
      .executeTakeFirst();

    if (Number(result.numUpdatedRows) === 0) {
      return false;
    }

    return true;
  },

  listUsers: async ({ limit, offset }) => {
    const rows = await db.selectFrom('users')
      .innerJoin('roles', 'roles.id', 'users.role_id')
      .selectAll('users')
      .select(['roles.name as role_name'])
      .orderBy('users.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    const countResult = await db.selectFrom('users')
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirst();

    return {
      users: rows.map(toUser),
      total: Number(countResult?.count ?? 0),
    };
  },

  updateRole: async (id, roleId) => {
    const result = await db.updateTable('users')
      .set({ role_id: roleId })
      .where('id', '=', id)
      .executeTakeFirst();

    if (Number(result.numUpdatedRows) === 0) {
      return null;
    }

    return db.selectFrom('users')
      .innerJoin('roles', 'roles.id', 'users.role_id')
      .selectAll('users')
      .select(['roles.name as role_name'])
      .where('users.id', '=', id)
      .executeTakeFirst()
      .then(toUserOrNull);
  },

  findRoleByName: async (name) => {
    const row = await db.selectFrom('roles')
      .select(['id', 'name'])
      .where('name', '=', name)
      .executeTakeFirst();

    return row ? { id: row.id, name: row.name } : null;
  },

  findRoleById: async (id) => {
    const row = await db.selectFrom('roles')
      .select(['id', 'name'])
      .where('id', '=', id)
      .executeTakeFirst();

    return row ? { id: row.id, name: row.name } : null;
  },
});

export const userRepo = createUserRepo(db);