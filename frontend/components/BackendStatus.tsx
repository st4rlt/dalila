"use client";

import { useEffect, useState } from "react";
import { API_URL, USE_MOCK } from "@/lib/config";
import { pingBackend } from "@/lib/api";

export default function BackendStatus() {
  const [reachable, setReachable] = useState<boolean | null>(null);

  useEffect(() => {
    pingBackend().then(setReachable);
  }, []);

  const label =
    reachable === null ? "vérification…" : reachable ? "joignable" : "injoignable";

  return (
    <div className="rounded-lg border border-zinc-200 px-4 py-3 text-sm text-left">
      <div>
        API : <code>{API_URL}</code> — {label}
      </div>
      <div>Mode : {USE_MOCK ? "mock (données locales)" : "backend réel"}</div>
    </div>
  );
}
