import { createDeveloperController } from "../controllers/developer.controller.js";
import { createDeveloperService } from "../services/developer.service.js";
import { createDynamoDeveloperRepository } from "../repositories/developer.repository.dynamo.js";
import { createAdapter } from "../lib/lambda.js";

/**
 * Lambda entrypoints for developers + authentication.
 *   POST /login       -> login   (public)
 *   POST /developers  -> register (public)
 *   GET  /developers      -> list (auth)
 *   GET  /developers/{id} -> get  (auth)
 */
const controller = createDeveloperController(
  createDeveloperService(createDynamoDeveloperRepository()),
);

export const login = createAdapter((req) => controller.login(req), { needsBody: true });
export const register = createAdapter((req) => controller.register(req), { needsBody: true });
export const list = createAdapter((req) => controller.list(req), { auth: true });
export const get = createAdapter((req) => controller.get(req), { auth: true });
