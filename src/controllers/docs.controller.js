import { html } from "../lib/response.js";
import { openApiSpec } from "../docs/openapi.js";
import { swaggerUiHtml } from "../docs/swagger-ui.js";

/**
 * Serves API documentation. Static content only (no service/repository), so it
 * needs no DynamoDB access.
 *
 *   GET /docs       -> Swagger UI page (HTML)
 *   GET /docs.json  -> the raw OpenAPI spec (JSON, un-enveloped for tooling)
 */
export function createDocsController() {
  return {
    async ui() {
      return html(swaggerUiHtml(openApiSpec));
    },

    async spec() {
      // Deliberately NOT wrapped in `{ data }`: OpenAPI tooling expects the
      // document at the top level.
      return { statusCode: 200, body: openApiSpec };
    },
  };
}
