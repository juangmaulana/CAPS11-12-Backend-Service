import type { Action } from "./action.type.js"

export type CreateAuditDTO = {
  id: string,
  actorId: string,
  entityId: string,
  entityType: string,
  action: Action,
  message: string,
}

export type LogAuditDTO = {
  actorId: string,
  entityId: string,
  entityType: string,
  action: Action,
  message?: string,
}