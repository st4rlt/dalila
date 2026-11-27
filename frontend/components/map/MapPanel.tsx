import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { MapIcon } from "@/components/ui/Icons";

/**
 * Map area container. Step 3 puts the Leaflet map inside the body;
 * the zone/lot information panel will slide over its right side.
 */
export default function MapPanel() {
  return (
    <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <CardHeader title="Carte des zones industrielles" subtitle="Zones et lots de l'AFI en Tunisie" />
      <div
        className="relative min-h-0 flex-1 bg-brand-50"
        style={{
          backgroundImage:
            "linear-gradient(var(--color-brand-100) 1px, transparent 1px), linear-gradient(90deg, var(--color-brand-100) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
        }}
      >
        <EmptyState
          className="absolute inset-0"
          icon={<MapIcon width={36} height={36} />}
          title="La carte s'affichera ici"
          description="Les zones industrielles et leurs lots apparaîtront sur la carte."
        />
      </div>
    </Card>
  );
}
