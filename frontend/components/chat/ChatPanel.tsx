import Image from "next/image";
import { Card } from "@/components/ui/Card";
import { Textarea } from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import { SendIcon } from "@/components/ui/Icons";

/**
 * Chat area container. Step 4 adds the message list, streaming and a working composer.
 * For now the composer is visible but disabled, and there are no messages.
 */
export default function ChatPanel() {
  return (
    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full border border-line bg-brand-50">
          <Image src="/dalila.png" alt="" fill loading="eager" sizes="40px" className="object-cover object-top" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Dalila</h2>
          <p className="truncate text-xs text-ink-muted">Zones, lots, prix et procédures</p>
        </div>
      </div>

      {/* Message list (empty until step 4) */}
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-6 text-center">
        <Image src="/dalila.png" alt="Dalila" loading="eager" width={96} height={128} className="h-32 w-auto" />
        <p className="text-base font-semibold text-ink">Bonjour, je suis Dalila</p>
        <p className="max-w-xs text-sm text-ink-muted">
          L&apos;assistante de l&apos;Agence Foncière Industrielle. Je réponds en français, en arabe, en tunisien et en
          anglais.
        </p>
      </div>

      {/* Composer */}
      <form className="flex items-end gap-2 border-t border-line p-3">
        <Textarea rows={1} placeholder="Écrivez votre question…" aria-label="Votre question" disabled className="min-h-10" />
        <Button type="submit" size="icon" disabled aria-label="Envoyer">
          <SendIcon />
        </Button>
      </form>
    </Card>
  );
}
