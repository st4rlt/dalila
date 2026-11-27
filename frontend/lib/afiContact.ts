"use client";

// AFI contact for the "next official step": the validated AFI answer n° 3 (chatbot_connaissances),
// exported to public/local-data/knowledge.json. Static, verified text, available in both modes.
import { useEffect, useState } from "react";

export interface AfiContact {
  id: number;
  text: string;
}

let promise: Promise<AfiContact | null> | null = null;

function loadContact(): Promise<AfiContact | null> {
  promise ??= fetch("/local-data/knowledge.json")
    .then((r) => (r.ok ? r.json() : []))
    .then((list: { id: number; reponse: string }[]) => {
      const k = list.find((x) => x.id === 3);
      return k ? { id: k.id, text: k.reponse } : null;
    })
    .catch(() => {
      promise = null;
      return null;
    });
  return promise;
}

export function useAfiContact(): AfiContact | null {
  const [contact, setContact] = useState<AfiContact | null>(null);
  useEffect(() => {
    let alive = true;
    loadContact().then((c) => alive && setContact(c));
    return () => {
      alive = false;
    };
  }, []);
  return contact;
}
