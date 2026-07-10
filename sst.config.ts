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
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      home: "aws",
    };
  },
  async run() {
    // --- Secrets ---
    // Set before deploy with: npx sst secret set JwtSecret <a-long-random-value>
    const jwtSecret = new sst.Secret("JwtSecret");

    // --- Tables ---
    const tasks = new sst.aws.Dynamo("Tasks", {
      fields: { id: "string" },
      primaryIndex: { hashKey: "id" },
    });

    // Developers: primary key on id, plus a GSI on email for login lookups.
    const developers = new sst.aws.Dynamo("Developers", {
      fields: { id: "string", email: "string" },
      primaryIndex: { hashKey: "id" },
      globalIndexes: { EmailIndex: { hashKey: "email" } },
    });

    // --- HTTP API ---
    const api = new sst.aws.ApiGatewayV2("TaskApi");

    // Shared function args: access to both tables + the JWT secret as an env var.
    const link = [tasks, developers];
    const environment = { JWT_SECRET: jwtSecret.value };
    const fn = (handler: string, extra = {}) => ({ handler, link, environment, ...extra });

    // Auth (public: no token required)
    api.route("POST /login", fn("src/handlers/developers.login"));
    api.route("POST /developers", fn("src/handlers/developers.register"));

    // Developers (JWT enforced in the handler)
    api.route("GET /developers", fn("src/handlers/developers.list"));
    api.route("GET /developers/{id}", fn("src/handlers/developers.get"));

    // Tasks. More specific literal routes are declared before "/tasks/{id}".
    // (API Gateway v2 prefers literal segments over path variables regardless of
    // order, but keeping them first mirrors the local Express ordering.)
    api.route("GET /tasks", fn("src/handlers/tasks.list"));
    api.route("POST /tasks", fn("src/handlers/tasks.create"));
    api.route("GET /tasks/stats", fn("src/handlers/tasks.stats"));
    api.route("GET /tasks/search", fn("src/handlers/tasks.search"));
    api.route("GET /tasks/status/{status}", fn("src/handlers/tasks.listByStatus"));
    api.route("GET /tasks/developer/{developerId}", fn("src/handlers/tasks.listByDeveloper"));
    api.route("PUT /tasks/{id}/assign", fn("src/handlers/tasks.assign"));
    api.route("GET /tasks/{id}", fn("src/handlers/tasks.get"));
    api.route("PUT /tasks/{id}", fn("src/handlers/tasks.update"));
    api.route("DELETE /tasks/{id}", fn("src/handlers/tasks.remove"));

    // API documentation (static, public; no table or secret access needed).
    api.route("GET /docs", { handler: "src/handlers/docs.ui" });
    api.route("GET /docs.json", { handler: "src/handlers/docs.spec" });

    return {
      api: api.url,
    };
  },
});
