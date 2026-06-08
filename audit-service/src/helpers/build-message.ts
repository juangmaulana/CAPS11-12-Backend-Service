import { ACTION, type Action } from "../types/action.type.js";

export function buildAuditMessage(data: {
  actorId: string;
  entityType: string;
  entityId: string;
  action: Action;
}) {
  switch (data.action) {
    case ACTION.CREATE:
      return `User ${data.actorId} created ${data.entityType} ${data.entityId}`;

    case ACTION.UPDATE:
      return `User ${data.actorId} updated ${data.entityType} ${data.entityId}`;

    case ACTION.DELETE:
      return `User ${data.actorId} deleted ${data.entityType} ${data.entityId}`;
  }
}