import { randomUUID } from "node:crypto";

import { badRequest, notFound, conflict, unauthorized } from "../lib/http-error.js";
import { hashPassword, comparePassword, signToken } from "../lib/auth.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_NAME_LENGTH = 120;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Never expose the password hash to callers. */
const toPublic = ({ passwordHash, ...rest }) => rest;

function validateRegistration(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw badRequest("Request body must be a JSON object");
  }
  const { name, email, password, skills } = input;

  if (typeof name !== "string" || name.trim() === "") {
    throw badRequest("name is required");
  }
  if (name.length > MAX_NAME_LENGTH) {
    throw badRequest(`name must be at most ${MAX_NAME_LENGTH} characters`);
  }
  if (typeof email !== "string" || !EMAIL_RE.test(email)) {
    throw badRequest("a valid email is required");
  }
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (skills !== undefined) {
    if (!Array.isArray(skills) || skills.some((s) => typeof s !== "string")) {
      throw badRequest("skills must be an array of strings");
    }
  }

  return {
    name: name.trim(),
    email: email.trim().toLowerCase(),
    password,
    skills: skills ?? [],
  };
}

function parseLimit(rawLimit) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === "") return DEFAULT_LIMIT;
  const n = Number(rawLimit);
  if (!Number.isInteger(n) || n < 1) throw badRequest("limit must be a positive integer");
  return Math.min(n, MAX_LIMIT);
}

/**
 * Developer service: registration, login and lookups over a repository (Dynamo
 * deployed, in-memory for local + tests).
 */
export function createDeveloperService(repository) {
  return {
    async register(input) {
      const { name, email, password, skills } = validateRegistration(input);

      if (await repository.findByEmail(email)) {
        throw conflict("A developer with that email already exists");
      }

      const developer = {
        id: randomUUID(),
        name,
        email,
        skills,
        passwordHash: await hashPassword(password),
        joinedAt: new Date().toISOString(),
      };
      await repository.create(developer);
      return toPublic(developer);
    },

    async login(input) {
      const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : null;
      const password = typeof input?.password === "string" ? input.password : null;
      // Generic error for every credential failure (no user enumeration).
      if (!email || !password) throw unauthorized("Invalid email or password");

      const developer = await repository.findByEmail(email);
      if (!developer) throw unauthorized("Invalid email or password");

      const ok = await comparePassword(password, developer.passwordHash);
      if (!ok) throw unauthorized("Invalid email or password");

      return { token: signToken(developer), developer: toPublic(developer) };
    },

    async getById(id) {
      const developer = await repository.getById(id);
      if (!developer) throw notFound(`Developer '${id}' not found`);
      return toPublic(developer);
    },

    async list({ limit, cursor } = {}) {
      const parsedLimit = parseLimit(limit);
      const { items, nextCursor } = await repository.list({
        limit: parsedLimit,
        cursor: cursor ?? null,
      });
      return {
        items: items.map(toPublic),
        pagination: { limit: parsedLimit, count: items.length, nextCursor },
      };
    },
  };
}
