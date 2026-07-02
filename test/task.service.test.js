import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { createTaskService } from "../src/services/task.service.js";
import { createMemoryTaskRepository } from "../src/repositories/task.repository.memory.js";
import { createTaskController } from "../src/controllers/task.controller.js";

const makeService = (seed = []) => createTaskService(createMemoryTaskRepository(seed));

// Helper: assert that an async fn rejects with an HttpError of a given status.
const rejectsWithStatus = (fn, statusCode) =>
  assert.rejects(fn, (err) => err.statusCode === statusCode);

describe("create", () => {
  test("creates a task with server-set id/timestamps and defaults", async () => {
    const service = makeService();
    const task = await service.create({ title: "Write report" });

    assert.equal(task.title, "Write report");
    assert.equal(task.description, "");
    assert.equal(task.status, "todo");
    assert.equal(task.priority, "medium");
    assert.equal(task.dueDate, null);
    assert.match(task.id, /[0-9a-f-]{36}/);
    assert.ok(task.createdAt);
    assert.equal(task.createdAt, task.updatedAt);
  });

  test("honours provided fields", async () => {
    const service = makeService();
    const task = await service.create({
      title: "Ship",
      description: "ship it",
      status: "in_progress",
      priority: "high",
      dueDate: "2026-08-01",
    });
    assert.equal(task.status, "in_progress");
    assert.equal(task.priority, "high");
    assert.equal(task.description, "ship it");
    assert.equal(task.dueDate, new Date("2026-08-01").toISOString());
  });

  test("rejects missing title", () => rejectsWithStatus(() => makeService().create({}), 400));
  test("rejects blank title", () =>
    rejectsWithStatus(() => makeService().create({ title: "   " }), 400));
  test("rejects invalid status", () =>
    rejectsWithStatus(() => makeService().create({ title: "x", status: "nope" }), 400));
  test("rejects invalid priority", () =>
    rejectsWithStatus(() => makeService().create({ title: "x", priority: "urgent" }), 400));
  test("rejects invalid dueDate", () =>
    rejectsWithStatus(() => makeService().create({ title: "x", dueDate: "not-a-date" }), 400));
  test("rejects non-object body", () =>
    rejectsWithStatus(() => makeService().create("oops"), 400));
});

describe("getById", () => {
  test("returns an existing task", async () => {
    const service = makeService();
    const created = await service.create({ title: "Find me" });
    const found = await service.getById(created.id);
    assert.equal(found.id, created.id);
  });

  test("404s for a missing task", () =>
    rejectsWithStatus(() => makeService().getById("does-not-exist"), 404));
});

describe("update", () => {
  test("updates fields, preserves id/createdAt, bumps updatedAt", async () => {
    const service = makeService();
    const created = await service.create({ title: "Old" });

    // Ensure the timestamp visibly advances.
    await new Promise((r) => setTimeout(r, 5));
    const updated = await service.update(created.id, { title: "New", status: "done" });

    assert.equal(updated.id, created.id);
    assert.equal(updated.title, "New");
    assert.equal(updated.status, "done");
    assert.equal(updated.createdAt, created.createdAt);
    assert.notEqual(updated.updatedAt, created.updatedAt);
  });

  test("404s when updating a missing task", () =>
    rejectsWithStatus(() => makeService().update("nope", { title: "x" }), 404));

  test("still validates on update", async () => {
    const service = makeService();
    const created = await service.create({ title: "Valid" });
    await rejectsWithStatus(() => service.update(created.id, { title: "" }), 400);
  });
});

describe("remove", () => {
  test("removes and returns the deleted task", async () => {
    const service = makeService();
    const created = await service.create({ title: "Delete me" });

    const removed = await service.remove(created.id);
    assert.equal(removed.id, created.id);
    await rejectsWithStatus(() => service.getById(created.id), 404);
  });

  test("404s when removing a missing task", () =>
    rejectsWithStatus(() => makeService().remove("nope"), 404));
});

describe("list / pagination", () => {
  // Seed deterministically-ordered tasks (memory repo sorts by createdAt, id).
  const seed = Array.from({ length: 5 }, (_, i) => ({
    id: `t${i + 1}`,
    title: `Task ${i + 1}`,
    description: "",
    status: "todo",
    priority: "medium",
    dueDate: null,
    createdAt: `2026-01-0${i + 1}T00:00:00.000Z`,
    updatedAt: `2026-01-0${i + 1}T00:00:00.000Z`,
  }));

  test("returns first page with a nextCursor", async () => {
    const service = makeService(seed);
    const page = await service.list({ limit: 2 });

    assert.equal(page.items.length, 2);
    assert.deepEqual(
      page.items.map((t) => t.id),
      ["t1", "t2"],
    );
    assert.equal(page.pagination.limit, 2);
    assert.equal(page.pagination.count, 2);
    assert.ok(page.pagination.nextCursor);
  });

  test("walks all pages via the cursor", async () => {
    const service = makeService(seed);
    const seen = [];
    let cursor = null;
    do {
      const page = await service.list({ limit: 2, cursor });
      seen.push(...page.items.map((t) => t.id));
      cursor = page.pagination.nextCursor;
    } while (cursor);

    assert.deepEqual(seen, ["t1", "t2", "t3", "t4", "t5"]);
  });

  test("defaults limit to 20 when omitted", async () => {
    const service = makeService(seed);
    const page = await service.list();
    assert.equal(page.pagination.limit, 20);
    assert.equal(page.items.length, 5);
    assert.equal(page.pagination.nextCursor, null);
  });

  test("rejects an invalid limit", () =>
    rejectsWithStatus(() => makeService(seed).list({ limit: "abc" }), 400));

  test("rejects an invalid cursor", () =>
    rejectsWithStatus(() => makeService(seed).list({ cursor: "!!!not-base64-json" }), 400));
});

describe("controller (response mapping)", () => {
  const makeController = (seed = []) =>
    createTaskController(makeService(seed));

  test("create returns 201 with { data }", async () => {
    const res = await makeController().create({ body: { title: "X" } });
    assert.equal(res.statusCode, 201);
    assert.equal(res.body.data.title, "X");
  });

  test("get of a missing task returns 404 with { error }", async () => {
    const res = await makeController().get({ params: { id: "nope" } });
    assert.equal(res.statusCode, 404);
    assert.ok(res.body.error.message);
  });

  test("create with bad input returns 400 with { error }", async () => {
    const res = await makeController().create({ body: {} });
    assert.equal(res.statusCode, 400);
    assert.ok(res.body.error.message);
  });
});
