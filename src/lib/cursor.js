import { badRequest } from "./http-error.js";

/**
 * Opaque pagination cursor helpers.
 *
 * A cursor is just a base64url-encoded JSON blob. Callers treat it as opaque;
 * internally the DynamoDB repository stores a `LastEvaluatedKey` and the memory
 * repository stores an `{ offset }`. Either way the wire format is identical, so
 * the API contract does not leak the storage engine.
 */

export const encodeCursor = (value) => {
  if (value === null || value === undefined) return null;
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
};

export const decodeCursor = (cursor) => {
  if (cursor === null || cursor === undefined || cursor === "") return null;
  try {
    return JSON.parse(Buffer.from(String(cursor), "base64url").toString("utf8"));
  } catch {
    throw badRequest("Invalid pagination cursor");
  }
};
