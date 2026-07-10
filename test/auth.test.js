import { test, describe } from "node:test";
import assert from "node:assert/strict";

import {
  signToken,
  verifyToken,
  hashPassword,
  comparePassword,
  bearerFromHeaders,
} from "../src/lib/auth.js";

describe("jwt", () => {
  test("sign then verify roundtrips the identity", () => {
    const token = signToken({ id: "dev1", email: "a@b.com" });
    const identity = verifyToken(token);
    assert.equal(identity.developerId, "dev1");
    assert.equal(identity.email, "a@b.com");
  });

  test("missing token throws 401", () => {
    assert.throws(() => verifyToken(null), (e) => e.statusCode === 401);
  });

  test("tampered token throws 401", () => {
    const token = signToken({ id: "dev1", email: "a@b.com" });
    assert.throws(() => verifyToken(token + "tampered"), (e) => e.statusCode === 401);
  });
});

describe("bearerFromHeaders", () => {
  test("extracts a Bearer token (either header case)", () => {
    assert.equal(bearerFromHeaders({ authorization: "Bearer abc" }), "abc");
    assert.equal(bearerFromHeaders({ Authorization: "Bearer xyz" }), "xyz");
  });
  test("returns null for non-bearer / missing", () => {
    assert.equal(bearerFromHeaders({ authorization: "Basic abc" }), null);
    assert.equal(bearerFromHeaders({}), null);
  });
});

describe("password hashing", () => {
  test("hash is not the plaintext and compares correctly", async () => {
    const hash = await hashPassword("password123");
    assert.notEqual(hash, "password123");
    assert.match(hash, /^\$2[aby]\$/);
    assert.equal(await comparePassword("password123", hash), true);
    assert.equal(await comparePassword("wrongpass", hash), false);
  });
});
