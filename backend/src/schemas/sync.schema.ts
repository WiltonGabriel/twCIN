import { z } from "zod";
import {
  createCategorySchema,
  createEquipmentSchema,
  createSectorSchema,
  returnToOwnerSchema,
  updateEquipmentSchema
} from "./catalogs.schema.js";
import {
  addMovementEventSchema,
  completeMovementSchema,
  confirmMovementSchema,
  createMovementSchema,
  returnMovementSchema,
  updateMovementSchema
} from "./movements.schema.js";

export const syncOperationSchema = z.discriminatedUnion("type", [
  z.object({
    op_id: z.string().min(1),
    type: z.literal("equipment.create"),
    payload: createEquipmentSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("equipment.update"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: updateEquipmentSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("equipment.return_to_owner"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: returnToOwnerSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.create"),
    payload: createMovementSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.update"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: updateMovementSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.return"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: returnMovementSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.confirm"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: confirmMovementSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.complete"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: completeMovementSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("movement.add_event"),
    entity_id: z.number().int().positive().optional(),
    client_uuid: z.string().uuid().optional(),
    payload: addMovementEventSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("sector.create"),
    payload: createSectorSchema
  }),
  z.object({
    op_id: z.string().min(1),
    type: z.literal("category.create"),
    payload: createCategorySchema
  })
]);

// O lote é validado só no formato geral; cada operação é validada individualmente em
// processSyncBatch para evitar que um erro isolado bloqueie toda a fila offline.
export const syncBatchSchema = z.object({
  operations: z.array(z.unknown()).max(100)
});
