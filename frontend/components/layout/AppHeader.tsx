"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import BackendStatus from "@/components/BackendStatus";
import UserMenu from "@/components/auth/UserMenu";
import LanguageSwitch from "./LanguageSwitch";
import { useT } from "@/lib/i18n";
import { useGuide } from "@/components/guide/OnboardingGuide";
import { Icon, type IconName } from "@/components/ui/Icons";
import { useMapStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";

// Ribbon shapes (masks, viewBox 1440x144 stretched to the header): a wave between the two rows,
// thick under the logo, thin in the middle, rising into the top-right corner; a soft sweep above it.
// Inline styles, not CSS: the dev bundler tries to resolve data: URLs inside CSS url().
const WAVE = { WebkitMaskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%201440%20144%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%2072%20C150%2074%20260%2083%20420%2087%20C760%2092%201090%2090%201250%2075%20C1335%2066%201400%2040%201440%2012%20L1440%2030%20C1400%2056%201338%2081%201255%2089%20C1090%2097%20760%2096%20420%2092%20C260%2089%20140%2085%200%2085%20Z%22%2F%3E%3C%2Fsvg%3E")', maskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%201440%20144%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%2072%20C150%2074%20260%2083%20420%2087%20C760%2092%201090%2090%201250%2075%20C1335%2066%201400%2040%201440%2012%20L1440%2030%20C1400%2056%201338%2081%201255%2089%20C1090%2097%20760%2096%20420%2092%20C260%2089%20140%2085%200%2085%20Z%22%2F%3E%3C%2Fsvg%3E")' };
const SWEEP = { WebkitMaskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%201440%20144%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M980%200%20C1110%2022%201240%2032%201330%2024%20C1385%2019%201420%209%201440%200%20Z%22%2F%3E%3C%2Fsvg%3E")', maskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%201440%20144%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M980%200%20C1110%2022%201240%2032%201330%2024%20C1385%2019%201420%209%201440%200%20Z%22%2F%3E%3C%2Fsvg%3E")' };

/**
 * Header (AFI mockup): logo on the left; live status, language, notifications and account on the
 * right; then search (Ctrl+K) and the Accueil / Favoris / Historique tiles. A wave in the AFI logo
 * colors runs between the two rows and loops slowly (still for users who ask for reduced motion).
 */
export default function AppHeader() {
  const startGuide = useGuide((s) => s.start);
  const { t } = useT();

  return (
    <header className="dz-hdr relative z-[1100] shrink-0">
      {/* AFI colors, animated. Clipped here, not on the header, so the menus can open below it. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
        <span className="dz-hdr-facets" />
        <span className="dz-hdr-ribbon dz-hdr-ribbon-soft dz-afi-flow rtl:-scale-x-100" style={SWEEP} />
        <span className="dz-hdr-ribbon dz-afi-flow rtl:-scale-x-100" style={WAVE} />
      </div>

      {/* Row 1: logo + status + account */}
      <div className="relative z-20 flex h-[60px] items-center gap-2 px-4 sm:h-[68px] sm:gap-3 sm:px-7">
        <Image
          src="/afi-logo-transparent.png"
          alt={t("app.logoAlt")}
          width={74}
          height={72}
          preload
          className="h-[48px] sm:h-[56px]"
          style={{ width: "auto" }}
        />
        <div className="flex-1" />
        <BackendStatus />
        <LanguageSwitch />
        <HeaderIconButton icon="compass" label={t("header.guide")} onClick={startGuide} className="max-sm:hidden" />
        <Notifications />
        <UserMenu />
      </div>

      {/* Row 2: search + sections */}
      <div className="relative z-10 flex h-[52px] items-center gap-3 px-4 pb-1 sm:gap-12 sm:px-6">
        <HeaderSearch />
        <Sections />
      </div>
    </header>
  );
}

function HeaderIconButton({
  icon,
  label,
  onClick,
  className,
  expanded,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  className?: string;
  expanded?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-expanded={expanded}
      className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#0f2e3a] hover:bg-white/70", className)}
    >
      <Icon name={icon} size={21} />
    </button>
  );
}

/** Bell: there is no notification feed yet, so it says so (no fake count). */
function Notifications() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <HeaderIconButton icon="bell" label={t("header.notifications")} onClick={() => setOpen((o) => !o)} expanded={open} />
      {open && (
        <div className="dz-panel-in absolute end-0 top-12 z-[1200] w-64 rounded-xl border border-line bg-surface p-4 shadow-[var(--shadow-pop)]">
          <p className="text-[13.5px] font-semibold text-ink">{t("header.notifications")}</p>
          <p className="mt-1 text-[13px] text-ink-muted">{t("header.noNotifications")}</p>
        </div>
      )}
    </div>
  );
}

