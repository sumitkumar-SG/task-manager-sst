import { encodeCursor, decodeCursor } from "../lib/cursor.js";

/**
 * In-memory developer repository (local dev + tests). Mirrors the DynamoDB
 * repository's interface, including the cursor pagination contract.
 */
export function createMemoryDeveloperRepository(seed = []) {
  const store = new Map(seed.map((d) => [d.id, { ...d }]));

  const ordered = () =>
    [...store.values()].sort(
      (a, b) => a.joinedAt.localeCompare(b.joinedAt) || a.id.localeCompare(b.id),
    );

  return {
    async create(developer) {
      store.set(developer.id, { ...developer });
      return { ...developer };
    },

    async getById(id) {
      const dev = store.get(id);
      return dev ? { ...dev } : null;
    },

    async findByEmail(email) {
      const dev = [...store.values()].find((d) => d.email === email);
      return dev ? { ...dev } : null;
    },

    async list({ limit, cursor }) {
      const offset = decodeCursor(cursor)?.offset ?? 0;
      const all = ordered();
      const items = all.slice(offset, offset + limit).map((d) => ({ ...d }));
      const nextOffset = offset + limit;
      const nextCursor = nextOffset < all.length ? encodeCursor({ offset: nextOffset }) : null;
      return { items, nextCursor };
    },
  };
}
