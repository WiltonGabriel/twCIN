import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import {
  createCategorySchema,
  createEquipmentSchema,
  createLocationSchema,
  createSectorSchema,
  returnToOwnerSchema,
  updateCategorySchema,
  updateEquipmentSchema,
  updateLocationSchema,
  updateSectorSchema
} from "../schemas/index.js";
import {
  createCatalogCategory,
  createCatalogEquipment,
  createCatalogLocation,
  createCatalogSector,
  deleteCatalogCategory,
  deleteCatalogEquipment,
  deleteCatalogLocation,
  deleteCatalogSector,
  findEquipmentByIdOrUuid,
  getSuggestions,
  listCatalogCategories,
  listCatalogEquipments,
  listCatalogLocations,
  listCatalogSectors,
  returnEquipmentToOwner,
  updateCatalogCategory,
  updateCatalogEquipment,
  updateCatalogLocation,
  updateCatalogSector
} from "../services/catalogs/index.js";
import { BadRequestError, NotFoundError } from "../services/errors.js";
import { requirePermission } from "../security/permissions.js";

export function registerCatalogRoutes(
  app: FastifyInstance,
  db: DatabaseSync,
  requireAuth: (req: any, reply: any) => Promise<void>
): void {
  const requireReadOperacional = requirePermission("cadastros", "inventario", "movimentacoes", "painel", "calendario");
  const requireWriteInventario = requirePermission("inventario");
  const requireWriteCatalogo = requirePermission("cadastros", "inventario");

  app.get("/api/catalogs/suggestions", { preHandler: [requireAuth, requireReadOperacional] }, async () => {
    return getSuggestions(db);
  });

  app.get("/api/catalogs/equipments", { preHandler: [requireAuth, requireReadOperacional] }, async (request) => {
    const includeInactive = (request.query as { includeInactive?: string }).includeInactive === "true";
    return { items: listCatalogEquipments(db, includeInactive) };
  });

  app.get("/api/catalogs/equipments/:id", { preHandler: [requireAuth, requireReadOperacional] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const item = findEquipmentByIdOrUuid(db, id);
    if (!item) {
      throw new NotFoundError("Equipamento não encontrado.");
    }
    const movements = db
      .prepare("SELECT * FROM movements WHERE equipment_id = ? ORDER BY out_at DESC, id DESC")
      .all(id);
    return { item, movements };
  });

  app.post("/api/catalogs/equipments", { preHandler: [requireAuth, requireWriteInventario] }, async (request, reply) => {
    const input = createEquipmentSchema.parse(request.body);
    const item = createCatalogEquipment(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/catalogs/equipments/:id", { preHandler: [requireAuth, requireWriteInventario] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = updateEquipmentSchema.parse(request.body);
    const item = updateCatalogEquipment(db, { id }, input, request.currentUser!, request.ip);
    return { item };
  });

  app.post("/api/catalogs/equipments/:id/return-to-owner", { preHandler: [requireAuth, requireWriteInventario] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = returnToOwnerSchema.parse(request.body);
    const item = returnEquipmentToOwner(db, { id }, input, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/catalogs/equipments/:id", { preHandler: [requireAuth, requireWriteInventario] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    deleteCatalogEquipment(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });

  app.get("/api/catalogs/sectors", { preHandler: [requireAuth, requireReadOperacional] }, async (request) => {
    const includeInactive = (request.query as { includeInactive?: string }).includeInactive === "true";
    return { items: listCatalogSectors(db, includeInactive) };
  });

  app.post("/api/catalogs/sectors", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request, reply) => {
    const input = createSectorSchema.parse(request.body);
    const item = createCatalogSector(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/catalogs/sectors/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = updateSectorSchema.parse(request.body);
    const item = updateCatalogSector(db, id, input, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/catalogs/sectors/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    deleteCatalogSector(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });

  app.get("/api/catalogs/locations", { preHandler: [requireAuth, requireReadOperacional] }, async (request) => {
    const includeInactive = (request.query as { includeInactive?: string }).includeInactive === "true";
    return { items: listCatalogLocations(db, includeInactive) };
  });

  app.post("/api/catalogs/locations", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request, reply) => {
    const input = createLocationSchema.parse(request.body);
    const item = createCatalogLocation(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/catalogs/locations/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = updateLocationSchema.parse(request.body);
    const item = updateCatalogLocation(db, id, input, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/catalogs/locations/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    deleteCatalogLocation(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });

  app.get("/api/catalogs/categories", { preHandler: [requireAuth, requireReadOperacional] }, async (request) => {
    const includeInactive = (request.query as { includeInactive?: string }).includeInactive === "true";
    return { items: listCatalogCategories(db, includeInactive) };
  });

  app.post("/api/catalogs/categories", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request, reply) => {
    const input = createCategorySchema.parse(request.body);
    const item = createCatalogCategory(db, input, request.currentUser!, request.ip);
    return reply.code(201).send({ item });
  });

  app.patch("/api/catalogs/categories/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    const input = updateCategorySchema.parse(request.body);
    const item = updateCatalogCategory(db, id, input, request.currentUser!, request.ip);
    return { item };
  });

  app.delete("/api/catalogs/categories/:id", { preHandler: [requireAuth, requireWriteCatalogo] }, async (request) => {
    const id = Number((request.params as { id: string }).id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new BadRequestError("ID inválido.");
    }
    deleteCatalogCategory(db, id, request.currentUser!, request.ip);
    return { deleted: true, id };
  });
}