function HeaderSearch() {
  const query = useMapStore((s) => s.query);
  const setQuery = useMapStore((s) => s.setQuery);
  const { t } = useT();
  const ref = useRef<HTMLInputElement>(null);

  // Ctrl+K / ⌘K: jump to the search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <label
      data-tour="search"
      className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 shadow-[0_3px_12px_rgb(15_50_60/0.10)] focus-within:ring-2 focus-within:ring-[#0f4c5c]/30 sm:max-w-[262px]"
    >
      <Icon name="search" size={19} className="shrink-0 text-ink" />
      <input
        ref={ref}
        type="search"
        dir="auto"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        placeholder={t("header.search")}
        aria-label={t("header.search")}
        className="dz-search dz-pill-input min-w-0 flex-1 text-ellipsis bg-transparent text-[12.5px] text-ink placeholder:text-ink/75 focus:outline-none"
      />
      {query ? (
        <button type="button" onClick={() => setQuery("")} aria-label={t("common.clear")} className="text-ink-muted hover:text-ink">
          <Icon name="x" size={15} />
        </button>
      ) : (
        <kbd className="hidden shrink-0 font-sans text-[12px] text-ink md:inline" dir="ltr">
          Ctrl + K
        </kbd>
      )}
    </label>
  );
}

function Sections() {
  const { t } = useT();
  const goHome = useMapStore((s) => s.goHome);
  const favoritesOnly = useMapStore((s) => s.favoritesOnly);
  const setFavoritesOnly = useMapStore((s) => s.setFavoritesOnly);
  const chatOpen = useMapStore((s) => s.panel === "chat");
  const setPanel = useMapStore((s) => s.setPanel);
  const user = useAuth((s) => s.user);
  const historyOpen = useAuth((s) => s.historyOpen);
  const setHistoryOpen = useAuth((s) => s.setHistoryOpen);
  const openDialog = useAuth((s) => s.openDialog);

  const inHistory = chatOpen && historyOpen;
  const tabs: { key: string; icon: IconName; label: string; active: boolean; onClick: () => void }[] = [
    {
      key: "home",
      icon: "home",
      label: t("nav.home"),
      active: !favoritesOnly && !inHistory,
      onClick: () => {
        setHistoryOpen(false);
        goHome();
      },
    },
    {
      key: "fav",
      icon: "heart",
      label: t("nav.favorites"),
      active: favoritesOnly,
      onClick: () => setFavoritesOnly(!favoritesOnly),
    },
    {
      key: "history",
      icon: "history",
      label: t("nav.history"),
      active: inHistory,
      onClick: () => {
        if (!user) return openDialog("login");
        if (inHistory) return setHistoryOpen(false);
        setPanel("chat");
        setHistoryOpen(true);
      },
    },
  ];

  // White tiles; the active one holds a dark teal badge with its icon and name.
  return (
    <nav aria-label={t("nav.breadcrumb")} className="flex shrink-0 items-center gap-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={tab.onClick}
          aria-pressed={tab.active}
          title={tab.label}
          className="grid h-[46px] min-w-[58px] place-items-center rounded-md px-1.5 text-ink transition-colors hover:bg-white/60 sm:min-w-[64px]"
        >
          {tab.active ? (
            <span className="flex h-[42px] min-w-[44px] flex-col items-center justify-center gap-0.5 rounded-md bg-[#0f4c5c] px-1.5 text-white shadow-[0_4px_10px_rgb(15_76_92/0.3)]">
              <Icon name={tab.icon} size={18} />
              <span className="text-[9.5px] font-medium leading-none max-sm:hidden">{tab.label}</span>
            </span>
          ) : (
            <span className="flex flex-col items-center gap-1">
              <Icon name={tab.icon} size={20} strokeWidth={1.8} />
              <span className="text-[12px] font-medium leading-none max-sm:hidden">{tab.label}</span>
            </span>
          )}
        </button>
      ))}
    </nav>
  );
}
