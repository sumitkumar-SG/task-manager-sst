import { test, describe } from "node:test";
import assert from "node:assert/strict";

import { openApiSpec } from "../src/docs/openapi.js";
import { swaggerUiHtml } from "../src/docs/swagger-ui.js";
import { createDocsController } from "../src/controllers/docs.controller.js";
import { STATUSES, PRIORITIES } from "../src/services/task.service.js";

describe("openapi spec", () => {
  test("is a valid-looking OpenAPI 3 document", () => {
    assert.equal(openApiSpec.openapi, "3.0.3");
    assert.equal(openApiSpec.info.title, "Advanced Task Manager API");
    assert.ok(openApiSpec.info.version);
  });

  test("documents the core task endpoints", () => {
    assert.deepEqual(Object.keys(openApiSpec.paths["/tasks"]).sort(), ["get", "post"]);
    assert.deepEqual(
      Object.keys(openApiSpec.paths["/tasks/{id}"]).sort(),
      ["delete", "get", "put"],
    );
  });

  test("documents the auth + developer + advanced task endpoints", () => {
    for (const p of [
      "/login",
      "/developers",
      "/developers/{id}",
      "/tasks/stats",
      "/tasks/search",
      "/tasks/status/{status}",
      "/tasks/developer/{developerId}",
      "/tasks/{id}/assign",
    ]) {
      assert.ok(openApiSpec.paths[p], `expected path ${p} to be documented`);
    }
    assert.ok(openApiSpec.components.securitySchemes.bearerAuth, "expected bearerAuth scheme");
  });

  test("enums stay in sync with the service layer", () => {
    assert.deepEqual(openApiSpec.components.schemas.Task.properties.status.enum, STATUSES);
    assert.deepEqual(openApiSpec.components.schemas.Task.properties.priority.enum, PRIORITIES);
  });
});

describe("swagger UI page", () => {
  test("inlines the spec and loads the bundle", () => {
    const page = swaggerUiHtml(openApiSpec);
    assert.match(page, /SwaggerUIBundle/);
    assert.match(page, /Task Manager API/);
    // The `<` in any embedded </script> must be escaped so it can't break out.
    assert.doesNotMatch(page, /<\/script>\s*<\/script>/);
  });
});

describe("docs controller", () => {
  const docs = createDocsController();

  test("ui() returns a raw HTML response", async () => {
    const res = await docs.ui();
    assert.equal(res.raw, true);
    assert.match(res.contentType, /text\/html/);
    assert.match(res.body, /swagger-ui/);
  });

  test("spec() returns the un-enveloped spec", async () => {
    const res = await docs.spec();
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.openapi, "3.0.3"); // top-level, not wrapped in { data }
  });
});
