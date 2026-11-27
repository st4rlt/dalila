import Image from "next/image";
import BackendStatus from "@/components/BackendStatus";
import { ChatIcon, MapIcon } from "@/components/ui/Icons";
import { cn } from "@/lib/cn";

import type { Panel } from "@/lib/store";
export type { Panel };

export default function AppHeader({ panel, onPanelChange }: { panel: Panel; onPanelChange: (p: Panel) => void }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:px-5">
      {/* Brand: AFI logo (unaltered, per charte) + Dalila identity */}
      <Image src="/afi-logo.png" alt="AFI — Agence Foncière Industrielle" width={47} height={44} preload className="h-11" style={{ width: "auto" }} />
      <span className="hidden h-8 w-px bg-line sm:block" aria-hidden />
      <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
        <span className="relative hidden h-9 w-9 shrink-0 overflow-hidden rounded-full border border-line bg-brand-50 sm:block">
          <Image src="/dalila.png" alt="" fill loading="eager" sizes="36px" className="object-cover object-top" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="text-base font-bold text-brand-700">Dalila</p>
          <p className="hidden truncate text-xs text-ink-muted sm:block">Assistante foncière de l&apos;AFI</p>
        </div>
      </div>

      <div className="flex-1" />

      {/* Panel switch: only on small screens, where map and chat share the space */}
      <nav aria-label="Affichage" className="flex rounded-md border border-line bg-canvas p-0.5 lg:hidden">
        <PanelTab active={panel === "map"} onClick={() => onPanelChange("map")} icon={<MapIcon width={16} height={16} />}>
          Carte
        </PanelTab>
        <PanelTab active={panel === "chat"} onClick={() => onPanelChange("chat")} icon={<ChatIcon width={16} height={16} />}>
          Dalila
        </PanelTab>
      </nav>

      <BackendStatus />
    </header>
  );
}

function PanelTab({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded px-2.5 text-sm font-medium transition-colors",
        active ? "bg-surface text-brand-700 shadow-[var(--shadow-panel)]" : "text-ink-muted hover:text-ink",
      )}
    >
      {icon}
      <span className="hidden min-[360px]:inline">{children}</span>
    </button>
  );
}
