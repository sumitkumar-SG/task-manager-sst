import { STATUSES, PRIORITIES } from "../services/task.service.js";

/**
 * OpenAPI 3.0 specification, kept as a single source of truth in code.
 *
 * The enums pull directly from the service layer so the docs can never drift
 * from the validation rules. This object is:
 *   - inlined into the Swagger UI page at `GET /docs`
 *   - served verbatim at `GET /docs.json` for external tooling (Postman, etc.)
 */

const taskProperties = {
  id: { type: "string", format: "uuid", readOnly: true, example: "5e08fb61-b899-4cdf-b8c2-d26e8fa942fc" },
  title: { type: "string", maxLength: 200, example: "Write report" },
  description: { type: "string", maxLength: 2000, example: "Quarterly summary for the client" },
  status: { type: "string", enum: STATUSES, example: "todo" },
  priority: { type: "string", enum: PRIORITIES, example: "high" },
  createdAt: { type: "string", format: "date-time", readOnly: true },
  updatedAt: { type: "string", format: "date-time", readOnly: true },
  dueDate: { type: "string", format: "date-time", nullable: true, example: "2026-08-01T00:00:00.000Z" },
};

const idParam = {
  name: "id",
  in: "path",
  required: true,
  description: "Task id (uuid).",
  schema: { type: "string" },
};

export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Task Manager API",
    version: "1.0.0",
    description:
      "CRUD API for managing tasks, built on SST v3 + DynamoDB using a " +
      "controller-service-repository architecture. Success responses are wrapped " +
      "in `{ data }`; errors in `{ error: { message } }`.",
  },
  // Relative base so "Try it out" targets whichever host serves the docs
  // (localhost when running locally, the API Gateway URL when deployed).
  servers: [{ url: "/", description: "Current host" }],
  tags: [{ name: "Tasks", description: "Task CRUD operations" }],
  paths: {
    "/tasks": {
      get: {
        tags: ["Tasks"],
        summary: "List tasks (paginated)",
        parameters: [
          {
            name: "limit",
            in: "query",
            description: "Page size (default 20, max 100).",
            schema: { type: "integer", minimum: 1, maximum: 100, default: 20 },
          },
          {
            name: "cursor",
            in: "query",
            description: "Opaque pagination cursor from a previous response's `nextCursor`.",
            schema: { type: "string" },
          },
        ],
        responses: {
          200: {
            description: "A page of tasks.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TaskListResponse" } } },
          },
          400: { $ref: "#/components/responses/BadRequest" },
        },
      },
      post: {
        tags: ["Tasks"],
        summary: "Create a task",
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
        },
      },
    },
    "/tasks/{id}": {
      get: {
        tags: ["Tasks"],
        summary: "Get a task by id",
        parameters: [idParam],
        responses: {
          200: {
            description: "The requested task.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TaskResponse" } } },
          },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
      put: {
        tags: ["Tasks"],
        summary: "Replace a task",
        parameters: [idParam],
        requestBody: {
          required: true,
          content: { "application/json": { schema: { $ref: "#/components/schemas/TaskInput" } } },
        },
        responses: {
          200: {
            description: "The updated task.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TaskResponse" } } },
          },
          400: { $ref: "#/components/responses/BadRequest" },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
      delete: {
        tags: ["Tasks"],
        summary: "Delete a task",
        parameters: [idParam],
        responses: {
          200: {
            description: "The deleted task.",
            content: { "application/json": { schema: { $ref: "#/components/schemas/TaskResponse" } } },
          },
          404: { $ref: "#/components/responses/NotFound" },
        },
      },
    },
  },
  components: {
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
        },
      },
      Pagination: {
        type: "object",
        properties: {
          limit: { type: "integer", example: 20 },
          count: { type: "integer", example: 2 },
          nextCursor: { type: "string", nullable: true, example: "eyJvZmZzZXQiOjJ9" },
        },
      },
      TaskListResponse: {
        type: "object",
        properties: {
          data: {
            type: "object",
            properties: {
              items: { type: "array", items: { $ref: "#/components/schemas/Task" } },
              pagination: { $ref: "#/components/schemas/Pagination" },
            },
          },
        },
      },
      TaskResponse: {
        type: "object",
        properties: { data: { $ref: "#/components/schemas/Task" } },
      },
      ErrorResponse: {
        type: "object",
        properties: {
          error: {
            type: "object",
            properties: { message: { type: "string", example: "Task 'abc' not found" } },
          },
        },
      },
    },
    responses: {
      BadRequest: {
        description: "Invalid input.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
      NotFound: {
        description: "Task not found.",
        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
      },
    },
  },
};
