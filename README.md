# Task Manager API (SST v3 + DynamoDB)

A CRUD API for managing tasks, built on **SST v3 (Ion)** with **DynamoDB**, using a
**controller → service → repository** architecture and a standardised response layer.

> The brief referenced `npx create-sst@latest`, which scaffolds the now-deprecated SST v2.
> This project uses the current, maintained **SST v3**. All application code is plain
> JavaScript (ESM); only `sst.config.ts` is TypeScript, because SST requires its infra
> file to be `.ts`. It contains infra declarations only, no application logic.

## Task model

| Field         | Type                                  | Notes                                  |
| ------------- | ------------------------------------- | -------------------------------------- |
| `id`          | string (uuid)                         | Server-generated                       |
| `title`       | string (required)                     | Non-empty, max 200 chars               |
| `description` | string                                | Optional, defaults to `""`             |
| `status`      | `todo` \| `in_progress` \| `done`     | Defaults to `todo`                     |
| `priority`    | `low` \| `medium` \| `high`           | Defaults to `medium`                   |
| `createdAt`   | string (ISO 8601)                     | Server-set, immutable                  |
| `updatedAt`   | string (ISO 8601)                     | Server-set on create and every update  |
| `dueDate`     | string (ISO 8601) \| null             | Optional, validated                    |

## Endpoints

| Method | Path           | Description                                            |
| ------ | -------------- | ----------------------------------------------------- |
| GET    | `/tasks`       | List tasks with pagination (`?limit=` + `?cursor=`)   |
| GET    | `/tasks/:id`   | Get a single task                                     |
| POST   | `/tasks`       | Create a task                                         |
| PUT    | `/tasks/:id`   | Replace an existing task                              |
| DELETE | `/tasks/:id`   | Delete a task                                         |
| GET    | `/docs`        | Swagger UI (interactive API documentation)            |
| GET    | `/docs.json`   | Raw OpenAPI 3.0 spec (for Postman, codegen, etc.)     |

Responses follow a single contract:

```jsonc
// success
{ "data": { /* task or { items, pagination } */ } }
// error
{ "error": { "message": "title is required and must be a non-empty string" } }
```

### Pagination

`GET /tasks` accepts `limit` (default 20, max 100) and an opaque `cursor`.
The response includes `pagination: { limit, count, nextCursor }`; pass `nextCursor`
back as `?cursor=` to fetch the next page. When `nextCursor` is `null`, you have reached
the end.

> DynamoDB paginates by cursor (`LastEvaluatedKey`), not by numeric offset, so we expose a
> cursor. The in-memory store emulates the identical cursor contract for local development.

## Architecture

```
HTTP request
  └─ adapter (Lambda handler  OR  Express route)   normalises -> { params, query, body }
       └─ controller       maps result/error -> { statusCode, body }   (src/controllers)
            └─ service      validation, defaults, business rules        (src/services)
                 └─ repository   DynamoDB  OR  in-memory                 (src/repositories)
```

The repository is dependency-injected, so the **same** controller and service run over
DynamoDB when deployed and over an in-memory store locally. The response abstraction
(`src/lib/response.js`) keeps transport details out of the business logic.

```
src/
  handlers/tasks.js                 Lambda entrypoints (wired to DynamoDB repo)
  local/server.js                   Express harness (wired to in-memory repo)
  controllers/task.controller.js    framework-agnostic request -> response
  services/task.service.js          validation, defaults, HttpError
  repositories/
    task.repository.dynamo.js        DynamoDB implementation
    task.repository.memory.js        in-memory implementation
  lib/
    response.js                      ok / created / badRequest / notFound / fromError
    http-error.js                    Error carrying an HTTP status code
    cursor.js                        opaque base64 pagination cursor
test/                               node:test unit tests
sst.config.ts                       SST v3 infra (DynamoDB table + API Gateway routes)
```

## Run locally (no AWS account needed)

```bash
npm install
npm test          # unit tests (CRUD, validation, 404s, pagination)
npm run local     # starts http://localhost:3000 over the in-memory store
```

> The local server listens on port 3000 by default. If something else is already using it
> (for example the earlier `book-api`), pick another port: `PORT=3100 npm run local`, and use
> that port in the curl commands below.

Then open the interactive docs at **http://localhost:3000/docs** (Swagger UI), or fetch the raw
spec from `http://localhost:3000/docs.json`. The single OpenAPI source of truth lives in
`src/docs/openapi.js`, and its status/priority enums are imported from the service layer so the
docs cannot drift from the validation rules. Swagger UI loads its assets from a CDN, so viewing
the page needs internet access.

Example session:

```bash
# create
curl -s -X POST http://localhost:3000/tasks \
  -H 'content-type: application/json' \
  -d '{"title":"Write report","priority":"high","dueDate":"2026-08-01"}'

# list (paginated)
curl -s 'http://localhost:3000/tasks?limit=2'

# get one (use an id from the create/list response)
curl -s http://localhost:3000/tasks/<id>

# update
curl -s -X PUT http://localhost:3000/tasks/<id> \
  -H 'content-type: application/json' \
  -d '{"title":"Write report","status":"done"}'

# delete
curl -s -X DELETE http://localhost:3000/tasks/<id>
```

## Deploy to AWS

The local store is per-process and resets on restart. To get persistent storage on real
DynamoDB, deploy with SST. You need your own AWS account and credentials.

1. Install the AWS CLI and configure credentials:
   ```bash
   aws configure          # or export AWS_PROFILE / AWS_ACCESS_KEY_ID etc.
   ```
2. Deploy a dev stage (SST downloads its engine on first run):
   ```bash
   npm run deploy         # = sst deploy --stage dev
   ```
   SST prints the API URL, e.g. `api: https://abc123.execute-api.eu-west-2.amazonaws.com`.
3. Exercise the live API exactly as above, using that URL instead of `localhost:3000`.
4. Tear everything down when finished to avoid charges:
   ```bash
   npm run remove         # = sst remove --stage dev
   ```

`sst dev` (live Lambda development) is also available via `npm run dev`, but it likewise
requires AWS credentials.

> The DynamoDB `list` uses `Scan`, which is fine for this assignment. For a large
> production table you would model access patterns with a sort key or a GSI and `Query`
> instead of scanning the whole table.
