import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { createUserSchema, updateUserSchema } from "../schemas/index.js";
import { requirePermission } from "../security/permissions.js";
import { BadRequestError } from "../services/errors.js";
import { createUser, deleteUser, listUsers, revokeUserSessions, updateUser } from "../services/users.service.js";

export function registerUserRoutes(
  app: FastifyInstance,
  db: DatabaseSync,
  requireAuth: (req: any, reply: any) => Promise<void>
): void {
  const requireEquipe = requirePermission("equipe");

  app.get("/api/users", { preHandler: [requireAuth, requireEquipe] }, async () => {
    return { items: listUsers(db) };
  });

  app.post("/api/users", { preHandler: [requireAuth, requireEquipe] }, async (request, reply) => {
    const input = createUserSchema.parse(request.body);
    const item = createUser(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/users/:id", { preHandler: [requireAuth, requireEquipe] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = updateUserSchema.parse(request.body);
    const item = updateUser(db, id, input, request.currentUser!, request.ip);
    return { item };
  });

  app.post("/api/users/:id/revoke-sessions", { preHandler: [requireAuth, requireEquipe] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const item = revokeUserSessions(db, id, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/users/:id", { preHandler: [requireAuth, requireEquipe] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    deleteUser(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });
}
