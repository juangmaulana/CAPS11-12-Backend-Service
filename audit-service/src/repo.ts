import type { Kysely } from "kysely";
import type { AuditInsert, DB } from "./db/types.js";
import type { Audit } from "./types/audit.type.js";
import { db } from "./db/kysely.js";
import { toAudit, toAuditOrNull } from "./mappers/to-audit.js";
import type { Filter } from "./types/filter.type.js";

export interface IAuditRepo {
  findAll(filter: Filter): Promise<{
    data: Audit[],
    total: number,
    limit: number,
    page: number,
  }>;
  findById(id: string): Promise<Audit | null>;
  create(data: AuditInsert): Promise<Audit>;
}

export const createAuditRepo = (db: Kysely<DB>): IAuditRepo => ({
  findAll: async (filter: Filter) => {
    const limit = filter.limit;
    const offset = (filter.page - 1) * limit;

    let query = db.selectFrom('audit_logs');

    if (filter.entityType) {
      query = query.where('entity_type', '=', filter.entityType);
    };

    if (filter.action) {
      query = query.where('action', '=', filter.action);
    };

    const rows = await query
      .selectAll()
      .select((eb) => [
        eb.fn.count('id').over().as('total_count'),
      ])
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    const total = Number(rows[0]?.total_count ?? 0);

    const data = rows.map((row) => {
      const { total_count, ...auditRow } = row;
      return toAudit(auditRow);
    });

    return { data, total, limit, page: filter.page }
  },

  findById: async (id: string) =>
    db.selectFrom('audit_logs')
      .selectAll()
      .where('audit_logs.id', '=', id)
      .executeTakeFirst()
      .then(toAuditOrNull),

  create: async (data: AuditInsert) =>
    db.insertInto('audit_logs')
      .values(data)
      .returningAll()
      .executeTakeFirstOrThrow()
      .then(toAudit),
});

export const auditRepo = createAuditRepo(db);