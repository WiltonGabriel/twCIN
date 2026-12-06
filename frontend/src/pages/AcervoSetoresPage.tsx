import { Building2, Monitor } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { EquipmentCatalogTab } from "../components/acervo/EquipmentCatalogTab";
import { EquipmentDetailModal } from "../components/acervo/EquipmentDetailModal";
import { EquipmentFormModal } from "../components/acervo/EquipmentFormModal";
import { SectorDossierTab } from "../components/acervo/SectorDossierTab";
import { emptyEqForm, formFromEq, type EquipmentFormState } from "../components/acervo/types";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { apiRequest } from "../services/api";
import type {
  CatalogCategory,
  CatalogEquipment,
  CatalogSector,
  EquipmentCondition,
  EquipmentOwnership,
  MovementItem,
  SuggestionsPayload
} from "../types";
import { toIso } from "../utils/dateInput";
import { collectSectorFilterOptions } from "../utils/sectorFilters";

interface AcervoSetoresPageProps {
  sectors: CatalogSector[];
  categories?: CatalogCategory[];
  equipments: CatalogEquipment[];
  movements: MovementItem[];
  suggestions: SuggestionsPayload;
  online?: boolean;
  onSelectMovement: (m: MovementItem) => void;
  onMoveEquipment: (eq: CatalogEquipment) => void;
  onCreateEquipment: (payload: {
    name: string;
    patrimony?: string;
    category?: string;
    ownership_type: EquipmentOwnership;
    condition_status: EquipmentCondition;
    origin_sector_id?: number | null;
    origin?: string;
    received_from?: string;
    received_at?: string;
    reason?: string;
    notes?: string;
  }) => Promise<void>;
  onUpdateEquipment: (
    item: CatalogEquipment,
    patch: Partial<{
      name: string;
      patrimony: string;
      category: string;
      ownership_type: EquipmentOwnership;
      condition_status: EquipmentCondition;
      origin_sector_id: number | null;
      origin: string;
      received_from: string;
      received_at: string;
      reason: string;
      notes: string;
      active: boolean;
    }>
  ) => Promise<void>;
  onDeleteEquipment?: (eq: CatalogEquipment) => Promise<void>;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
  onCreateCategory?: (payload: { name: string; is_default?: boolean }) => Promise<CatalogCategory>;
  onOpenEquipmentAudit: (eq: CatalogEquipment) => void;
  onPrintMovement: (m: MovementItem) => void;
  onPrintEquipmentsReport: (items: CatalogEquipment[], title?: string) => void;
  onPrintDossier: (payload: {
    sectorName: string;
    periodLabel: string;
    movements: MovementItem[];
  }) => void;
}

