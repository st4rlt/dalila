"use client";

import AppHeader from "./AppHeader";
import MapPanel from "@/components/map/MapPanel";
import ChatLauncher from "@/components/chat/ChatLauncher";
import AuthDialog from "@/components/auth/AuthDialog";
import OnboardingGuide from "@/components/guide/OnboardingGuide";

/**
 * Main layout: a docked header, then the map with the discovery panel docked on its left
 * (bottom sheet on phones). Dalila lives in her bubble (bottom right); the chat opens as a
 * window beside the map on desktop and full screen on phones.
 */
export default function AppShell() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <AppHeader />
      <main className="relative flex min-h-0 flex-1 flex-col">
        <section aria-label="Carte" data-tour="map" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <MapPanel />
        </section>
      </main>
      <ChatLauncher />
      <AuthDialog />
      <OnboardingGuide />
    </div>
  );
}
