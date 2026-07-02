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