export function AcervoSetoresPage({
  sectors,
  categories = [],
  equipments,
  movements,
  suggestions,
  online = true,
  onSelectMovement,
  onMoveEquipment,
  onCreateEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
  onCreateSector,
  onCreateCategory,
  onOpenEquipmentAudit,
  onPrintMovement,
  onPrintEquipmentsReport,
  onPrintDossier
}: AcervoSetoresPageProps) {
  const [subTab, setSubTab] = useState<"setores" | "catalogo">("setores");
  const [creatingEq, setCreatingEq] = useState<EquipmentFormState | null>(null);
  const [editingEq, setEditingEq] = useState<{ item: CatalogEquipment; fields: EquipmentFormState; active: boolean } | null>(null);
  const [confirmDeleteEq, setConfirmDeleteEq] = useState<CatalogEquipment | null>(null);
  const [detailEq, setDetailEq] = useState<CatalogEquipment | null>(null);
  const [detailMovements, setDetailMovements] = useState<MovementItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const sectorOptions = useMemo(
    () => collectSectorFilterOptions(sectors, equipments, movements),
    [sectors, equipments, movements]
  );

  const openOutboundByEquip = useMemo(() => {
    const map = new Map<number, MovementItem>();
    for (const m of movements) {
      if (m.equipment_id && m.movement_type === "saida" && m.status === "em_uso") map.set(m.equipment_id, m);
    }
    return map;
  }, [movements]);

  const openDetails = async (eq: CatalogEquipment) => {
    setDetailEq(eq);
    setDetailMovements(movements.filter((m) => m.equipment_id === eq.id));
    if (eq.id > 0 && navigator.onLine) {
      try {
        const res = await apiRequest<{ item: CatalogEquipment; movements: MovementItem[] }>(`/api/catalogs/equipments/${eq.id}`);
        setDetailEq(res.item);
        setDetailMovements(res.movements);
      } catch {
        // Fallback local
      }
    }
  };

  const submitCreateEq = async (e: FormEvent) => {
    e.preventDefault();
    if (!creatingEq) return;
    setSaving(true);
    setError(null);
    try {
      const receivedAt = creatingEq.autoNow ? undefined : toIso(creatingEq.receivedDate, creatingEq.receivedTime) || undefined;
      await onCreateEquipment({
        name: creatingEq.name,
        patrimony: creatingEq.patrimony,
        category: creatingEq.category,
        ownership_type: creatingEq.ownership_type,
        condition_status: creatingEq.condition_status,
        origin_sector_id: creatingEq.origin_sector_id,
        origin: creatingEq.origin,
        received_from: creatingEq.received_from,
        received_at: receivedAt,
        reason: creatingEq.reason,
        notes: creatingEq.notes
      });
      setCreatingEq(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao cadastrar equipamento.");
    } finally {
      setSaving(false);
    }
  };

  const submitEditEq = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEq) return;
    setSaving(true);
    setError(null);
    try {
      const { item, fields, active } = editingEq;
      await onUpdateEquipment(item, {
        name: fields.name,
        patrimony: fields.patrimony,
        category: fields.category,
        ownership_type: fields.ownership_type,
        condition_status: fields.condition_status,
        origin_sector_id: fields.origin_sector_id,
        origin: fields.origin,
        received_from: fields.received_from,
        reason: fields.reason,
        notes: fields.notes,
        active
      });
      setEditingEq(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar equipamento.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Inventário</h1>
          <p className="text-xs" style={{ color: "var(--text-muted)" }}>
            Dossiê operacional por departamento e catálogo opcional de equipamentos recorrentes
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Visões de inventário e setores"
          className="flex gap-1 p-1 rounded-lg border"
          style={{ borderColor: "var(--border)", backgroundColor: "var(--surface)" }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "setores"}
            onClick={() => setSubTab("setores")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
            style={subTab === "setores" ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" } : { color: "var(--text-muted)" }}
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" /> Por Setor (Dossiê)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === "catalogo"}
            onClick={() => setSubTab("catalogo")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
            style={subTab === "catalogo" ? { backgroundColor: "var(--brand)", color: "var(--brand-fg)" } : { color: "var(--text-muted)" }}
          >
            <Monitor className="w-3.5 h-3.5" aria-hidden="true" /> Catálogo opcional ({equipments.filter((e) => e.active === 1).length})
          </button>
        </div>
      </div>

      {subTab === "setores" ? (
        <SectorDossierTab
          sectorOptions={sectorOptions}
          sectors={sectors}
          movements={movements}
          equipments={equipments}
          onSelectMovement={onSelectMovement}
          onPrintMovement={onPrintMovement}
          onPrintDossier={onPrintDossier}
        />
      ) : (
        <EquipmentCatalogTab
          equipments={equipments}
          openOutboundByEquip={openOutboundByEquip}
          sectorOptions={sectorOptions}
          online={online}
          onPrintEquipmentsReport={onPrintEquipmentsReport}
          onOpenNew={() => {
            setError(null);
            setCreatingEq(emptyEqForm());
          }}
          onMoveEquipment={onMoveEquipment}
          onOpenDetails={(eq) => void openDetails(eq)}
          onOpenEdit={(eq) => {
            setError(null);
            setEditingEq({ item: eq, active: eq.active === 1, fields: formFromEq(eq) });
          }}
          onDeleteEquipment={(eq) => {
            setDeleteError(null);
            setConfirmDeleteEq(eq);
          }}
          onOpenEquipmentAudit={onOpenEquipmentAudit}
        />
      )}

      <EquipmentFormModal
        mode="create"
        open={Boolean(creatingEq)}
        title="Novo equipamento no catálogo"
        fields={creatingEq}
        sectors={sectors}
        categories={categories}
        suggestions={suggestions}
        saving={saving}
        error={error}
        onChangeFields={setCreatingEq}
        onCreateSector={onCreateSector}
        onCreateCategory={onCreateCategory}
        onSubmit={submitCreateEq}
        onClose={() => setCreatingEq(null)}
      />

      <EquipmentFormModal
        mode="edit"
        open={Boolean(editingEq)}
        title={editingEq ? `Editar ${editingEq.item.name}` : ""}
        fields={editingEq?.fields ?? null}
        active={editingEq?.active ?? true}
        disableStatusOrActive={editingEq ? openOutboundByEquip.has(editingEq.item.id) : false}
        sectors={sectors}
        categories={categories}
        suggestions={suggestions}
        saving={saving}
        error={error}
        onChangeFields={(fields) => setEditingEq((prev) => (prev ? { ...prev, fields } : null))}
        onChangeActive={(active) => setEditingEq((prev) => (prev ? { ...prev, active } : null))}
        onCreateSector={onCreateSector}
        onCreateCategory={onCreateCategory}
        onSubmit={submitEditEq}
        onClose={() => setEditingEq(null)}
      />

      <EquipmentDetailModal
        equipment={detailEq}
        movements={detailMovements}
        online={online}
        isOut={detailEq ? openOutboundByEquip.has(detailEq.id) : false}
        onEdit={(eq) => {
          setError(null);
          setEditingEq({ item: eq, active: eq.active === 1, fields: formFromEq(eq) });
        }}
        onDelete={(eq) => {
          setDeleteError(null);
          setConfirmDeleteEq(eq);
        }}
        onSelectMovement={onSelectMovement}
        onClose={() => setDetailEq(null)}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteEq)}
        title={confirmDeleteEq ? `Excluir equipamento "${confirmDeleteEq.name}"?` : ""}
        description="O equipamento será removido do catálogo. As movimentações já registradas no histórico serão mantidas sem perder o nome do item."
        confirmLabel="Excluir definitivamente"
        busy={saving}
        error={deleteError}
        onConfirm={async () => {
          if (!confirmDeleteEq || !onDeleteEquipment) return;
          setSaving(true);
          setDeleteError(null);
          try {
            await onDeleteEquipment(confirmDeleteEq);
            setConfirmDeleteEq(null);
          } catch (err) {
            setDeleteError(err instanceof Error ? err.message : "Erro ao excluir equipamento.");
          } finally {
            setSaving(false);
          }
        }}
        onCancel={() => {
          if (!saving) setConfirmDeleteEq(null);
        }}
      />
    </div>
  );
}
