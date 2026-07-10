import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";

import { unauthorized } from "./http-error.js";

/**
 * Authentication helpers shared by the deployed Lambdas, the local Express
 * server and the tests.
 *
 * The JWT secret comes from `process.env.JWT_SECRET`. Deployed functions receive
 * it from an `sst.Secret` (see sst.config.ts); locally/tests it falls back to a
 * dev-only value. Set a strong random secret in production.
 */
const JWT_SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1h";
const BCRYPT_ROUNDS = 12;

export const hashPassword = (plain) => bcrypt.hash(plain, BCRYPT_ROUNDS);
export const comparePassword = (plain, hash) => bcrypt.compare(plain, hash);

/** Sign a JWT for a developer. `sub` is the developer id. */
export const signToken = (developer) =>
  jwt.sign({ sub: developer.id, email: developer.email }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });

/**
 * Verify a JWT and return the identity `{ developerId, email }`. Throws a 401
 * HttpError on a missing/invalid/expired token (expired and malformed are not
 * distinguished, to avoid leaking token details).
 */
export function verifyToken(token) {
  if (!token) throw unauthorized("Missing authentication token");
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    return { developerId: payload.sub, email: payload.email };
  } catch {
    throw unauthorized("Invalid or expired token");
  }
}

/** Extract a Bearer token from a headers object (case-insensitive key). */
export function bearerFromHeaders(headers = {}) {
  const raw = headers.authorization || headers.Authorization || "";
  const [scheme, token] = raw.split(" ");
  return scheme === "Bearer" && token ? token : null;
}
