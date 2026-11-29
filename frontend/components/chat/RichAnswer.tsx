"use client";

// Renders a backend answer: its exact `message` text, where each tag (`raw`) becomes:
//   [[ZONE:id:nom]]   -> a chip that opens the zone on the map (only if the zone is on the map)
//   [[LOT:id:nom]]    -> a chip that opens the lot (only if its zone can be found)
//   [[PDF:url:label]] -> a link (only for a valid http(s) url)
//   [[CHOIX:texte]]   -> a button under the text that sends the choice as the next message
// Anything that cannot be linked stays as plain text (its label): no invented link or id.
// The rest of the text is Markdown (bold, lists, tables) via react-markdown; raw HTML is never rendered.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import { findLotZone, useZoneIdSet } from "@/lib/chat/context";
import { markChatSelection, useMapStore } from "@/lib/store";
import type { ChatTag } from "@/lib/types";
import { t as tr, useLang } from "@/lib/i18n";

// Same patterns as backend/app/tags.py (PDF url may contain ':', the label is after the last ':').
const TAG_HREF = "dalila-tag-";
const TAG_RE = /\[\[(?:(ZONE|LOT):([^:\]]+):([^\]]+)|CHOIX:([^\]]+)|PDF:([^\]]+):([^:\]]+))\]\]/g;

interface Part {
  raw: string;
  type: ChatTag["type"];
  id?: string;
  label: string;
  url?: string;
}

