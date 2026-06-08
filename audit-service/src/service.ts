import { buildAuditMessage } from "./helpers/build-message.js";
import { toDbInsert } from "./mappers/to-db.js";
import { auditRepo, type IAuditRepo } from "./repo.js"
import type { Audit } from "./types/audit.type.js";
import { v7 as uuidv7 } from 'uuid';
import type { LogAuditDTO } from "./types/dto.type.js";
import type { FilterParam } from "./types/filter.type.js";

export const createAuditService = (deps: {
  auditRepo: IAuditRepo,
}) => ({
  log: async (data: LogAuditDTO): Promise<Audit | null> => {
    const id = uuidv7();
    const message = data.message ?? buildAuditMessage(data);

    try {
      return deps.auditRepo.create(toDbInsert({
        id,
        ...data,
        message,
      }));
    } catch (err) {
      console.error(err);
      return null
    }
  },
  get: {
    list: async (filter: FilterParam) => {
      try {
        return deps.auditRepo.findAll({
          ...filter,
          limit: filter.limit ?? 20,
          page: filter.page ?? 1,
        });
      } catch (err) {
        console.error(err);
        return [];
      }
    },
    byId: async (id: string): Promise<Audit | null> => {
      try {
        return deps.auditRepo.findById(id);
      } catch (err) {
        console.error(err);
        return null;
      }
    },
  },
})

export const audit = createAuditService({ auditRepo })