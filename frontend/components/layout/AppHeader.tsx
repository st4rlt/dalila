"use client";

import Image from "next/image";
import BackendStatus from "@/components/BackendStatus";
import UserMenu from "@/components/auth/UserMenu";
import LanguageSwitch from "./LanguageSwitch";
import { useT } from "@/lib/i18n";
import { useGuide } from "@/components/guide/OnboardingGuide";
import { Icon } from "@/components/ui/Icons";
import { useMapStore } from "@/lib/store";
import { useSelectionLabel } from "@/lib/useZones";
import { cn } from "@/lib/cn";

/**
 * Docked header: who (AFI + Dalila), where the user is (breadcrumb of the discovery journey),
 * what data they see (demo / live) and the one primary action (ask Dalila).
 */
export default function AppHeader() {
  const { zone, lot } = useSelectionLabel();
  const clear = useMapStore((s) => s.clear);
  const selectLot = useMapStore((s) => s.selectLot);
  const open = useMapStore((s) => s.panel === "chat");
  const setPanel = useMapStore((s) => s.setPanel);
  const startGuide = useGuide((s) => s.start);
  const { t } = useT();

  return (
    <header className="relative z-[1100] flex h-14 shrink-0 items-center gap-3 border-b border-line bg-surface px-3 sm:gap-4 sm:px-5">
      {/* AFI logo (artwork unaltered) + product name */}
      <Image
        src="/afi-logo-transparent.png"
        alt={t("app.logoAlt")}
        width={46}
        height={44}
        preload
        className="h-10"
        style={{ width: "auto" }}
      />
      <span className="hidden h-7 w-px bg-line sm:block" aria-hidden />
      <div className="hidden min-w-0 leading-tight sm:block">
        <p className="text-[15px] font-semibold text-ink">Dalila</p>
        <p className="truncate text-[12px] text-ink-muted">{t("app.subtitle")}</p>
      </div>

      {/* Where am I: Zones › Zone › Lot */}
      <nav aria-label={t("nav.breadcrumb")} className="ms-2 hidden min-w-0 flex-1 items-center gap-1.5 text-[13px] md:flex">
        <Crumb onClick={zone ? clear : undefined} current={!zone}>
          {t("nav.allZones")}
        </Crumb>
        {zone && (
          <>
            <Sep />
            <Crumb onClick={lot ? () => selectLot(null) : undefined} current={!lot}>
              {zone}
            </Crumb>
          </>
        )}
        {zone && lot && (
          <>
            <Sep />
            <Crumb current>{t("nav.lot", { n: lot })}</Crumb>
          </>
        )}
      </nav>
      <div className="flex-1 md:hidden" />

      <BackendStatus />
      <LanguageSwitch />
      <button
        type="button"
        onClick={startGuide}
        title={t("header.guide")}
        aria-label={t("header.guide")}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-md border border-line bg-surface text-ink-muted hover:bg-canvas hover:text-ink"
      >
        <Icon name="compass" size={18} />
      </button>
      <UserMenu />

      <button
        type="button"
        onClick={() => setPanel(open ? "map" : "chat")}
        aria-expanded={open}
        className={cn(
          "hidden h-9 items-center gap-2 rounded-md px-3.5 text-[13px] font-semibold lg:inline-flex",
          open ? "border border-line bg-surface text-ink hover:bg-canvas" : "bg-brand-700 text-white hover:bg-brand-800",
        )}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
        </svg>
        {open ? t("header.closeDalila") : t("header.ask")}
      </button>

      {/* AFI colors: the brand signature, once */}
      <span className="dz-afi-strip absolute inset-x-0 -bottom-px" aria-hidden />
    </header>
  );
}

function Crumb({ children, onClick, current }: { children: React.ReactNode; onClick?: () => void; current?: boolean }) {
  if (onClick)
    return (
      <button type="button" onClick={onClick} className="truncate rounded px-1 text-ink-muted hover:text-ink hover:underline">
        {children}
      </button>
    );
  return (
    <span aria-current={current ? "page" : undefined} className={cn("truncate px-1", current ? "font-semibold text-ink" : "text-ink-muted")}>
      {children}
    </span>
  );
}

function Sep() {
  return (
    <span className="text-ink-faint" aria-hidden>
      <span className="inline-block rtl:rotate-180">›</span>
    </span>
  );
}
