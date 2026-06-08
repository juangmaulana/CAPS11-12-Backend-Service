import type { AuditInsert } from "@/db/types.js";
import type { CreateAuditDTO } from "@/types/dto.type.js";

export const toDbInsert = (input: CreateAuditDTO): AuditInsert => ({
  id: input.id,
  actor_id: input.actorId,
  entity_id: input.entityId,
  entity_type: input.entityType,
  action: input.action,
  message: input.message,
});