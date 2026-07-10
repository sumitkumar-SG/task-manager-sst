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
 * date, `assignedTo` (a developer id) is optional. Server-managed fields (id,
 * createdAt, updatedAt) are never trusted from the client.
 */
function validateTaskInput(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw badRequest("Request body must be a JSON object");
  }

  const { title, description, status, priority, dueDate, assignedTo } = input;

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

  let normalisedAssignedTo = null;
  if (assignedTo !== undefined && assignedTo !== null) {
    if (typeof assignedTo !== "string" || assignedTo.trim() === "") {
      throw badRequest("assignedTo must be a developer id string");
    }
    normalisedAssignedTo = assignedTo;
  }

  return {
    title: title.trim(),
    description: typeof description === "string" ? description : "",
    status: status ?? "todo",
    priority: priority ?? "medium",
    dueDate: normalisedDueDate,
    assignedTo: normalisedAssignedTo,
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
 * Task service: business logic over a repository. An optional `developerService`
 * enables assignment features (validating the developer exists and hydrating it
 * into the "join" response); when omitted, the plain CRUD paths still work.
 */
export function createTaskService(repository, developerService = null) {
  // Throws 404 if the developer id is set but does not exist. No-ops when there
  // is no developer service wired in (e.g. plain CRUD unit tests).
  async function assertDeveloperExists(developerId) {
    if (developerId == null || !developerService) return;
    await developerService.getById(developerId); // throws notFound if missing
  }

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
      await assertDeveloperExists(fields.assignedTo);
      const now = new Date().toISOString();
      const task = { id: randomUUID(), ...fields, createdAt: now, updatedAt: now };
      return repository.create(task);
    },

    async update(id, input) {
      const existing = await repository.getById(id);
      if (!existing) throw notFound(`Task '${id}' not found`);

      const fields = validateTaskInput(input);
      await assertDeveloperExists(fields.assignedTo);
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

    // --- Week 3: assignment, filtering, search, stats ---

    /** Assign (or reassign) a task to a developer. */
    async assign(id, developerId) {
      if (typeof developerId !== "string" || developerId.trim() === "") {
        throw badRequest("developerId is required");
      }
      const existing = await repository.getById(id);
      if (!existing) throw notFound(`Task '${id}' not found`);
      await assertDeveloperExists(developerId); // 404 if developer missing

      const updated = { ...existing, assignedTo: developerId, updatedAt: new Date().toISOString() };
      return repository.update(updated);
    },

    /** Tasks for a developer, hydrated with the developer ("join"). */
    async listByDeveloper(developerId) {
      // Throws 404 if the developer does not exist (also gives us the public dev).
      const developer = developerService ? await developerService.getById(developerId) : null;
      const all = await repository.listAll();
      const tasks = all.filter((t) => t.assignedTo === developerId);
      return { developer, tasks, count: tasks.length };
    },

    async listByStatus(status) {
      if (!STATUSES.includes(status)) {
        throw badRequest(`status must be one of: ${STATUSES.join(", ")}`);
      }
      const all = await repository.listAll();
      const items = all.filter((t) => t.status === status);
      return { items, count: items.length };
    },

    async search(query) {
      const q = typeof query === "string" ? query.trim().toLowerCase() : "";
      if (q === "") throw badRequest("query is required");
      const all = await repository.listAll();
      const items = all.filter(
        (t) =>
          (t.title ?? "").toLowerCase().includes(q) ||
          (t.description ?? "").toLowerCase().includes(q),
      );
      return { items, count: items.length, query: q };
    },

    async stats() {
      const all = await repository.listAll();
      const byStatus = { todo: 0, in_progress: 0, done: 0 };
      for (const t of all) {
        if (t.status in byStatus) byStatus[t.status] += 1;
      }
      return {
        total: all.length,
        completed: byStatus.done,
        pending: byStatus.todo + byStatus.in_progress,
        byStatus,
      };
    },
  };
}
