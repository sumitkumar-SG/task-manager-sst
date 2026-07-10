import { createTaskController } from "../controllers/task.controller.js";
import { createTaskService } from "../services/task.service.js";
import { createDynamoTaskRepository } from "../repositories/task.repository.dynamo.js";
import { badRequest } from "../lib/response.js";
import { toLambdaResponse } from "../lib/lambda.js";

/**
 * AWS Lambda entrypoints (API Gateway v2 / HTTP API).
 *
 * These are thin adapters: they translate the proxy event into the controller's
 * normalised `{ params, query, body }` request, then serialise the controller's
 * `{ statusCode, body }` result into a Lambda proxy response. All real logic
 * lives in the controller -> service -> repository chain below.
 */
const controller = createTaskController(createTaskService(createDynamoTaskRepository()));

/** Parse a JSON body, returning a sentinel on malformed input. */
const INVALID_JSON = Symbol("invalid-json");
function parseBody(event) {
  if (event.body === undefined || event.body === null || event.body === "") return undefined;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return INVALID_JSON;
  }
}

/** Wrap a controller method as a Lambda handler. */
function adapt(method, { needsBody = false } = {}) {
  return async (event) => {
    const request = {
      params: event.pathParameters ?? {},
      query: event.queryStringParameters ?? {},
    };

    if (needsBody) {
      const body = parseBody(event);
      if (body === INVALID_JSON) {
        return toLambdaResponse(badRequest("Request body must be valid JSON"));
      }
      request.body = body;
    }

    return toLambdaResponse(await method(request));
  };
}

export const list = adapt((req) => controller.list(req));
export const get = adapt((req) => controller.get(req));
export const create = adapt((req) => controller.create(req), { needsBody: true });
export const update = adapt((req) => controller.update(req), { needsBody: true });
export const remove = adapt((req) => controller.remove(req));
