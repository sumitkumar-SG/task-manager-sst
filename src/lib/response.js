/**
 * Response abstraction layer.
 *
 * Every controller returns one of these plain `{ statusCode, body }` objects.
 * Environment adapters (Lambda / Express) decide how to serialise them, so the
 * controller/service code never touches transport-specific details.
 *
 * Shapes (stable API contract):
 *   success -> { data: <payload> }
 *   error   -> { error: { message: <string> } }
 */

const make = (statusCode, body) => ({ statusCode, body });

// --- success helpers ---
export const ok = (data) => make(200, { data });
export const created = (data) => make(201, { data });

/**
 * Raw HTML response (e.g. the Swagger UI page). `raw: true` tells the adapters
 * to send the body verbatim instead of JSON-stringifying it, with a text/html
 * content type. Note: the standard `{ data } / { error }` envelope does not
 * apply here.
 */
export const html = (body, statusCode = 200) => ({
  statusCode,
  body,
  contentType: "text/html; charset=utf-8",
  raw: true,
});

// --- error helpers ---
export const badRequest = (message) => make(400, { error: { message } });
export const notFound = (message = "Not found") => make(404, { error: { message } });
export const serverError = (message = "Internal server error") =>
  make(500, { error: { message } });

/**
 * Build an error response from an arbitrary thrown value. Known HttpErrors map
 * to their own status; everything else collapses to a generic 500 so internal
 * messages are never exposed to the client.
 */
export const fromError = (err) => {
  if (err && typeof err.statusCode === "number") {
    return make(err.statusCode, { error: { message: err.message } });
  }
  // Log the real cause server-side for debugging, return a safe message.
  console.error("Unexpected error:", err);
  return serverError();
};
