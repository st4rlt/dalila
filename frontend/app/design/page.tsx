import Link from "next/link";
import Button from "@/components/ui/Button";
import Badge from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/Input";
import { EmptyState, ErrorState, LoadingState, Skeleton } from "@/components/ui/States";
import { TypingDots } from "@/components/ui/Spinner";
import { MapIcon, RefreshIcon, SendIcon } from "@/components/ui/Icons";

// Internal style guide for the team: every base component in one page.
export const metadata = { title: "Design system · Dalila" };

const swatches = [
  ["brand-700", "Primaire", "bg-brand-700"],
  ["brand-600", "Bleu", "bg-brand-600"],
  ["brand-500", "Teal", "bg-brand-500"],
  ["brand-50", "Bleu clair", "bg-brand-50"],
  ["accent", "Orange", "bg-accent"],
  ["success", "Disponible", "bg-success"],
  ["warning", "Attention", "bg-warning"],
  ["danger", "Erreur", "bg-danger"],
  ["canvas", "Fond", "bg-canvas"],
  ["subtle", "Surface douce", "bg-subtle"],
  ["ink", "Texte", "bg-ink"],
  ["ink-muted", "Texte secondaire", "bg-ink-muted"],
] as const;

export default function DesignPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-brand-700">Dalila · design system</h1>
        <Link href="/" className="text-sm text-brand-600 underline">
          Retour à l&apos;application
        </Link>
      </div>

      <Section title="Couleurs (charte AFI)">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {swatches.map(([token, name, cls]) => (
            <div key={token} className="overflow-hidden rounded-md border border-line bg-surface">
              <div className={`h-12 ${cls}`} />
              <div className="px-2 py-1.5 text-xs">
                <p className="font-semibold">{name}</p>
                <p className="text-ink-muted">{token}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Typographie (Arial, police système)">
        <p className="text-2xl font-bold">Titre 24 — Zones industrielles</p>
        <p className="text-lg font-semibold">Sous-titre 18 — Lots disponibles</p>
        <p className="text-sm">Texte 14 — Le prix est indiqué par mètre carré.</p>
        <p className="text-xs text-ink-muted">Légende 12 — Source : cahier des charges</p>
        <p dir="rtl" lang="ar" className="text-base">
          الوكالة العقارية الصناعية
        </p>
      </Section>

      <Section title="Boutons">
        <div className="flex flex-wrap items-center gap-2">
          <Button>Principal</Button>
          <Button variant="secondary">Secondaire</Button>
          <Button variant="ghost">Discret</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Chargement</Button>
          <Button disabled>Désactivé</Button>
          <Button size="sm" variant="secondary">
            <RefreshIcon width={16} height={16} /> Petit
          </Button>
          <Button size="icon" aria-label="Envoyer">
            <SendIcon />
          </Button>
        </div>
      </Section>

      <Section title="Champs">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Rechercher une zone…" />
          <Input placeholder="Désactivé" disabled />
          <Textarea rows={2} placeholder="Écrivez votre question…" />
        </div>
      </Section>

      <Section title="Badges et statuts">
        <div className="flex flex-wrap gap-2">
          <Badge tone="success" dot>Disponible</Badge>
          <Badge tone="warning" dot>Réservé</Badge>
          <Badge tone="danger" dot>Vendu</Badge>
          <Badge tone="brand">Zone</Badge>
          <Badge>Neutre</Badge>
        </div>
      </Section>

      <Section title="Cartes et états">
        <div className="grid gap-3 md:grid-cols-2">
          <Card>
            <CardHeader title="Carte avec en-tête" subtitle="Sous-titre" action={<Badge tone="brand">Info</Badge>} />
            <div className="space-y-2 p-4">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          </Card>
          <Card>
            <EmptyState icon={<MapIcon width={32} height={32} />} title="Aucun résultat" description="Essayez un autre critère." />
          </Card>
          <Card>
            <LoadingState />
            <div className="flex items-center gap-2 px-6 pb-4 text-sm text-ink-muted">
              Dalila écrit <TypingDots />
            </div>
          </Card>
          <ErrorState description="Le serveur ne répond pas. Réessayez dans un instant." action={<Button size="sm" variant="secondary">Réessayer</Button>} />
        </div>
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">{title}</h2>
      {children}
    </section>
  );
}
