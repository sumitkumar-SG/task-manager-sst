/// <reference path="./.sst/platform/config.d.ts" />

// SST v3 (Ion) infrastructure definition.
//
// NOTE: SST requires this single infra file to be TypeScript (`sst.config.ts`).
// All application code (handlers, controllers, services, repositories) is plain
// JavaScript, as agreed. This file only declares cloud resources, no app logic.

export default $config({
  app(input) {
    return {
      name: "task-manager-sst",
      // On non-production stages, tear everything down on `sst remove`.
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    // DynamoDB table. `id` is the partition (hash) key; every task is stored
    // under its uuid. Other attributes are schemaless in DynamoDB, so we only
    // declare the key attribute here.
    const table = new sst.aws.Dynamo("Tasks", {
      fields: { id: "string" },
      primaryIndex: { hashKey: "id" },
    });

    // HTTP API (API Gateway v2). Each route is backed by a Lambda handler that
    // is granted access to the table via `link`. At runtime the handler reads
    // the resolved table name through `Resource.Tasks.name`.
    const api = new sst.aws.ApiGatewayV2("TaskApi");

    api.route("GET /tasks", { handler: "src/handlers/tasks.list", link: [table] });
    api.route("GET /tasks/{id}", { handler: "src/handlers/tasks.get", link: [table] });
    api.route("POST /tasks", { handler: "src/handlers/tasks.create", link: [table] });
    api.route("PUT /tasks/{id}", { handler: "src/handlers/tasks.update", link: [table] });
    api.route("DELETE /tasks/{id}", { handler: "src/handlers/tasks.remove", link: [table] });

    // API documentation (static; no table access needed).
    api.route("GET /docs", { handler: "src/handlers/docs.ui" });
    api.route("GET /docs.json", { handler: "src/handlers/docs.spec" });

    // Printed after `sst deploy` / `sst dev`.
    return {
      api: api.url,
    };
  },
});
