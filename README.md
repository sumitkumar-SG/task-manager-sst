# Advanced Task Manager API (SST v3 + DynamoDB)

A task management API built on **SST v3 (Ion)** with **DynamoDB**, using a
**controller → service → repository** architecture and a standardised response layer.
It supports **JWT authentication**, **developer management**, **task assignment**, and
**filtering / search / statistics** (Week 3), on top of the original task CRUD (Week 2).

> The brief referenced `npx create-sst@latest`, which scaffolds the now-deprecated SST v2.
> This project uses the current, maintained **SST v3**. All application code is plain
> JavaScript (ESM); only `sst.config.ts` is TypeScript, because SST requires its infra
> file to be `.ts`. It contains infra declarations only, no application logic.

## Authentication

Obtain a token with `POST /login` (after registering via `POST /developers`), then send it on
every protected request:

```
Authorization: Bearer <token>
```

`POST /login` and `POST /developers` (registration) are public; **all other routes require a valid
JWT**. Passwords are hashed with bcryptjs and never returned; tokens are signed with `JWT_SECRET`.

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
| `assignedTo`  | string (developer id) \| null         | Optional; the developer the task is assigned to |

## Developer model

| Field      | Type              | Notes                                   |
| ---------- | ----------------- | --------------------------------------- |
| `id`       | string (uuid)     | Server-generated                        |
| `name`     | string (required) |                                         |
| `email`    | string (required) | Unique; used for login                  |
| `skills`   | string[]          | Optional, defaults to `[]`              |
| `joinedAt` | string (ISO 8601) | Server-set                              |
| `password` | string (input)    | Required on register; stored hashed, never returned |

## Endpoints

Auth = does the route require a Bearer token.

| Method | Path                          | Auth | Description                                        |
| ------ | ----------------------------- | :--: | ------------------------------------------------- |
| POST   | `/login`                      |  –   | Log in, returns `{ token, developer }`            |
| POST   | `/developers`                 |  –   | Register a developer                              |
| GET    | `/developers`                 |  ✔   | List developers                                   |
| GET    | `/developers/:id`             |  ✔   | Get a developer                                   |
| GET    | `/tasks`                      |  ✔   | List tasks, paginated (`?limit=` + `?cursor=`)    |
| POST   | `/tasks`                      |  ✔   | Create a task                                     |
| GET    | `/tasks/:id`                  |  ✔   | Get a task                                        |
| PUT    | `/tasks/:id`                  |  ✔   | Replace a task                                    |
| DELETE | `/tasks/:id`                  |  ✔   | Delete a task                                     |
| PUT    | `/tasks/:id/assign`           |  ✔   | Assign a task, body `{ developerId }`             |
| GET    | `/tasks/developer/:developerId` | ✔ | Tasks for a developer, with the developer joined in |
| GET    | `/tasks/status/:status`       |  ✔   | Filter tasks by status                            |
| GET    | `/tasks/search?query=`        |  ✔   | Search tasks by title/description                 |
| GET    | `/tasks/stats`                |  ✔   | `{ total, completed, pending, byStatus }`         |
| GET    | `/docs`                       |  –   | Swagger UI (interactive API documentation)        |
| GET    | `/docs.json`                  |  –   | Raw OpenAPI 3.0 spec                               |

> DynamoDB has no SQL JOIN. `GET /tasks/developer/:developerId` performs the "join" in the
> application layer, returning `{ developer, tasks, count }`.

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
  handlers/tasks.js                 Lambda entrypoints for tasks (auth-protected)
  handlers/developers.js            Lambda entrypoints for auth + developers
  handlers/docs.js                  Lambda entrypoints for the docs pages
  local/server.js                   Express harness (in-memory repos + auth middleware)
  controllers/{task,developer,docs}.controller.js   framework-agnostic request -> response
  services/task.service.js          task CRUD, assign, filter, search, stats
  services/developer.service.js     register / login / lookups
  repositories/
    task.repository.{dynamo,memory}.js        Task storage (two backends, one interface)
    developer.repository.{dynamo,memory}.js   Developer storage (incl. findByEmail)
  lib/
    auth.js                          JWT sign/verify + bcryptjs hash/compare
    lambda.js                        Lambda adapter (body parsing + auth: true option)
    response.js                      ok / created / badRequest / notFound / fromError
    http-error.js                    HttpError + badRequest/unauthorized/notFound/conflict
    cursor.js                        opaque base64 pagination cursor
  docs/openapi.js                   OpenAPI spec (single source of truth)
