import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import {
  addMovementEventSchema,
  completeMovementSchema,
  confirmMovementSchema,
  createMovementSchema,
  returnMovementSchema,
  updateMovementSchema
} from "../schemas/index.js";
import { BadRequestError } from "../services/errors.js";
import { requirePermission } from "../security/permissions.js";
import {
  addMovementEvent,
  completeMovement,
  confirmMovement,
  createMovement,
  deleteMovement,
  getMovementDetail,
  listMovements,
  returnMovement,
  updateMovement
} from "../services/movements/index.js";

function parseIdParam(raw: string): number {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) {
    throw new BadRequestError("ID inválido.");
  }
  return id;
}

export function registerMovementRoutes(
  app: FastifyInstance,
  db: DatabaseSync,
  requireAuth: (req: any, reply: any) => Promise<void>
): void {
  const requireReadMovements = requirePermission("movimentacoes", "painel", "calendario", "inventario", "backup");
  const requireWriteMovements = requirePermission("movimentacoes", "painel", "calendario");

  app.get("/api/movements", { preHandler: [requireAuth, requireReadMovements] }, async (request) => {
    const query = request.query as {
      status?: string;
      movement_type?: string;
      includeFinished?: string;
      scheduledOnly?: string;
      sector?: string;
      department?: string;
      sector_id?: string;
      origin?: string;
      destination?: string;
      from?: string;
      to?: string;
      search?: string;
      overdue?: string;
    };
    const sectorId = query.sector_id !== undefined ? Number(query.sector_id) : undefined;
    const items = listMovements(db, {
      status: query.status,
      movementType: query.movement_type,
      includeFinished: query.includeFinished === "true",
      scheduledOnly: query.scheduledOnly === "true",
      sector: query.department || query.sector,
      sectorId: sectorId !== undefined && Number.isInteger(sectorId) && sectorId > 0 ? sectorId : undefined,
      origin: query.origin,
      destination: query.destination,
      from: query.from,
      to: query.to,
      search: query.search,
      overdue: query.overdue === "true"
    });
    return { items };
  });

  app.get("/api/movements/:id", { preHandler: [requireAuth, requireReadMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    return getMovementDetail(db, id);
  });

  app.post("/api/movements", { preHandler: [requireAuth, requireWriteMovements] }, async (request, reply) => {
    const input = createMovementSchema.parse(request.body);
    const item = createMovement(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/movements/:id", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    const input = updateMovementSchema.parse(request.body);
    const item = updateMovement(db, { id }, input, request.currentUser!, request.ip);
    return { item };
  });

  app.post("/api/movements/:id/events", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    const input = addMovementEventSchema.parse(request.body ?? {});
    return addMovementEvent(db, { id }, input, request.currentUser!, request.ip);
  });

  app.post("/api/movements/:id/confirm", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    const input = confirmMovementSchema.parse(request.body ?? {});
    const item = confirmMovement(db, { id }, input, request.currentUser!, request.ip);
    return { item };
  });

  app.post("/api/movements/:id/complete", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    const input = completeMovementSchema.parse(request.body ?? {});
    return completeMovement(db, { id }, input, request.currentUser!, request.ip);
  });

  app.post("/api/movements/:id/return", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    const input = returnMovementSchema.parse(request.body ?? {});
    const item = returnMovement(db, { id }, input, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/movements/:id", { preHandler: [requireAuth, requireWriteMovements] }, async (request) => {
    const id = parseIdParam((request.params as { id: string }).id);
    deleteMovement(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });
}
