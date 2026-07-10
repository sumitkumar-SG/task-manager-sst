import { encodeCursor, decodeCursor } from "../lib/cursor.js";

/**
 * In-memory task repository (local dev + unit tests).
 *
 * Implements the exact same interface and pagination contract as the DynamoDB
 * repository, so the controller/service layers are completely unaware of which
 * one is wired in. Data lives only for the lifetime of the process.
 *
 * An optional `seed` array pre-populates the store (handy for tests).
 */
export function createMemoryTaskRepository(seed = []) {
  const store = new Map(seed.map((t) => [t.id, { ...t }]));

  // Deterministic ordering for pagination: oldest first, id as a tie-breaker.
  const ordered = () =>
    [...store.values()].sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
    );

  return {
    async list({ limit, cursor }) {
      const decoded = decodeCursor(cursor);
      const offset = decoded?.offset ?? 0;

      const all = ordered();
      const items = all.slice(offset, offset + limit).map((t) => ({ ...t }));

      const nextOffset = offset + limit;
      const nextCursor = nextOffset < all.length ? encodeCursor({ offset: nextOffset }) : null;

      return { items, nextCursor };
    },

    async listAll() {
      return ordered().map((t) => ({ ...t }));
    },

    async getById(id) {
      const task = store.get(id);
      return task ? { ...task } : null;
    },

    async create(task) {
      store.set(task.id, { ...task });
      return { ...task };
    },

    async update(task) {
      store.set(task.id, { ...task });
      return { ...task };
    },

    async remove(id) {
      const task = store.get(id);
      if (!task) return null;
      store.delete(id);
      return { ...task };
    },
  };
}