test/                               node:test unit tests (auth, developers, tasks, docs, lib)
sst.config.ts                       SST v3 infra (Tasks + Developers tables, JwtSecret, routes)
```

## Run locally (no AWS account needed)

```bash
npm install
npm test                         # unit tests (auth, developers, CRUD, assign, search, stats)
JWT_SECRET=dev-local npm run local   # starts http://localhost:3000 over the in-memory store
```

> The local server listens on port 3000 by default. If something else is already using it
> (for example the earlier `book-api`), pick another port: `PORT=3100 npm run local`, and use
> that port in the curl commands below. `JWT_SECRET` defaults to a dev value if unset.

Then open the interactive docs at **http://localhost:3000/docs** (Swagger UI), or fetch the raw
spec from `http://localhost:3000/docs.json`. The single OpenAPI source of truth lives in
`src/docs/openapi.js`, and its status/priority enums are imported from the service layer so the
docs cannot drift from the validation rules. Swagger UI loads its assets from a CDN, so viewing
the page needs internet access.

Example session (auth flow):

```bash
B=http://localhost:3000

# 1. register a developer
curl -s -X POST $B/developers -H 'content-type: application/json' \
  -d '{"name":"Ada","email":"ada@example.com","password":"password123","skills":["node"]}'

# 2. log in -> copy the token from data.token
TOKEN=$(curl -s -X POST $B/login -H 'content-type: application/json' \
  -d '{"email":"ada@example.com","password":"password123"}' | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.token')

# 3. create a task (protected: needs the token)
curl -s -X POST $B/tasks -H "authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"title":"Write report","priority":"high"}'

# 4. assign, filter, search, stats (all need the token)
curl -s -X PUT $B/tasks/<id>/assign -H "authorization: Bearer $TOKEN" \
  -H 'content-type: application/json' -d '{"developerId":"<developerId>"}'
curl -s "$B/tasks/developer/<developerId>" -H "authorization: Bearer $TOKEN"
curl -s "$B/tasks/status/todo"            -H "authorization: Bearer $TOKEN"
curl -s "$B/tasks/search?query=report"    -H "authorization: Bearer $TOKEN"
curl -s "$B/tasks/stats"                  -H "authorization: Bearer $TOKEN"

# without a token, protected routes return 401
curl -s -o /dev/null -w '%{http_code}\n' $B/tasks
```

## Deploy to AWS

The local store is per-process and resets on restart. To get persistent storage on real
DynamoDB, deploy with SST. You need your own AWS account and credentials.

1. Install the AWS CLI and configure credentials:
   ```bash
   aws configure          # or export AWS_PROFILE / AWS_ACCESS_KEY_ID etc.
   ```
2. Set the JWT signing secret once (used to sign/verify tokens):
   ```bash
   npx sst secret set JwtSecret "$(node -e 'console.log(require("crypto").randomBytes(48).toString("hex"))')"
   ```
3. Deploy a dev stage (SST downloads its engine on first run):
   ```bash
   npm run deploy         # = sst deploy --stage dev
   ```
   SST prints the API URL, e.g. `api: https://abc123.execute-api.eu-west-2.amazonaws.com`.
4. Exercise the live API exactly as above, using that URL instead of `localhost:3000`.
5. Tear everything down when finished to avoid charges:
   ```bash
   npm run remove         # = sst remove --stage dev
   ```

`sst dev` (live Lambda development) is also available via `npm run dev`, but it likewise
requires AWS credentials.

> The DynamoDB `list` uses `Scan`, which is fine for this assignment. For a large
> production table you would model access patterns with a sort key or a GSI and `Query`
> instead of scanning the whole table.
