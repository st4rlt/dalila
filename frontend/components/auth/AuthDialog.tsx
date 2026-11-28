"use client";

// Login / register window. Simple: two tabs, 2 or 3 fields, a clear error in French.
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { AuthError, useAuth } from "@/lib/auth";
import { Icon } from "@/components/ui/Icons";
import Spinner from "@/components/ui/Spinner";
import { cn } from "@/lib/cn";

export default function AuthDialog() {
  const dialog = useAuth((s) => s.dialog);
  const openDialog = useAuth((s) => s.openDialog);
  if (!dialog) return null;
  return <AuthForm key={dialog} mode={dialog} onMode={openDialog} onClose={() => openDialog(null)} />;
}

function AuthForm({ mode, onMode, onClose }: { mode: "login" | "register"; onMode: (m: "login" | "register") => void; onClose: () => void }) {
  const login = useAuth((s) => s.login);
  const register = useAuth((s) => s.register);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "register" && name.trim().length < 2) return setError("Indiquez votre nom (2 caractères minimum).");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError("Indiquez une adresse e-mail valide.");
    if (mode === "register" && password.length < 8) return setError("Le mot de passe doit faire au moins 8 caractères.");
    if (!password) return setError("Indiquez votre mot de passe.");
    setBusy(true);
    setError("");
    try {
      if (mode === "login") await login(email.trim(), password);
      else await register(name.trim(), email.trim(), password);
      onClose();
    } catch (err) {
      setError(err instanceof AuthError ? err.message : "Une erreur est survenue. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const field = "h-11 w-full rounded-lg border border-line bg-canvas px-3 text-[15px] text-ink focus:border-brand-600 focus:bg-surface focus:outline-none";

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-[rgb(29_38_34/0.45)] p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="auth-title" className="dz-panel-in w-full max-w-[400px] rounded-2xl bg-surface p-6 shadow-[var(--shadow-pop)]">
        <div className="flex items-start justify-between">
          <Image src="/afi-logo-transparent.png" alt="AFI" width={46} height={44} className="h-10" style={{ width: "auto" }} />
          <button type="button" onClick={onClose} aria-label="Fermer" className="grid h-9 w-9 place-items-center rounded-md text-ink-muted hover:bg-subtle hover:text-ink">
            <Icon name="x" size={18} />
          </button>
        </div>
        <h2 id="auth-title" className="mt-4 text-[21px] font-bold text-ink">
          {mode === "login" ? "Bon retour parmi nous" : "Créer votre compte"}
        </h2>
        <p className="mt-1 text-[14px] text-ink-muted">
          {mode === "login"
            ? "Connectez-vous pour retrouver vos conversations avec Dalila."
            : "Dalila retiendra vos conversations et s'adressera à vous par votre nom."}
        </p>

        <div role="tablist" className="mt-5 grid grid-cols-2 rounded-full bg-canvas p-1">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => onMode(m)}
              className={cn("h-9 rounded-full text-[14px] font-medium transition-colors", mode === m ? "bg-surface text-ink shadow-sm" : "text-ink-muted hover:text-ink")}
            >
              {m === "login" ? "Se connecter" : "Créer un compte"}
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="mt-5 space-y-3" noValidate>
          {mode === "register" && (
            <label className="block">
              <span className="mb-1 block text-[13px] font-medium text-ink">Nom complet</span>
              <input ref={first} className={field} value={name} onChange={(e) => (setName(e.target.value), setError(""))} autoComplete="name" dir="auto" maxLength={80} />
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium text-ink">E-mail</span>
            <input
              ref={mode === "login" ? first : undefined}
              className={field}
              type="email"
              value={email}
              onChange={(e) => (setEmail(e.target.value), setError(""))}
              autoComplete="email"
              maxLength={160}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[13px] font-medium text-ink">Mot de passe</span>
            <input
              className={field}
              type="password"
              value={password}
              onChange={(e) => (setPassword(e.target.value), setError(""))}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              maxLength={128}
            />
            {mode === "register" && <span className="mt-1 block text-[12px] text-ink-muted">8 caractères minimum</span>}
          </label>
          {error && (
            <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-700 text-[15px] font-semibold text-white hover:bg-brand-800 disabled:opacity-60"
          >
            {busy && <Spinner size="sm" />}
            {mode === "login" ? "Se connecter" : "Créer mon compte"}
          </button>
        </form>
      </div>
    </div>
  );
}
