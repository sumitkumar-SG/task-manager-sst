import { badRequest, fromError } from "./response.js";
import { verifyToken, bearerFromHeaders } from "./auth.js";

/**
 * Serialise a controller response object into an API Gateway v2 (Lambda proxy)
 * response.
 *
 * Honours the optional `contentType` and `raw` fields set by the response
 * helpers: JSON responses are stringified with an application/json content
 * type (the default); `raw` responses (e.g. HTML) are sent verbatim with their
 * declared content type.
 */
export const toLambdaResponse = ({ statusCode, body, contentType, raw }) => ({
  statusCode,
  headers: { "content-type": contentType ?? "application/json" },
  body: raw ? body : JSON.stringify(body),
});

/** Parse a JSON body from the event, returning a sentinel on malformed input. */
const INVALID_JSON = Symbol("invalid-json");
function parseBody(event) {
  if (event.body === undefined || event.body === null || event.body === "") return undefined;
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  try {
    return JSON.parse(raw);
  } catch {
    return INVALID_JSON;
  }
}

/**
 * Wrap a controller method as a Lambda handler. Translates the proxy event into
 * the controller's normalised `{ params, query, body }` request and serialises
 * the result.
 *
 * Options:
 *   - needsBody: parse and attach the JSON body (400 on malformed JSON).
 *   - auth:      require a valid Bearer JWT; attaches `request.auth` and returns
 *                401 when the token is missing/invalid/expired.
 */
export function createAdapter(method, { needsBody = false, auth = false } = {}) {
  return async (event) => {
    try {
      const request = {
        params: event.pathParameters ?? {},
        query: event.queryStringParameters ?? {},
      };

      if (auth) {
        request.auth = verifyToken(bearerFromHeaders(event.headers ?? {}));
      }

      if (needsBody) {
        const body = parseBody(event);
        if (body === INVALID_JSON) {
          return toLambdaResponse(badRequest("Request body must be valid JSON"));
        }
        request.body = body;
      }

      return toLambdaResponse(await method(request));
    } catch (err) {
      // Covers thrown auth failures (401) and any unexpected error (safe 500).
      return toLambdaResponse(fromError(err));
    }
  };
}