function parse(text: string): (string | Part)[] {
  const out: (string | Part)[] = [];
  let last = 0;
  for (const m of text.matchAll(TAG_RE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push({ raw: m[0], type: m[1] as "ZONE" | "LOT", id: m[2].trim(), label: m[3].trim() });
    else if (m[4]) out.push({ raw: m[0], type: "CHOIX", label: m[4].trim() });
    else out.push({ raw: m[0], type: "PDF", url: m[5].trim(), label: m[6].trim() });
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isHttpUrl = (u?: string | null) => {
  if (!u) return false;
  try {
    const p = new URL(u);
    return p.protocol === "http:" || p.protocol === "https:";
  } catch {
    return false;
  }
};

export default function RichAnswer({
  text,
  tags,
  streaming,
  onChoice,
  busy,
}: {
  text: string;
  /** Final tags from the server; undefined while streaming (then nothing is clickable yet). */
  tags?: ChatTag[];
  streaming: boolean;
  onChoice: (text: string) => void;
  busy: boolean;
}) {
  const parts = useMemo(() => parse(text), [text]);
  useLang((s) => s.lang); // re-render titles when the interface language changes
  const confirmed = useMemo(() => new Map((tags ?? []).map((t) => [t.raw, t])), [tags]);
  const zoneIds = useZoneIdSet();
  const selectZone = useMapStore((s) => s.selectZone);
  const focusLot = useMapStore((s) => s.focusLot);
  const setPanel = useMapStore((s) => s.setPanel);
  const selectedZoneId = useMapStore((s) => s.selectedZoneId);

  // Zones tagged in this answer: where its LOT tags are looked for.
  const taggedZones = useMemo(
    () => parts.filter((p): p is Part => typeof p !== "string" && p.type === "ZONE" && !!p.id).map((p) => p.id!),
    [parts],
  );
  const [lotZone, setLotZone] = useState<Record<string, string | null>>({});
  useEffect(() => {
    if (streaming) return;
    const lots = [...confirmed.values()].filter((t) => t.type === "LOT" && t.id).map((t) => String(t.id));
    if (!lots.length) return;
    let alive = true;
    const candidates = [...taggedZones, ...(selectedZoneId != null ? [String(selectedZoneId)] : [])];
    Promise.all(lots.map(async (id) => [id, await findLotZone(id, candidates)] as const)).then(
      (pairs) => alive && setLotZone(Object.fromEntries(pairs)),
    );
    return () => {
      alive = false;
    };
  }, [confirmed, taggedZones, selectedZoneId, streaming]);

  const showMap = () => {
    if (!window.matchMedia("(min-width: 1024px)").matches) setPanel("map"); // phone: the chat covers the map
  };

  const choices: string[] = [];
  const tagNode = (p: Part, i: number): ReactNode => {
    const t = confirmed.get(p.raw); // only tags the server confirmed are interactive
    if (p.type === "PDF") {
      const url = t?.url ?? null;
      return isHttpUrl(url) ? (
        <a key={i} href={url!} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
          {p.label} ↗
        </a>
      ) : (
        <strong key={i} className="font-semibold">
          {p.label}
        </strong>
      );
    }
    if (p.type === "ZONE") {
      const id = t?.id ? String(t.id) : null;
      if (id && zoneIds?.has(id)) {
        return (
          <Chip
            key={i}
            onClick={() => {
              selectZone(id);
              markChatSelection();
              showMap();
            }}
            title={tr("chat.seeZone")}
          >
            {p.label}
          </Chip>
        );
      }
      return (
        <strong key={i} className="font-semibold" title={id ? tr("chat.zoneNotShown") : undefined}>
          {p.label}
        </strong>
      );
    }
    // LOT
    const lotId = t?.id ? String(t.id) : null;
    const zid = lotId ? lotZone[lotId] : null;
    if (lotId && zid) {
      return (
        <Chip
          key={i}
          onClick={() => {
            focusLot(zid, lotId);
            markChatSelection();
            showMap();
          }}
          title={tr("chat.seeLot")}
        >
          {p.label}
        </Chip>
      );
    }
    return (
      <strong key={i} className="font-semibold">
        {p.label}
      </strong>
    );
  };

  // Markdown (bold, lists, tables...) with the tags kept: each tag becomes a placeholder link
  // "[label](#dalila-tag-N)" that the `a` renderer below swaps back for its chip / link / bold label.
  const tagParts: Part[] = [];
  let markdown = "";
  for (const p of parts) {
    if (typeof p === "string") {
      markdown += p;
    } else if (p.type === "CHOIX") {
      if (confirmed.get(p.raw) && !streaming) choices.push(p.label); // shown as buttons under the text
    } else {
      markdown += `[${p.label.replace(/[[\]\\]/g, "\\$&")}](#${TAG_HREF}${tagParts.length})`;
      tagParts.push(p);
    }
  }

  const components: Components = {
    a({ href, children }) {
      if (href?.startsWith(`#${TAG_HREF}`)) {
        const n = Number(href.slice(TAG_HREF.length + 1));
        return tagParts[n] ? tagNode(tagParts[n], n) : <>{children}</>;
      }
      // A plain markdown link written by the model: only http(s), opened in a new tab.
      return isHttpUrl(href) ? (
        <a href={href} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
          {children}
        </a>
      ) : (
        <>{children}</>
      );
    },
    p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
    strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
    ul: ({ children }) => <ul className="mb-2 list-disc space-y-0.5 ps-5 last:mb-0">{children}</ul>,
    ol: ({ children }) => <ol className="mb-2 list-decimal space-y-0.5 ps-5 last:mb-0">{children}</ol>,
    h1: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
    h2: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
    h3: ({ children }) => <p className="mb-1 font-semibold">{children}</p>,
    code: ({ children }) => <code className="rounded bg-brand-50 px-1 text-[0.92em]">{children}</code>,
    table: ({ children }) => (
      <div className="my-2 overflow-x-auto rounded-lg border border-line bg-white first:mt-0 last:mb-0">
        <table className="w-full border-collapse text-[12.5px]">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead className="bg-[#0f4c5c] text-white">{children}</thead>,
    tr: ({ children }) => <tr className="border-t border-line first:border-t-0 even:bg-brand-50/60">{children}</tr>,
    th: ({ children }) => <th className="whitespace-nowrap px-2.5 py-1.5 text-start font-semibold">{children}</th>,
    td: ({ children }) => <td className="px-2.5 py-1.5 align-top">{children}</td>,
    img: () => null, // no images from answers
  };

  return (
    <>
      <div dir="auto" className="break-words">
        <Markdown remarkPlugins={[remarkGfm, remarkBreaks]} components={components}>
          {markdown}
        </Markdown>
        {streaming && <span className="ms-0.5 inline-block h-3.5 w-1.5 animate-pulse bg-brand-500 align-middle" />}
      </div>
      {choices.length > 0 && (
        <div className="mt-2.5 flex flex-col items-start gap-1.5">
          {choices.map((c) => (
            <button
              key={c}
              type="button"
              disabled={busy}
              onClick={() => onChoice(c)}
              className="rounded-md border border-line bg-surface px-3 py-1.5 text-left text-[13px] font-medium text-brand-700 hover:border-brand-500 hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {c}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Chip({ children, onClick, title }: { children: ReactNode; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className="mx-0.5 inline-flex items-center gap-1 rounded border border-brand-200 bg-brand-50 px-1.5 py-px align-baseline text-[13px] font-semibold text-brand-800 hover:border-brand-500"
    >
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
        <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" />
      </svg>
      {children}
    </button>
  );
}
