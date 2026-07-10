import { ok, created, fromError } from "../lib/response.js";

/**
 * Developer controller. Framework-agnostic: takes a normalised request
 * `{ params, query, body }` and returns a `{ statusCode, body }` response object.
 */
export function createDeveloperController(service) {
  return {
    async register({ body } = {}) {
      try {
        return created(await service.register(body));
      } catch (err) {
        return fromError(err);
      }
    },

    async login({ body } = {}) {
      try {
        return ok(await service.login(body));
      } catch (err) {
        return fromError(err);
      }
    },

    async list({ query = {} } = {}) {
      try {
        return ok(await service.list({ limit: query.limit, cursor: query.cursor }));
      } catch (err) {
        return fromError(err);
      }
    },

    async get({ params = {} } = {}) {
      try {
        return ok(await service.getById(params.id));
      } catch (err) {
        return fromError(err);
      }
    },
  };
}
