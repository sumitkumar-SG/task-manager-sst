import { randomUUID } from "node:crypto";

import { badRequest, notFound } from "../lib/http-error.js";

export const STATUSES = ["todo", "in_progress", "done"];
export const PRIORITIES = ["low", "medium", "high"];

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_TITLE_LENGTH = 200;
const MAX_DESCRIPTION_LENGTH = 2000;

/**
 * Validate and normalise the client-supplied fields of a task.
 *
 * Used by both create (POST) and update (PUT), which share full-object
 * semantics: `title` is required, enums are checked, `dueDate` must parse as a
 * date. Returns only the writable fields; server-managed fields (id, createdAt,
 * updatedAt) are set by the service, never trusted from the client.
 */
function validateTaskInput(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw badRequest("Request body must be a JSON object");
  }

  const { title, description, status, priority, dueDate } = input;

  if (typeof title !== "string" || title.trim() === "") {
    throw badRequest("title is required and must be a non-empty string");
  }
  if (title.length > MAX_TITLE_LENGTH) {
    throw badRequest(`title must be at most ${MAX_TITLE_LENGTH} characters`);
  }

  if (description !== undefined && typeof description !== "string") {
    throw badRequest("description must be a string");
  }
  if (typeof description === "string" && description.length > MAX_DESCRIPTION_LENGTH) {
    throw badRequest(`description must be at most ${MAX_DESCRIPTION_LENGTH} characters`);
  }

  if (status !== undefined && !STATUSES.includes(status)) {
    throw badRequest(`status must be one of: ${STATUSES.join(", ")}`);
  }

  if (priority !== undefined && !PRIORITIES.includes(priority)) {
    throw badRequest(`priority must be one of: ${PRIORITIES.join(", ")}`);
  }

  let normalisedDueDate = null;
  if (dueDate !== undefined && dueDate !== null) {
    if (typeof dueDate !== "string" || Number.isNaN(Date.parse(dueDate))) {
      throw badRequest("dueDate must be a valid ISO date string");
    }
    normalisedDueDate = new Date(dueDate).toISOString();
  }

  return {
    title: title.trim(),
    description: typeof description === "string" ? description : "",
    status: status ?? "todo",
    priority: priority ?? "medium",
    dueDate: normalisedDueDate,
  };
}

/** Parse + clamp the pagination limit. Falls back to the default on garbage. */
function parseLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === "") return DEFAULT_LIMIT;
  const n = Number(rawLimit);
  if (!Number.isInteger(n) || n < 1) {
    throw badRequest("limit must be a positive integer");
  }
  return Math.min(n, MAX_LIMIT);
}

/**
 * Task service: business logic over a repository. The repository is injected so
 * the same service runs against DynamoDB (deployed) or the in-memory store
 * (local + tests).
 */
export function createTaskService(repository) {
  return {
    async list({ limit, cursor } = {}) {
      const parsedLimit = parseLimit(limit);
      const { items, nextCursor } = await repository.list({
        limit: parsedLimit,
        cursor: cursor ?? null,
      });
      return {
        items,
        pagination: { limit: parsedLimit, count: items.length, nextCursor },
      };
    },

    async getById(id) {
      const task = await repository.getById(id);
      if (!task) throw notFound(`Task '${id}' not found`);
      return task;
    },

    async create(input) {
      const fields = validateTaskInput(input);
      const now = new Date().toISOString();
      const task = {
        id: randomUUID(),
        ...fields,
        createdAt: now,
        updatedAt: now,
      };
      return repository.create(task);
    },

    async update(id, input) {
      const existing = await repository.getById(id);
      if (!existing) throw notFound(`Task '${id}' not found`);

      const fields = validateTaskInput(input);
      const updated = {
        ...fields,
        id: existing.id, // immutable
        createdAt: existing.createdAt, // immutable
        updatedAt: new Date().toISOString(),
      };
      return repository.update(updated);
    },

    async remove(id) {
      const removed = await repository.remove(id);
      if (!removed) throw notFound(`Task '${id}' not found`);
      return removed;
    },
  };
}
