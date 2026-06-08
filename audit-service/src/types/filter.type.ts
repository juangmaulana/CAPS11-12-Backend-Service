import type { Action } from "./action.type.js";

export type Filter = {
  entityType?: string,
  action?: Action,
  limit: number,
  page: number,
}

export type FilterParam = {
  entityType?: string,
  action?: Action,
  limit?: number,
  page?: number,
}