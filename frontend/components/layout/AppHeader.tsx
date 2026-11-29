"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import BackendStatus from "@/components/BackendStatus";
import UserMenu from "@/components/auth/UserMenu";
import LanguageSwitch from "./LanguageSwitch";
import { useT } from "@/lib/i18n";
import { useGuide } from "@/components/guide/OnboardingGuide";
import { Icon, type IconName } from "@/components/ui/Icons";
import { useMapStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/cn";

// Ribbon shapes (masks): thin along the bottom on the left, rising into the top-right corner.
// Inline styles, not CSS: the dev bundler tries to resolve data: URLs inside CSS url().
const RIBBON = { WebkitMaskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%201440%20116%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%20110%20C380%20104%20820%20112%201120%2084%20C1260%2070%201360%2034%201440%200%20L1440%2040%20C1370%2070%201280%2092%201150%20102%20C840%20118%20400%20116%200%20116%20Z%22/%3E%3C/svg%3E")', maskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%201440%20116%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M0%20110%20C380%20104%20820%20112%201120%2084%20C1260%2070%201360%2034%201440%200%20L1440%2040%20C1370%2070%201280%2092%201150%20102%20C840%20118%20400%20116%200%20116%20Z%22/%3E%3C/svg%3E")' };
const RIBBON_SOFT = { WebkitMaskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%201440%20116%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M760%200%20C960%2018%201150%2040%201290%2030%20C1360%2025%201410%2012%201440%200%20L1440%2064%20C1360%2074%201250%2070%201120%2052%20C980%2032%20860%2014%20760%200%20Z%22/%3E%3C/svg%3E")', maskImage: 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20viewBox%3D%220%200%201440%20116%22%20preserveAspectRatio%3D%22none%22%3E%3Cpath%20d%3D%22M760%200%20C960%2018%201150%2040%201290%2030%20C1360%2025%201410%2012%201440%200%20L1440%2064%20C1360%2074%201250%2070%201120%2052%20C980%2032%20860%2014%20760%200%20Z%22/%3E%3C/svg%3E")' };

/**
 * Header (AFI mockup): logo and account on top, then search (Ctrl+K) and Accueil / Favoris /
 * Historique. A ribbon in the AFI logo colors flows slowly along the header (loops, never stops
 * the eye on one color; still for users who ask for reduced motion).
 */
export default function AppHeader() {
  const startGuide = useGuide((s) => s.start);
  const { t } = useT();

  return (
    <header className="relative z-[1100] shrink-0 overflow-hidden bg-white">
      {/* AFI colors, animated */}
      <span className="dz-hdr-glow" aria-hidden />
      <span className="dz-hdr-ribbon dz-afi-flow rtl:-scale-x-100" style={RIBBON} aria-hidden />
      <span className="dz-hdr-ribbon dz-hdr-ribbon-soft dz-afi-flow rtl:-scale-x-100" style={RIBBON_SOFT} aria-hidden />

      {/* Row 1: brand + status + account */}
      <div className="relative z-10 flex h-[62px] items-center gap-3 px-4 sm:gap-4 sm:px-6">
        <Image
          src="/afi-logo-transparent.png"
          alt={t("app.logoAlt")}
          width={58}
          height={56}
          preload
          className="h-12"
          style={{ width: "auto" }}
        />
        <div className="hidden min-w-0 leading-tight sm:block">
          <p className="text-[15px] font-bold text-[#17598b]">Dalila</p>
          <p className="truncate text-[12px] text-ink-muted">{t("app.subtitle")}</p>
        </div>
        <div className="flex-1" />
        <BackendStatus />
        <LanguageSwitch />
        <button
          type="button"
          onClick={startGuide}
          title={t("header.guide")}
          aria-label={t("header.guide")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/80 text-[#0f4c5c] shadow-sm ring-1 ring-black/5 hover:bg-white"
        >
          <Icon name="compass" size={19} />
        </button>
        <UserMenu />
      </div>

      {/* Row 2: search + sections */}
      <div className="relative z-10 flex h-[54px] items-center gap-3 px-4 pb-1.5 sm:gap-5 sm:px-6">
        <HeaderSearch />
        <Sections />
      </div>
    </header>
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
      className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-white px-4 shadow-[0_4px_14px_rgb(15_50_60/0.10)] ring-1 ring-black/5 focus-within:ring-2 focus-within:ring-[#0f4c5c]/30 sm:max-w-[360px]"
    >
      <Icon name="search" size={18} className="shrink-0 text-ink" />
      <input
        ref={ref}
        type="search"
        dir="auto"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setQuery("")}
        placeholder={t("header.search")}
        aria-label={t("header.search")}
        className="dz-search dz-pill-input min-w-0 flex-1 bg-transparent text-[13.5px] text-ink placeholder:text-ink-muted focus:outline-none"
      />
      {query ? (
        <button type="button" onClick={() => setQuery("")} aria-label={t("common.clear")} className="text-ink-muted hover:text-ink">
          <Icon name="x" size={15} />
        </button>
      ) : (
        <kbd className="hidden shrink-0 rounded-md bg-[#f1f5f7] px-1.5 py-0.5 font-sans text-[11px] text-ink-muted md:inline">Ctrl + K</kbd>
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

  return (
    <nav aria-label={t("nav.breadcrumb")} className="flex shrink-0 items-center gap-1">
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          onClick={tab.onClick}
          aria-pressed={tab.active}
          title={tab.label}
          className={cn(
            "flex h-12 min-w-[60px] flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 text-[11.5px] font-medium transition-colors",
            tab.active ? "bg-[#0f4c5c] text-white shadow-[0_6px_14px_rgb(15_76_92/0.3)]" : "text-ink hover:bg-white/80",
          )}
        >
          <Icon name={tab.icon} size={20} />
          <span className="max-sm:hidden">{tab.label}</span>
        </button>
      ))}
    </nav>
  );
}
