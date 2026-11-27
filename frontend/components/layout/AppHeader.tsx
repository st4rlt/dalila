import Image from "next/image";
import BackendStatus from "@/components/BackendStatus";

export default function AppHeader() {
  return (
    <header className="dz-glass-light dz-bevel absolute inset-x-2 top-3 z-[1100] flex h-16 items-center gap-3 overflow-hidden rounded-xl px-3 sm:px-4">
      {/* Brand: AFI logo with a transparent background (rendered from assets/LOGO AFI.pdf,
          artwork unaltered) + Dalila identity */}
      <Image src="/afi-logo-transparent.png" alt="AFI — Agence Foncière Industrielle" width={56} height={53} preload className="h-[53px]" style={{ width: "auto" }} />
      <span className="hidden h-8 w-px bg-line sm:block" aria-hidden />
      <div className="hidden min-w-0 items-center gap-2.5 sm:flex">
        <span className="relative hidden h-9 w-9 shrink-0 overflow-hidden rounded-full border border-line bg-brand-50 sm:block">
          <Image src="/dalila.png" alt="" fill loading="eager" sizes="36px" className="object-cover object-top" />
        </span>
        <div className="min-w-0 leading-tight">
          <p className="text-base font-bold text-brand-700">Dalila</p>
          <p className="hidden truncate text-xs text-ink-muted sm:block">Assistante foncière de l&apos;AFI</p>
        </div>
      </div>

      <div className="flex-1" />

      <BackendStatus />

      {/* Thin strip in the AFI logo colors along the bottom edge of the glass */}
      <span className="dz-afi-strip absolute inset-x-0 bottom-0 opacity-80" aria-hidden />
    </header>
  );
}

