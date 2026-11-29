"use client";

// Header account button: "Se connecter" when logged out; initials + menu (conversations, logout) when logged in.
import { useEffect, useRef, useState } from "react";
import { restoreAuth, useAuth } from "@/lib/auth";
import { useMapStore } from "@/lib/store";
import { Icon } from "@/components/ui/Icons";
import { useT } from "@/lib/i18n";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

export default function UserMenu() {
  const user = useAuth((s) => s.user);
  const openDialog = useAuth((s) => s.openDialog);
  const logout = useAuth((s) => s.logout);
  const setHistoryOpen = useAuth((s) => s.setHistoryOpen);
  const setPanel = useMapStore((s) => s.setPanel);
  const [open, setOpen] = useState(false);
  const { t } = useT();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => restoreAuth(), []);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!user)
    return (
      <button
        type="button"
        data-tour="account"
        onClick={() => openDialog("login")}
        className="inline-flex h-10 items-center gap-2 rounded-full py-1 ps-1 pe-3 text-[13px] font-semibold text-ink hover:bg-white/70"
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0f4c5c] text-white">
          <Icon name="user" size={17} />
        </span>
        <span className="hidden sm:inline">{t("auth.login")}</span>
      </button>
    );

  return (
    <div ref={ref} className="relative" data-tour="account">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="inline-flex h-10 items-center gap-2 rounded-full py-1 ps-1 pe-2 text-[13px] font-semibold text-ink hover:bg-white/70"
      >
        <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0f4c5c] text-[13px] font-bold text-white">{initials(user.name)}</span>
        <span className="hidden max-w-[11rem] truncate sm:inline" dir="auto">
          {user.name}
        </span>
        <Icon name="chevronDown" size={15} strokeWidth={2.4} className={open ? "rotate-180 transition-transform" : "transition-transform"} />
      </button>
      {open && (
        <div role="menu" className="dz-panel-in absolute end-0 top-11 z-[1200] w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-[var(--shadow-pop)]">
          <div className="border-b border-line px-4 py-3">
            <p className="truncate text-[14px] font-semibold text-ink" dir="auto">
              {user.name}
            </p>
            <p className="truncate text-[12px] text-ink-muted">{user.email}</p>
          </div>
          <MenuItem
            icon="history"
            onClick={() => {
              setOpen(false);
              setPanel("chat");
              setHistoryOpen(true);
            }}
          >
            {t("auth.history")}
          </MenuItem>
          <MenuItem
            icon="logout"
            onClick={() => {
              setOpen(false);
              logout();
            }}
          >
            {t("auth.logout")}
          </MenuItem>
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, onClick, children }: { icon: "history" | "logout"; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-start text-[14px] text-ink hover:bg-canvas">
      <Icon name={icon} size={17} className="text-ink-muted" />
      {children}
    </button>
  );
}
