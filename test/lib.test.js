import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { ok, created, html, badRequest, notFound, serverError, fromError } from "../src/lib/response.js";
import { HttpError } from "../src/lib/http-error.js";
import { encodeCursor, decodeCursor } from "../src/lib/cursor.js";

describe("response helpers", () => {
  test("ok wraps payload in { data } with 200", () => {
    assert.deepEqual(ok({ a: 1 }), { statusCode: 200, body: { data: { a: 1 } } });
  });

  test("created uses 201", () => {
    assert.equal(created({}).statusCode, 201);
  });

  test("html marks a raw text/html response", () => {
    const res = html("<h1>hi</h1>");
    assert.equal(res.statusCode, 200);
    assert.equal(res.raw, true);
    assert.match(res.contentType, /text\/html/);
    assert.equal(res.body, "<h1>hi</h1>");
  });

  test("badRequest / notFound / serverError shapes", () => {
    assert.deepEqual(badRequest("bad"), { statusCode: 400, body: { error: { message: "bad" } } });
    assert.equal(notFound().statusCode, 404);
    assert.equal(serverError().statusCode, 500);
  });

  test("fromError maps an HttpError to its status", () => {
    const res = fromError(new HttpError(404, "missing"));
    assert.deepEqual(res, { statusCode: 404, body: { error: { message: "missing" } } });
  });

  test("fromError hides unexpected errors behind a generic 500", () => {
    const res = fromError(new Error("secret internal detail"));
    assert.equal(res.statusCode, 500);
    assert.equal(res.body.error.message, "Internal server error");
    assert.doesNotMatch(res.body.error.message, /secret/);
  });
});

describe("cursor", () => {
  test("round-trips an object", () => {
    const value = { offset: 40 };
    assert.deepEqual(decodeCursor(encodeCursor(value)), value);
  });

  test("encodes null/undefined to null", () => {
    assert.equal(encodeCursor(null), null);
    assert.equal(encodeCursor(undefined), null);
  });

  test("decodes empty/null to null", () => {
    assert.equal(decodeCursor(null), null);
    assert.equal(decodeCursor(""), null);
  });

  test("throws a 400 on a malformed cursor", () => {
    assert.throws(() => decodeCursor("!!!not valid!!!"), (err) => err.statusCode === 400);
  });
});
