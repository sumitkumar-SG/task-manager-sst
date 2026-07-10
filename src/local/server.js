import express from "express";

import { createTaskController } from "../controllers/task.controller.js";
import { createTaskService } from "../services/task.service.js";
import { createMemoryTaskRepository } from "../repositories/task.repository.memory.js";
import { createDocsController } from "../controllers/docs.controller.js";

/**
 * Local development harness.
 *
 * Runs the EXACT same controller -> service chain as the deployed Lambdas, but
 * over the in-memory repository, so you can exercise every endpoint with curl /
 * Postman without any AWS account. This mirrors the earlier book-api project.
 *
 *   npm run local   # then curl http://localhost:3000/tasks
 */
const controller = createTaskController(createTaskService(createMemoryTaskRepository()));
const docs = createDocsController();

const app = express();
app.use(express.json());

// Adapt an Express request to the controller's normalised request, and the
// controller's response object back to an Express response. Honours the
// optional `contentType`/`raw` fields (used by the HTML docs page).
const handle = (method) => async (req, res) => {
  const { statusCode, body, contentType, raw } = await method({
    params: req.params,
    query: req.query,
    body: req.body,
  });
  res.status(statusCode).type(contentType ?? "application/json");
  return raw ? res.send(body) : res.json(body);
};

app.get("/tasks", handle((r) => controller.list(r)));
app.get("/tasks/:id", handle((r) => controller.get(r)));
app.post("/tasks", handle((r) => controller.create(r)));
app.put("/tasks/:id", handle((r) => controller.update(r)));
app.delete("/tasks/:id", handle((r) => controller.remove(r)));

// API documentation.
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
