import { CadastrosPanel } from "../components/settings/CadastrosPanel";
import type { CatalogCategory, CatalogLocation, CatalogSector, SuggestionsPayload } from "../types";

interface CadastrosPageProps {
  sectors: CatalogSector[];
  categories: CatalogCategory[];
  locations: CatalogLocation[];
  suggestions: SuggestionsPayload;
  online: boolean;
  onCreateSector: (payload: { name: string; is_default?: boolean }) => Promise<CatalogSector>;
  onCreateCategory: (payload: { name: string; is_default?: boolean }) => Promise<CatalogCategory>;
  onRefresh: () => Promise<void>;
}

export function CadastrosPage({
  sectors,
  categories,
  locations,
  suggestions,
  online,
  onCreateSector,
  onCreateCategory,
  onRefresh
}: CadastrosPageProps) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Cadastros</h1>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Setores, categorias de equipamentos e locais de instalação usados em todo o sistema
        </p>
      </div>

      <section className="tw-card p-5 sm:p-6">
        <CadastrosPanel
          sectors={sectors}
          categories={categories}
          locations={locations}
          suggestions={suggestions}
          online={online}
          onCreateSector={onCreateSector}
          onCreateCategory={onCreateCategory}
          onRefresh={onRefresh}
        />
      </section>
    </div>
  );
}
