import { ok, created, fromError } from "../lib/response.js";

/**
 * Task controller.
 *
 * Framework-agnostic: each method takes a normalised request
 * `{ params, query, body }` and returns a response object `{ statusCode, body }`
 * from the response abstraction. The Lambda and Express adapters are responsible
 * for translating their native request/response objects to/from these shapes.
 *
 * All error handling funnels through `fromError`, so a thrown HttpError becomes
 * the right status and any unexpected error becomes a safe 500.
 */
export function createTaskController(service) {
  return {
    async list({ query = {} } = {}) {
      try {
        const result = await service.list({ limit: query.limit, cursor: query.cursor });
        return ok(result);
      } catch (err) {
        return fromError(err);
      }
    },

    async get({ params = {} } = {}) {
      try {
        const task = await service.getById(params.id);
        return ok(task);
      } catch (err) {
        return fromError(err);
      }
    },

    async create({ body } = {}) {
      try {
        const task = await service.create(body);
        return created(task);
      } catch (err) {
        return fromError(err);
      }
    },

    async update({ params = {}, body } = {}) {
      try {
        const task = await service.update(params.id, body);
        return ok(task);
      } catch (err) {
        return fromError(err);
      }
    },

    async remove({ params = {} } = {}) {
      try {
        const task = await service.remove(params.id);
        return ok(task);
      } catch (err) {
        return fromError(err);
      }
    },

    // --- Week 3: assignment, filtering, search, stats ---

    async assign({ params = {}, body = {} } = {}) {
      try {
        const task = await service.assign(params.id, body?.developerId);
        return ok(task);
      } catch (err) {
        return fromError(err);
      }
    },

    async listByDeveloper({ params = {} } = {}) {
      try {
        return ok(await service.listByDeveloper(params.developerId));
      } catch (err) {
        return fromError(err);
      }
    },

    async listByStatus({ params = {} } = {}) {
      try {
        return ok(await service.listByStatus(params.status));
      } catch (err) {
        return fromError(err);
      }
    },

    async search({ query = {} } = {}) {
      try {
        return ok(await service.search(query.query));
      } catch (err) {
        return fromError(err);
      }
    },

    async stats() {
      try {
        return ok(await service.stats());
      } catch (err) {
        return fromError(err);
      }
    },
  };
}
