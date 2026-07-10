import express from "express";

import { createTaskController } from "../controllers/task.controller.js";
import { createTaskService } from "../services/task.service.js";
import { createMemoryTaskRepository } from "../repositories/task.repository.memory.js";
import { createDeveloperController } from "../controllers/developer.controller.js";
import { createDeveloperService } from "../services/developer.service.js";
import { createMemoryDeveloperRepository } from "../repositories/developer.repository.memory.js";
import { createDocsController } from "../controllers/docs.controller.js";
import { verifyToken, bearerFromHeaders } from "../lib/auth.js";
import { fromError } from "../lib/response.js";

/**
 * Local development harness.
 *
 * Runs the EXACT same controller -> service chain as the deployed Lambdas, but
 * over in-memory repositories, so you can exercise every endpoint (including
 * auth) with curl / Postman without any AWS account.
 *
 *   JWT_SECRET=dev npm run local
 */
const developerService = createDeveloperService(createMemoryDeveloperRepository());
const taskController = createTaskController(
  createTaskService(createMemoryTaskRepository(), developerService),
);
const developerController = createDeveloperController(developerService);
const docs = createDocsController();

const app = express();
app.use(express.json());

// Adapt an Express request to the controller's normalised request, and the
// controller's response object back to an Express response. Honours the optional
// `contentType`/`raw` fields (used by the HTML docs page).
const handle = (method) => async (req, res) => {
  const { statusCode, body, contentType, raw } = await method({
    params: req.params,
    query: req.query,
    body: req.body,
  });
  res.status(statusCode).type(contentType ?? "application/json");
  return raw ? res.send(body) : res.json(body);
};

// Auth middleware: verifies the Bearer JWT and gates protected routes. Mirrors
// the `auth: true` option used by the Lambda adapter.
const authenticate = (req, res, next) => {
  try {
    req.auth = verifyToken(bearerFromHeaders(req.headers));
    next();
  } catch (err) {
    const { statusCode, body } = fromError(err);
    res.status(statusCode).json(body);
  }
};

// --- Auth (public) ---
app.post("/login", handle((r) => developerController.login(r)));
app.post("/developers", handle((r) => developerController.register(r)));

// --- Developers (protected) ---
app.get("/developers", authenticate, handle((r) => developerController.list(r)));
app.get("/developers/:id", authenticate, handle((r) => developerController.get(r)));

// --- Tasks (protected) ---
// Literal/deeper routes are registered BEFORE "/tasks/:id" so Express does not
// shadow them with the id parameter.
app.get("/tasks", authenticate, handle((r) => taskController.list(r)));
app.post("/tasks", authenticate, handle((r) => taskController.create(r)));
app.get("/tasks/stats", authenticate, handle((r) => taskController.stats(r)));
app.get("/tasks/search", authenticate, handle((r) => taskController.search(r)));
app.get("/tasks/status/:status", authenticate, handle((r) => taskController.listByStatus(r)));
app.get("/tasks/developer/:developerId", authenticate, handle((r) => taskController.listByDeveloper(r)));
app.put("/tasks/:id/assign", authenticate, handle((r) => taskController.assign(r)));
app.get("/tasks/:id", authenticate, handle((r) => taskController.get(r)));
app.put("/tasks/:id", authenticate, handle((r) => taskController.update(r)));
app.delete("/tasks/:id", authenticate, handle((r) => taskController.remove(r)));

// --- API documentation (public) ---
app.get("/docs", handle(() => docs.ui()));
app.get("/docs.json", handle(() => docs.spec()));

// Reject malformed JSON bodies with a clean 400 (express.json throws otherwise).
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: { message: "Request body must be valid JSON" } });
  }
  console.error("Unexpected error:", err);
  res.status(500).json({ error: { message: "Internal server error" } });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Task Manager API (local, in-memory) running at http://localhost:${PORT}`);
});
