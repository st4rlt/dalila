"use client";

import AppHeader from "./AppHeader";
import MapPanel from "@/components/map/MapPanel";
import ChatLauncher from "@/components/chat/ChatLauncher";

/**
 * Main layout: the map fills the whole screen. The header floats over its top edge as a
 * "liquid glass" bar (the map shows through, blurred). Dalila lives in a bubble (her head) in
 * the bottom-right corner; a click pops the chat out (floating window on desktop, full screen
 * on phone). Map overlays start below the header (MapPanel: HEADER_INSET).
 */
export default function AppShell() {
  return (
    <div className="relative h-dvh overflow-hidden">
      <main className="absolute inset-0 flex flex-col">
        <section aria-label="Carte" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MapPanel />
        </section>
      </main>
      <AppHeader />
      <ChatLauncher />
    </div>
  );
}
