import { createTaskController } from "../controllers/task.controller.js";
import { createTaskService } from "../services/task.service.js";
import { createDeveloperService } from "../services/developer.service.js";
import { createDynamoTaskRepository } from "../repositories/task.repository.dynamo.js";
import { createDynamoDeveloperRepository } from "../repositories/developer.repository.dynamo.js";
import { createAdapter } from "../lib/lambda.js";

/**
 * AWS Lambda entrypoints for tasks (API Gateway v2 / HTTP API).
 *
 * The task service is given the developer service so assignment features can
 * validate developers and hydrate them into the "join" response. Every task
 * route requires a valid JWT (auth: true).
 */
const developerService = createDeveloperService(createDynamoDeveloperRepository());
const controller = createTaskController(
  createTaskService(createDynamoTaskRepository(), developerService),
);

export const list = createAdapter((req) => controller.list(req), { auth: true });
export const get = createAdapter((req) => controller.get(req), { auth: true });
export const create = createAdapter((req) => controller.create(req), { auth: true, needsBody: true });
export const update = createAdapter((req) => controller.update(req), { auth: true, needsBody: true });
export const remove = createAdapter((req) => controller.remove(req), { auth: true });

// Week 3
export const assign = createAdapter((req) => controller.assign(req), { auth: true, needsBody: true });
export const listByDeveloper = createAdapter((req) => controller.listByDeveloper(req), { auth: true });
export const listByStatus = createAdapter((req) => controller.listByStatus(req), { auth: true });
export const search = createAdapter((req) => controller.search(req), { auth: true });
export const stats = createAdapter((req) => controller.stats(req), { auth: true });
