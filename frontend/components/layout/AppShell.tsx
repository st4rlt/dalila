"use client";

import AppHeader from "./AppHeader";
import MapPanel from "@/components/map/MapPanel";
import ChatPanel from "@/components/chat/ChatPanel";
import { useMapStore } from "@/lib/store";
import { cn } from "@/lib/cn";

/**
 * Main layout.
 * - Desktop (lg, >= 1024px): map left, chat right (fixed 400-440px column).
 * - Tablet / phone: one panel at a time, switched from the header (or by chat "Voir sur la carte").
 */
export default function AppShell() {
  const panel = useMapStore((s) => s.panel);
  const setPanel = useMapStore((s) => s.setPanel);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader panel={panel} onPanelChange={setPanel} />
      <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-2 sm:p-3 lg:grid-cols-[minmax(0,1fr)_clamp(360px,32vw,440px)]">
        <section aria-label="Carte" className={cn("min-h-0 min-w-0 flex-col", panel === "map" ? "flex" : "hidden", "lg:flex")}>
          <MapPanel />
        </section>
        <section aria-label="Assistant" className={cn("min-h-0 min-w-0 flex-col", panel === "chat" ? "flex" : "hidden", "lg:flex")}>
          <ChatPanel />
        </section>
      </main>
    </div>
  );
}
