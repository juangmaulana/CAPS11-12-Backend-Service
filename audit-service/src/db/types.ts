import type { Action } from "@/types/action.type.js";
import type { ColumnType, Insertable, Selectable } from "kysely";

export type Generated<T> = T extends ColumnType<infer S, infer I, infer U>
  ? ColumnType<S, I | undefined, U>
  : ColumnType<T, T | undefined, T>;

export type Timestamp = ColumnType<Date, Date | string, Date | string>;

export interface AuditLogs {
  id: string;
  actor_id: string;
  entity_id: string;
  entity_type: string;
  action: Action;
  message: string;
  created_at: Generated<Timestamp>;
};
export type AuditSelect = Selectable<AuditLogs>;
export type AuditInsert = Insertable<AuditLogs>;

export interface DB {
  audit_logs: AuditLogs;
};
