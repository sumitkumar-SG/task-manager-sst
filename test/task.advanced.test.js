import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { createTaskService } from "../src/services/task.service.js";
import { createMemoryTaskRepository } from "../src/repositories/task.repository.memory.js";
import { createDeveloperService } from "../src/services/developer.service.js";
import { createMemoryDeveloperRepository } from "../src/repositories/developer.repository.memory.js";

function makeStack() {
  const developerService = createDeveloperService(createMemoryDeveloperRepository());
  const taskService = createTaskService(createMemoryTaskRepository(), developerService);
  return { developerService, taskService };
}
const rejectsWithStatus = (fn, statusCode) =>
  assert.rejects(fn, (err) => err.statusCode === statusCode);
const registerDev = (svc, email) =>
  svc.register({ name: "Dev", email, password: "password123" });

describe("assignment", () => {
  test("create with a valid assignedTo attaches the developer", async () => {
    const { developerService, taskService } = makeStack();
    const dev = await registerDev(developerService, "ada@example.com");
    const task = await taskService.create({ title: "T", assignedTo: dev.id });
    assert.equal(task.assignedTo, dev.id);
  });

  test("create with an unknown assignedTo -> 404", async () => {
    const { taskService } = makeStack();
    await rejectsWithStatus(() => taskService.create({ title: "T", assignedTo: "missing" }), 404);
  });

  test("assign sets assignedTo; unknown task or developer -> 404", async () => {
    const { developerService, taskService } = makeStack();
    const dev = await registerDev(developerService, "ada@example.com");
    const task = await taskService.create({ title: "T" });

    const assigned = await taskService.assign(task.id, dev.id);
    assert.equal(assigned.assignedTo, dev.id);

    await rejectsWithStatus(() => taskService.assign("missing", dev.id), 404);
    await rejectsWithStatus(() => taskService.assign(task.id, "missing-dev"), 404);
  });

  test("assign requires a developerId", async () => {
    const { taskService } = makeStack();
    const task = await taskService.create({ title: "T" });
    await rejectsWithStatus(() => taskService.assign(task.id, ""), 400);
  });
});

describe("listByDeveloper (join)", () => {
  test("returns the developer plus only their tasks", async () => {
    const { developerService, taskService } = makeStack();
    const ada = await registerDev(developerService, "ada@example.com");
    const bob = await registerDev(developerService, "bob@example.com");
    await taskService.create({ title: "Ada task", assignedTo: ada.id });
    await taskService.create({ title: "Bob task", assignedTo: bob.id });

    const res = await taskService.listByDeveloper(ada.id);
    assert.equal(res.developer.id, ada.id);
    assert.equal(res.developer.passwordHash, undefined);
    assert.equal(res.count, 1);
    assert.equal(res.tasks[0].title, "Ada task");
  });

  test("unknown developer -> 404", async () => {
    const { taskService } = makeStack();
    await rejectsWithStatus(() => taskService.listByDeveloper("nope"), 404);
  });
});

describe("filtering / search / stats", () => {
  async function seeded() {
    const { taskService } = makeStack();
    await taskService.create({ title: "Write report", description: "quarterly", status: "todo" });
    await taskService.create({ title: "Fix bug", description: "login crash", status: "in_progress" });
    await taskService.create({ title: "Deploy", description: "ship it", status: "done" });
    return taskService;
  }

  test("listByStatus filters by status", async () => {
    const svc = await seeded();
    const res = await svc.listByStatus("done");
    assert.equal(res.count, 1);
    assert.equal(res.items[0].title, "Deploy");
  });

  test("listByStatus rejects an invalid status", async () => {
    const svc = await seeded();
    await rejectsWithStatus(() => svc.listByStatus("nope"), 400);
  });

  test("search matches title or description, case-insensitively", async () => {
    const svc = await seeded();
    const res = await svc.search("LOGIN");
    assert.equal(res.count, 1);
    assert.equal(res.items[0].title, "Fix bug");
  });

  test("search requires a non-empty query", async () => {
    const svc = await seeded();
    await rejectsWithStatus(() => svc.search("   "), 400);
  });

  test("stats counts total / completed / pending / byStatus", async () => {
    const svc = await seeded();
    const s = await svc.stats();
    assert.equal(s.total, 3);
    assert.equal(s.completed, 1);
    assert.equal(s.pending, 2);
    assert.deepEqual(s.byStatus, { todo: 1, in_progress: 1, done: 1 });
  });
});
