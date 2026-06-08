export const ACTION = {
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
} as const;

export type Action = (typeof ACTION)[keyof typeof ACTION];