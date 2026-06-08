import type { AuditSelect } from "@/db/types.js";
import type { Audit } from "@/types/audit.type.js";

export const toAudit = (row: AuditSelect): Audit => ({
  id: row.id,
  actorId: row.actor_id,
  entityId: row.entity_id,
  entityType: row.entity_type,
  action: row.action,
  message: row.message,
  createdAt: row.created_at,
});

export const toAuditOrNull = (row?: AuditSelect): Audit | null => {
  return row ? toAudit(row) : null;
}