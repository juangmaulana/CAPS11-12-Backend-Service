import type { Action } from "./action.type.js"

export type Audit = {
  id: string
  actorId: string
  entityId: string
  entityType: string
  action: Action
  message: string
  createdAt: Date
}