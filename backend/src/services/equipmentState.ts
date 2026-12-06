import type { DatabaseSync } from "node:sqlite";
import { writeAuditLog } from "../security/audit.js";
import type { AuthUser } from "../security/auth.js";

export const OPEN_OUTBOUND_STATUSES = ["em_uso", "ativo", "fixo"] as const;

/** Situações em que um equipamento do catálogo não pode sair em uma nova saída do TI. */
export const BLOCKED_CONDITIONS: Record<string, string> = {
  descartado: "está descartado",
  manutencao: "está em manutenção",
  avaliacao: "está em avaliação",
  devolvido_dono: "já foi devolvido ao dono"
};

export function conditionForMovement(movement: {
  movement_type: string;
  status: string;
  is_permanent: number;
  ownership_type?: string;
}): string | null {
  if (movement.status === "agendado" || movement.status === "cancelado") {
    return null;
  }

  if (movement.movement_type === "saida") {
    if (movement.status === "em_uso") {
      return movement.is_permanent ? "em_uso" : "emprestado";
    }
    if (movement.status === "devolvido" || movement.status === "concluido") {
      return "disponivel";
    }
    return null;
  }

  if (movement.movement_type === "entrada") {
    if (movement.status === "recebido" || movement.status === "em_analise") {
      return "avaliacao";
    }
    if (movement.status === "em_manutencao" || movement.status === "aguardando") {
      return "manutencao";
    }
    if (movement.status === "pronto" || movement.status === "concluido") {
      return "disponivel";
    }
    if (movement.status === "devolvido") {
      return movement.ownership_type === "terceiro" ? "devolvido_dono" : "disponivel";
    }
  }

  return null;
}

export function findOpenMovement(
  db: DatabaseSync,
  equipmentId: number,
  ignoreMovementId?: number
): { id: number; document_code: string; movement_type: string } | undefined {
  return db
    .prepare(
      `SELECT id, document_code, movement_type FROM movements
       WHERE equipment_id = ?
         AND movement_type = 'saida'
         AND status IN ('em_uso', 'ativo', 'fixo')
         AND id != ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(equipmentId, ignoreMovementId ?? -1) as
    | { id: number; document_code: string; movement_type: string }
    | undefined;
}

/**
 * Sincroniza a situação do equipamento do catálogo com a movimentação vinculada, se houver.
 */
export function setEquipmentConditionFromMovement(
  db: DatabaseSync,
  equipmentId: number | null | undefined,
  nextCondition: string | null,
  reason: string,
  actor: AuthUser,
  ipAddress: string,
  extra?: { returnPerson?: string; completedAt?: string | null }
): void {
  if (equipmentId === null || equipmentId === undefined || !nextCondition) return;
  const before = db.prepare("SELECT * FROM catalog_equipments WHERE id = ?").get(equipmentId) as
    | {
        id: number;
        name: string;
        ownership_type: string;
        condition_status: string;
        active: number;
      }
    | undefined;
  if (!before) return;

  const now = new Date().toISOString();
  if (nextCondition === "devolvido_dono" && before.ownership_type === "terceiro") {
    db.prepare(
      `UPDATE catalog_equipments SET
         condition_status = 'devolvido_dono',
         active = 0,
         owner_returned_at = COALESCE(owner_returned_at, ?),
         owner_received_by = CASE WHEN owner_received_by = '' THEN ? ELSE owner_received_by END,
         owner_returned_by_name = CASE WHEN owner_returned_by_name = '' THEN ? ELSE owner_returned_by_name END,
         version = version + 1,
         updated_by_id = ?,
         updated_by_name = ?,
         updated_at = ?
       WHERE id = ?`
    ).run(
      extra?.completedAt || now,
      extra?.returnPerson || "",
      actor.full_name,
      actor.id,
      actor.full_name,
      now,
      equipmentId
    );
  } else {
    if (before.condition_status === nextCondition) return;
    db.prepare(
      `UPDATE catalog_equipments SET condition_status = ?, version = version + 1,
         updated_by_id = ?, updated_by_name = ?, updated_at = ?
       WHERE id = ?`
    ).run(nextCondition, actor.id, actor.full_name, now, equipmentId);
  }

  const after = db.prepare("SELECT * FROM catalog_equipments WHERE id = ?").get(equipmentId);
  writeAuditLog(db, {
    userId: actor.id,
    userName: actor.full_name,
    action: "STATUS_CHANGE",
    entity: "catalog_equipment",
    entityId: equipmentId,
    summary: `Situação de ${before.name}: ${before.condition_status} → ${nextCondition} (${reason})`,
    before,
    after,
    ipAddress
  });
}
