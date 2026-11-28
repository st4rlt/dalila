"use client";

// "Mes conversations": the logged-in user's saved conversations, newest first. One click reopens one.
import { useEffect, useState } from "react";
import { AuthError, type SavedMessage, type SessionSummary, deleteSession, getSession, listSessions, useAuth } from "@/lib/auth";
import { Icon } from "@/components/ui/Icons";
import Spinner from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

const LOCALE = { fr: "fr-FR", ar: "ar-TN", en: "en-GB" } as const;

export default function ChatHistory({ onOpen, onNew }: { onOpen: (m: SavedMessage[], id: string) => void; onNew: () => void }) {
  const current = useAuth((s) => s.sessionId);
  const [state, setState] = useState<{ list: SessionSummary[] | null; error: string }>({ list: null, error: "" });
  const [opening, setOpening] = useState<string | null>(null);
  const { t, lang } = useT();
  const when = new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", numberingSystem: "latn" });

  useEffect(() => {
    let alive = true;
    listSessions()
      .then((list) => alive && setState({ list, error: "" }))
      .catch((e) => alive && setState({ list: [], error: e instanceof AuthError ? e.message : t("hist.loadError") }));
    return () => {
      alive = false;
    };
  }, [t]); // reloads in the new language when it changes

  const open = async (id: string) => {
    setOpening(id);
    try {
      const s = await getSession(id);
      onOpen(s.messages, id);
    } catch (e) {
      setState((st) => ({ ...st, error: e instanceof AuthError ? e.message : t("hist.notFound") }));
    } finally {
      setOpening(null);
    }
  };

  const remove = async (id: string) => {
    try {
      await deleteSession(id);
      setState((st) => ({ ...st, list: (st.list ?? []).filter((s) => s.id !== id) }));
      if (id === current) onNew();
    } catch {
      setState((st) => ({ ...st, error: t("hist.deleteError") }));
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <p className="text-[16px] font-bold text-ink">{t("chat.history")}</p>
        <button
          type="button"
          onClick={onNew}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-brand-700 px-3 text-[12px] font-semibold text-white hover:bg-brand-800"
        >
          <Icon name="plus" size={14} /> {t("hist.new")}
        </button>
      </div>
      {state.error && <p className="mt-3 rounded-md bg-danger-soft px-3 py-2 text-[13px] text-danger">{state.error}</p>}
      {state.list === null ? (
        <p className="mt-6 flex items-center gap-2 text-[13px] text-ink-muted">
          <Spinner size="sm" /> {t("common.loading")}
        </p>
      ) : state.list.length === 0 ? (
        <p className="mt-6 text-[13px] leading-relaxed text-ink-muted">
          {t("hist.empty")}
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5">
          {state.list.map((s) => (
            <li key={s.id} className="group flex items-center gap-1">
              <button
                type="button"
                onClick={() => open(s.id)}
                className={cn(
                  "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-start transition-colors",
                  s.id === current ? "border-brand-500 bg-brand-50" : "border-line hover:border-brand-500 hover:bg-canvas",
                )}
              >
                <Icon name="chat" size={16} className="shrink-0 text-brand-700" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink" dir="auto">
                    {s.title}
                  </span>
                  <span className="block text-[11px] text-ink-muted">{when.format(new Date(s.updated_at))}</span>
                </span>
                {opening === s.id && <Spinner size="sm" />}
              </button>
              <button
                type="button"
                onClick={() => remove(s.id)}
                aria-label={`${t("hist.delete")} « ${s.title} »`}
                title={t("hist.delete")}
                className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-faint opacity-60 hover:bg-danger-soft hover:text-danger group-hover:opacity-100"
              >
                <Icon name="x" size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
