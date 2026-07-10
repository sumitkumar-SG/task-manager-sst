import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { createDeveloperService } from "../src/services/developer.service.js";
import { createMemoryDeveloperRepository } from "../src/repositories/developer.repository.memory.js";

const make = () => createDeveloperService(createMemoryDeveloperRepository());
const rejectsWithStatus = (fn, statusCode) =>
  assert.rejects(fn, (err) => err.statusCode === statusCode);

describe("register", () => {
  test("registers and never returns the password hash", async () => {
    const dev = await make().register({
      name: "Ada",
      email: "ada@example.com",
      password: "password123",
      skills: ["node", "dynamodb"],
    });
    assert.match(dev.id, /[0-9a-f-]{36}/);
    assert.equal(dev.email, "ada@example.com");
    assert.deepEqual(dev.skills, ["node", "dynamodb"]);
    assert.ok(dev.joinedAt);
    assert.equal(dev.passwordHash, undefined);
  });

  test("normalises email to lowercase", async () => {
    const dev = await make().register({ name: "A", email: "MiX@Example.com", password: "password123" });
    assert.equal(dev.email, "mix@example.com");
  });

  test("duplicate email is rejected with 409", async () => {
    const svc = make();
    await svc.register({ name: "A", email: "d@e.com", password: "password123" });
    await rejectsWithStatus(() => svc.register({ name: "B", email: "d@e.com", password: "password123" }), 409);
  });

  test("invalid email / short password / bad skills -> 400", async () => {
    await rejectsWithStatus(() => make().register({ name: "A", email: "bad", password: "password123" }), 400);
    await rejectsWithStatus(() => make().register({ name: "A", email: "a@b.com", password: "short" }), 400);
    await rejectsWithStatus(
      () => make().register({ name: "A", email: "a@b.com", password: "password123", skills: [1, 2] }),
      400,
    );
  });
});

describe("login", () => {
  test("valid credentials return a token + public developer", async () => {
    const svc = make();
    await svc.register({ name: "Ada", email: "ada@example.com", password: "password123" });
    const res = await svc.login({ email: "ada@example.com", password: "password123" });
    assert.ok(res.token);
    assert.equal(res.developer.email, "ada@example.com");
    assert.equal(res.developer.passwordHash, undefined);
  });

  test("wrong password and unknown email both give a generic 401", async () => {
    const svc = make();
    await svc.register({ name: "Ada", email: "ada@example.com", password: "password123" });
    await rejectsWithStatus(() => svc.login({ email: "ada@example.com", password: "nope12345" }), 401);
    await rejectsWithStatus(() => svc.login({ email: "nobody@example.com", password: "password123" }), 401);
  });
});

describe("getById", () => {
  test("404 for a missing developer", () => rejectsWithStatus(() => make().getById("nope"), 404));
});
