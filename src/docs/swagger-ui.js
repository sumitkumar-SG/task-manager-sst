/**
 * Renders a self-contained Swagger UI page for a given OpenAPI spec.
 *
 * Swagger UI's assets are loaded from a CDN, and the spec is inlined into the
 * page (via `spec:` rather than `url:`), so the page needs no extra API route
 * and works the same locally and once deployed. It does require internet access
 * in the browser to fetch the CDN assets.
 */
const SWAGGER_UI_VERSION = "5.17.14";

export function swaggerUiHtml(spec) {
  // Guard against `</script>` sequences inside string values breaking the page.
  const specJson = JSON.stringify(spec).replace(/</g, "\\u003c");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Task Manager API Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@${SWAGGER_UI_VERSION}/swagger-ui.css" />
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@${SWAGGER_UI_VERSION}/swagger-ui-bundle.js" crossorigin></script>
  <script>
    window.onload = function () {
      window.ui = SwaggerUIBundle({
        spec: ${specJson},
        dom_id: "#swagger-ui",
        deepLinking: true,
      });
    };
  </script>
</body>
</html>`;
}
