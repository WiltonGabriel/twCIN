import { AuditPanel } from "../components/settings/AuditPanel";
import type { AuditLogItem, TiUser } from "../types";

interface AuditoriaPageProps {
  users: TiUser[];
  online: boolean;
  onPrintReport: (items: AuditLogItem[], filterSummary: string) => void;
}

export function AuditoriaPage({ users, online, onPrintReport }: AuditoriaPageProps) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Auditoria</h1>
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Trilha imutável de acessos, cadastros, movimentações, configurações e backups
        </p>
      </div>

      <section className="tw-card p-5 sm:p-6">
        <AuditPanel users={users} online={online} onPrintReport={onPrintReport} />
      </section>
    </div>
  );
}
