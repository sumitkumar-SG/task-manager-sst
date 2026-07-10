import { STATUSES, PRIORITIES } from "../services/task.service.js";

/**
 * OpenAPI 3.0 specification, kept as a single source of truth in code.
 *
 * Enums pull directly from the service layer so the docs can never drift from
 * the validation rules. Served as Swagger UI at `GET /docs` and raw JSON at
 * `GET /docs.json`.
 */

const bearer = [{ bearerAuth: [] }];

const taskProperties = {
  id: { type: "string", format: "uuid", readOnly: true },
  title: { type: "string", maxLength: 200, example: "Write report" },
  description: { type: "string", maxLength: 2000, example: "Quarterly summary" },
  status: { type: "string", enum: STATUSES, example: "todo" },
  priority: { type: "string", enum: PRIORITIES, example: "high" },
  assignedTo: {
    type: "string",
    nullable: true,
    description: "Developer id this task is assigned to, or null.",
  },
  createdAt: { type: "string", format: "date-time", readOnly: true },
  updatedAt: { type: "string", format: "date-time", readOnly: true },
  dueDate: { type: "string", format: "date-time", nullable: true },
};

const developerProperties = {
  id: { type: "string", format: "uuid", readOnly: true },
  name: { type: "string", example: "Ada Lovelace" },
  email: { type: "string", format: "email", example: "ada@example.com" },
  skills: { type: "array", items: { type: "string" }, example: ["node", "dynamodb"] },
  joinedAt: { type: "string", format: "date-time", readOnly: true },
};

const idParam = (name, desc) => ({
  name,
  in: "path",
  required: true,
  description: desc,
  schema: { type: "string" },
});

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Advanced Task Manager API",
    version: "2.0.0",
    description:
      "Task manager on SST v3 + DynamoDB with JWT auth and developer management. " +
      "Success responses are wrapped in `{ data }`; errors in `{ error: { message } }`. " +
      "Obtain a token via `POST /login`, then send `Authorization: Bearer <token>`.",
  },
  servers: [{ url: "/", description: "Current host" }],
  tags: [
    { name: "Auth", description: "Login and registration" },
    { name: "Developers", description: "Developer management" },
    { name: "Tasks", description: "Task CRUD, assignment, filtering and stats" },
  ],
  paths: {
    "/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in and receive a JWT",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/LoginInput" } } },
        },
        responses: {
          200: {
            description: "A JWT and the developer.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/developers": {
      post: {
        tags: ["Auth"],
        summary: "Register a developer (public)",
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/DeveloperInput" } } },
        },
        responses: {
          201: {
            description: "The created developer.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/DeveloperResponse" } } },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          409: { $ref: "#/components/responses/Conflict" },
        },
      },
      get: {
        tags: ["Developers"],
        summary: "List developers",
        security: bearer,
        responses: {
          200: { description: "A page of developers." },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/developers/{id}": {
      get: {
        tags: ["Developers"],
        summary: "Get a developer by id",
        security: bearer,
        parameters: [idParam("id", "Developer id")],
        responses: {
          200: {
            description: "The developer.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/DeveloperResponse" } } },
          },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/tasks": {
      get: {
        tags: ["Tasks"],
        summary: "List tasks (paginated)",
        security: bearer,
        parameters: [
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          { name: "cursor", in: "query", schema: { type: "string" } },
        ],
        responses: {
          200: { description: "A page of tasks." },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
      post: {
        tags: ["Tasks"],
        summary: "Create a task",
        security: bearer,
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/TaskInput" } } },
        },
        responses: {
          201: {
            description: "The created task.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TaskResponse" } } },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/tasks/stats": {
      get: {
        tags: ["Tasks"],
        summary: "Task statistics (total, completed, pending, byStatus)",
        security: bearer,
        responses: {
          200: { description: "Statistics." },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/tasks/search": {
      get: {
        tags: ["Tasks"],
        summary: "Search tasks by title/description",
        security: bearer,
        parameters: [{ name: "query", in: "query", required: true, schema: { type: "string" } }],
        responses: {
          200: { description: "Matching tasks." },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/tasks/status/{status}": {
      get: {
        tags: ["Tasks"],
        summary: "Filter tasks by status",
        security: bearer,
        parameters: [
          { name: "status", in: "path", required: true, schema: { type: "string", enum: STATUSES } },
        ],
        responses: {
          200: { description: "Tasks with the given status." },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
        },
      },
    },
    "/tasks/developer/{developerId}": {
      get: {
        tags: ["Tasks"],
        summary: "Tasks for a developer (with the developer joined in)",
        security: bearer,
        parameters: [idParam("developerId", "Developer id")],
        responses: {
          200: { description: "`{ developer, tasks, count }`." },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/tasks/{id}": {
      get: {
        tags: ["Tasks"],
        summary: "Get a task by id",
        security: bearer,
        parameters: [idParam("id", "Task id")],
        responses: {
          200: { description: "The task.", content: { "application/json": { schema: { $ref: "#/components/schemas/TaskResponse" } } } },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
      put: {
        tags: ["Tasks"],
        summary: "Replace a task",
        security: bearer,
        parameters: [idParam("id", "Task id")],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/TaskInput" } } },
        },
        responses: {
          200: { description: "The updated task." },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
      delete: {
        tags: ["Tasks"],
        summary: "Delete a task",
        security: bearer,
        parameters: [idParam("id", "Task id")],
        responses: {
          200: { description: "The deleted task." },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
    "/tasks/{id}/assign": {
      put: {
        tags: ["Tasks"],
        summary: "Assign a task to a developer",
        security: bearer,
        parameters: [idParam("id", "Task id")],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["developerId"],
                properties: { developerId: { type: "string" } },
              },
            },
          },
        },
        responses: {
          200: { description: "The updated task." },
          400: { $ref: "#/components/responses/BadRequest" },
          401: { $ref: "#/components/responses/Unauthorized" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      Task: {
        type: "object",
        required: ["id", "title", "status", "priority", "createdAt", "updatedAt"],
        properties: taskProperties,
      },
      TaskInput: {
        type: "object",
        required: ["title"],
        properties: {
          title: taskProperties.title,
          description: taskProperties.description,
          status: taskProperties.status,
          priority: taskProperties.priority,
          dueDate: taskProperties.dueDate,
          assignedTo: taskProperties.assignedTo,
        },
      },
      TaskResponse: {
        type: "object",
        properties: { data: { $ref: "#/components/schemas/Task" } },
      },
      Developer: {
        type: "object",
        required: ["id", "name", "email", "skills", "joinedAt"],
        properties: developerProperties,
      },
      DeveloperInput: {
        type: "object",
        required: ["name", "email", "password"],
        properties: {
          name: developerProperties.name,
          email: developerProperties.email,
          password: { type: "string", minLength: 8, example: "password123" },
          skills: developerProperties.skills,
        },
      },
      DeveloperResponse: {
        type: "object",
        properties: { data: { $ref: "#/components/schemas/Developer" } },
      },
      LoginInput: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: developerProperties.email,
          password: { type: "string", example: "password123" },
        },
      },
      AuthResponse: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              token: { type: "string" },
              developer: { $ref: "#/components/schemas/Developer" },
            },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          error: { type: "object", properties: { message: { type: "string" } } },
        },
      },
    },
    responses: {
      BadRequest: {
        description: "Invalid input.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      Unauthorized: {
        description: "Missing or invalid token / credentials.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      NotFound: {
        description: "Resource not found.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      Conflict: {
        description: "Duplicate resource.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
    },
  },
};
