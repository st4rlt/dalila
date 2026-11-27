// Demo answers for the chat when there is no backend (NEXT_PUBLIC_USE_MOCK=true).
// A small set of keyword rules. Every fact comes from local AFI data (lib/mock.ts):
// zone names, number of lot shapes, lot numbers and surfaces, and two validated AFI answers.
// It never states availability, status meanings or zone characteristics. Prices: only the
// published price per m² (afi.sql prixunitaire), the same figure the zone panel shows.
import * as data from "@/lib/mock";
import type { Lot, ZoneId, ZoneSummary } from "@/lib/types";
import { formatNumber, hasAny, hasArabicScript, hasPhrase, normalize } from "./text";
import type { ChatAnswer, ChatBlock, ChatContext, LotCardData, ZoneCardData } from "./types";

const LOTS_SHOWN = 6;
const ZONES_SHOWN = 6;
const PREFERRED_EXAMPLE_ZONE = "ben arous"; // used in suggestions only if it exists in the data

// ---------- keyword lists (normalized: lowercase, no accents) ----------
const W = {
  greeting: ["bonjour", "bonsoir", "salut", "hello", "hi", "coucou", "salam", "aslema", "ahla", "marhba", "مرحبا", "السلام", "عسلامة", "اهلا"],
  thanks: ["merci", "thanks", "شكرا", "yaatik saha", "y3atik sa7a"],
  dalila: ["dalila", "qui es tu", "tu es qui", "c est quoi dalila", "aide", "help", "comment utiliser", "comment ca marche", "que sais tu faire", "que peux tu faire"],
  afi: ["afi", "agence fonciere", "agence fonciere industrielle"],
  contact: ["contact", "contacter", "telephone", "tel", "email", "mail", "adresse", "joindre", "siege"],
  zones: ["zones", "zone industrielle", "zones industrielles"],
  list: ["liste", "lister", "quelles", "toutes", "afficher", "voir", "montre", "montrer", "disponibles", "disponible", "existe", "combien"],
  lots: ["lot", "lots", "parcelle", "parcelles"],
  lotSelected: ["ce lot", "lot selectionne", "le lot", "surface", "superficie", "taille", "m2"],
  zoneSelected: ["cette zone", "zone selectionnee", "la zone", "ici"],
  unknownFacts: ["prix", "tarif", "cout", "combien coute", "dinar", "dt", "disponibilite", "disponible", "libre", "libres", "vendu", "vendus", "statut", "etat", "reserve", "reservation", "acheter", "louer", "location"],
  search: ["cherche", "recherche", "trouver", "terrain", "terrains", "implanter", "installer"],
};

// ---------- local data helpers ----------
let zonesCache: Promise<ZoneSummary[]> | null = null;
const zones = () => (zonesCache ??= data.getZones());

const toZoneCard = (z: ZoneSummary, shapes: number | null): ZoneCardData => ({
  id: z.id,
  name_fr: z.name_fr,
  name_ar: z.name_ar,
  shapes,
});
const toLotCard = (l: Lot): LotCardData => ({ id: l.id, num: l.num, surface: l.surface });
const shapesOf = (lots: Lot[]) => lots.filter((l) => l.coordinates).length;
/** Numbered lots first, in natural order ("2" before "10"); unnumbered lots last. */
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const sortLots = (lots: Lot[]) =>
  [...lots].sort((a, b) => (!a.num ? 1 : !b.num ? -1 : collator.compare(a.num, b.num)));
const zoneLabel = (z: { name_fr: string; name_ar: string | null }) => z.name_fr || z.name_ar || "";
const STATUS_FR = { available: "disponible", auction: "aux enchères", unavailable: "non disponible" } as const;
const RULE_NOTE = "(statut calculé avec la règle de disponibilité AFI sur les données locales, à confirmer auprès de l'AFI)";

async function zoneCard(z: ZoneSummary): Promise<ZoneCardData> {
  return toZoneCard(z, shapesOf(await data.getZoneLots(z.id)));
}

const ROMAN_OR_NUMBER = /^(i|ii|iii|iv|v|vi|\d+|eme|er|tranche|ext|et)$/;

/** Zones named in the message (French or Arabic name). Exact names first, then names without numbering. */
async function findZones(text: string): Promise<ZoneSummary[]> {
  const all = await zones();
  const exact: ZoneSummary[] = [];
  const core: ZoneSummary[] = [];
  for (const z of all) {
    const fr = normalize(z.name_fr);
    const ar = normalize(z.name_ar ?? "");
    if (hasPhrase(text, fr) || (ar && hasPhrase(text, ar))) {
      exact.push(z);
      continue;
    }
    const coreName = fr
      .split(" ")
      .filter((w) => w.length > 1 && !ROMAN_OR_NUMBER.test(w))
      .join(" ");
    if (coreName.length >= 4 && hasPhrase(text, coreName)) core.push(z);
  }
  // Longest exact name wins ("bir el kassaa 3" over "bir el kassaa")
  exact.sort((a, b) => b.name_fr.length - a.name_fr.length);
  const strong = [...exact, ...core.filter((z) => !exact.includes(z))];
  if (strong.length) return strong;

  // Last try: a place word of the message appears in a zone name ("sfax" -> "Ghriba Sfax")
  const words = text.split(" ").filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
  if (!words.length) return [];
  return all.filter((z) => {
    const nameWords = normalize(z.name_fr).split(" ");
    return words.some((w) => nameWords.includes(w));
  });
}

const STOP_WORDS = new Set([
  ...Object.values(W).flat().flatMap((w) => normalize(w).split(" ")),
  "pour", "dans", "avec", "quel", "quelle", "quels", "quelles", "zone", "zones", "industrielle", "industrielles",
  "terrain", "terrains", "sont", "est", "vous", "nous", "votre", "mon", "suis", "veux", "voudrais", "pres",
  "ville", "region", "gouvernorat", "sidi", "nord", "extension", "extention", "plan", "tranche", "route",
]);

async function findZoneById(id: ZoneId | null): Promise<ZoneSummary | null> {
  if (id == null) return null;
  return (await zones()).find((z) => String(z.id) === String(id)) ?? null;
}

async function knowledge(id: number) {
  return (await data.getKnowledge()).find((k) => k.id === id) ?? null;
}

// ---------- answer builders ----------
async function answerZone(z: ZoneSummary, extra?: string): Promise<ChatAnswer> {
  const card = await zoneCard(z);
  const shapesText =
    card.shapes && card.shapes > 0
      ? `Les données locales contiennent ${formatNumber(card.shapes)} lots tracés pour cette zone.`
      : "Aucun tracé de lot n'est disponible pour cette zone dans les données locales.";
  return {
    text: `Voici la zone ${zoneLabel(z)}. ${shapesText}${extra ? `\n\n${extra}` : ""}`,
    blocks: [
      { type: "zones", zones: [card], more: 0 },
      ...(card.shapes ? [{ type: "suggestions", items: [`Afficher les lots de ${zoneLabel(z)}`] } as ChatBlock] : []),
    ],
  };
}

async function answerZoneList(list: ZoneSummary[], intro: string): Promise<ChatAnswer> {
  const shown = list.slice(0, ZONES_SHOWN);
  const cards = await Promise.all(shown.map(zoneCard));
  return { text: intro, blocks: [{ type: "zones", zones: cards, more: list.length - shown.length }] };
}

async function answerLots(z: ZoneSummary): Promise<ChatAnswer> {
  const all = await data.getZoneLots(z.id);
  const lots = sortLots(all.filter((l) => l.coordinates));
  const card = toZoneCard(z, lots.length);
  const available = all.filter((l) => l.status === "available").length;
  const counts =
    all.length > 0
      ? `${formatNumber(all.length)} lots, dont ${formatNumber(available)} ${available > 1 ? "disponibles" : "disponible"} ${RULE_NOTE}.`
      : "aucun lot.";
  if (lots.length === 0) {
    return {
      text: `La zone ${zoneLabel(z)} compte ${counts} Je n'ai pas le plan de ses lots.`,
      blocks: [{ type: "zones", zones: [card], more: 0 }],
    };
  }
  // Available lots first: that is what an investor looks for
  const ordered = [...lots.filter((l) => l.status === "available"), ...lots.filter((l) => l.status !== "available")];
  const shown = ordered.slice(0, LOTS_SHOWN);
  return {
    text:
      `La zone ${zoneLabel(z)} compte ${counts}\n\n` +
      `En voici ${shown.length}${available ? ", les disponibles d'abord" : ""}. Cliquez sur « Localiser » pour le voir sur la carte. ` +
      "Les prix par lot ne figurent pas dans les données de démonstration.",
    blocks: [{ type: "lots", zone: card, lots: shown.map(toLotCard), more: lots.length - shown.length }],
  };
}

/** "lot 12" named in the message, in a named zone. */
async function answerNamedLot(z: ZoneSummary, text: string): Promise<ChatAnswer | null> {
  const m = /\blot (\d+(?: bis)?)\b/.exec(text);
  if (!m) return null;
  const lot = (await data.getZoneLots(z.id)).find((l) => normalize(l.num) === m[1]);
  if (!lot) return { text: `Je ne trouve pas de lot n° ${m[1]} dans la zone ${zoneLabel(z)} (données locales).`, blocks: [] };
  return describeLot(z, lot);
}

function describeLot(z: ZoneSummary, lot: Lot): ChatAnswer {
  const name = lot.num ? `Le lot ${lot.num}` : "Ce lot (sans numéro)";
  const surface =
    lot.surface != null
      ? `${name} de la zone ${zoneLabel(z)} a une surface de ${formatNumber(lot.surface)} m².`
      : `${name} de la zone ${zoneLabel(z)} n'a pas de surface renseignée.`;
  const status = lot.status ? ` Il est ${STATUS_FR[lot.status]} ${RULE_NOTE}.` : " Son statut n'est pas renseigné.";
  return {
    text: `${surface}${status}\n\nSon prix ne figure pas dans les données de démonstration.`,
    blocks: [{ type: "lot", zone: toZoneCard(z, null), lot: toLotCard(lot) }],
  };
}

async function answerSelectedLot(ctx: ChatContext): Promise<ChatAnswer | null> {
  const z = await findZoneById(ctx.zoneId);
  if (!z) return null;
  if (ctx.lotId == null) {
    return {
      text: `La zone ${zoneLabel(z)} est sélectionnée, mais aucun lot. Cliquez sur un lot de la carte, puis reposez votre question.`,
      blocks: [],
    };
  }
  const lot = (await data.getZoneLots(z.id)).find((l) => String(l.id) === String(ctx.lotId));
  if (!lot) return null;
  return describeLot(z, lot);
}

const HELP_TEXT =
  "Je suis Dalila, l'assistante de l'Agence Foncière Industrielle (AFI). Dans cette démonstration, je peux :\n" +
  "• vous montrer les zones industrielles présentes sur la carte ;\n" +
  "• localiser une zone par son nom (par exemple « Ben Arous » ou « Mghira ») ;\n" +
  "• afficher les lots tracés d'une zone et la surface d'un lot quand elle est connue ;\n" +
  "• répondre sur la zone ou le lot que vous sélectionnez sur la carte.\n\n" +
  "En mode démonstration, je réponds à partir des données locales de l'AFI, sans intelligence artificielle.";

const NOT_IN_DEMO =
  "Les prix par lot ne figurent pas dans les données de démonstration. Sélectionnez un lot sur la carte pour voir son statut, " +
  "et contactez l'AFI pour une confirmation.";

/** Price question about one zone: the published price per m² when afi.sql has one, never availability. */
function priceNote(z: ZoneSummary, text: string): string {
  const asksPrice = hasAny(text, ["prix", "tarif", "cout", "combien coute", "dinar", "dt"]);
  if (!asksPrice) return NOT_IN_DEMO;
  if (z.price_m2 == null) return `Aucun prix n'est publié pour ${zoneLabel(z)} dans la base AFI. Contactez l'AFI pour le connaître.`;
  return (
    `Prix unitaire publié par l'AFI pour ${zoneLabel(z)} : ${formatNumber(z.price_m2)} DT/m² (donnée « prixunitaire » de la base AFI). ` +
    "Pour un prix définitif, contactez l'AFI."
  );
}

// ---------- entry point ----------
export async function answer(message: string, ctx: ChatContext): Promise<ChatAnswer> {
  const text = normalize(message);
  const arabic = hasArabicScript(message);
  const asksLots = hasAny(text, W.lots);
  const asksUnknown = hasAny(text, W.unknownFacts) && !hasAny(text, ["zones disponibles", "quelles zones"]);

  // 1. A zone is named in the message
  const found = text ? await findZones(text) : [];
  if (found.length > 0) {
    if (asksLots) return (await answerNamedLot(found[0], text)) ?? answerLots(found[0]);
    if (found.length === 1) return answerZone(found[0], asksUnknown ? priceNote(found[0], text) : undefined);
    return answerZoneList(found, `J'ai trouvé ${found.length} zones qui correspondent à votre recherche :`);
  }

  // 2. Contact (validated AFI answer)
  if (hasAny(text, W.contact)) {
    const k = await knowledge(3);
    if (k) return { text: k.reponse, blocks: [{ type: "source", label: `Réponse validée par l'AFI (base de connaissances n° ${k.id})` }] };
  }

  // 3. Availability of the selected lot: its status from the local data
  if (ctx.lotId != null && hasAny(text, ["disponible", "disponibilite", "libre", "statut", "etat", "vendu", "reserve"])) {
    const a = await answerSelectedLot(ctx);
    if (a) return a;
  }

  // 3b. Price / other unknown facts
  if (asksUnknown && !hasAny(text, W.zones)) {
    const k = await knowledge(3);
    return {
      text: NOT_IN_DEMO + (k ? `\n\n${k.reponse}` : ""),
      blocks: k ? [{ type: "source", label: `Contact : réponse validée par l'AFI (base de connaissances n° ${k.id})` }] : [],
    };
  }

  // 4. Selected lot / surface
  if (hasAny(text, W.lotSelected) && !hasAny(text, ["lots"])) {
    const a = await answerSelectedLot(ctx);
    if (a) return a;
    return {
      text: "Aucun lot n'est sélectionné. Choisissez une zone sur la carte, cliquez sur un lot, puis demandez-moi sa surface.",
      blocks: [{ type: "suggestions", items: await exampleSuggestions(["lots"]) }],
    };
  }

  // 5. Lots of a zone
  if (asksLots) {
    const z = await findZoneById(ctx.zoneId);
    if (z) return answerLots(z);
    return {
      text: "De quelle zone voulez-vous voir les lots ? Donnez-moi son nom ou sélectionnez-la sur la carte.",
      blocks: [{ type: "suggestions", items: await exampleSuggestions(["lots", "lots2"]) }],
    };
  }

  // 6. Search without a known zone name
  if (hasAny(text, W.search)) {
    return {
      text:
        "Je n'ai pas reconnu de nom de zone dans votre message. Indiquez-moi le nom de la zone ou de la ville (par exemple « Ben Arous », « Sousse » ou « Mghira »), " +
        "ou cliquez sur un point de la carte.",
      blocks: [{ type: "suggestions", items: await exampleSuggestions(["zone", "zones"]) }],
    };
  }

  // 7. List of zones
  if (hasAny(text, W.zones) && (hasAny(text, W.list) || text.split(" ").length <= 3)) {
    const all = await zones();
    const withShapes = await data.getZoneIdsWithLots();
    const featured = all.filter((z) => withShapes.includes(String(z.id)));
    return answerZoneList(
      featured,
      `La carte affiche ${formatNumber(all.length)} zones industrielles de l'AFI, dont ${formatNumber(featured.length)} avec des lots tracés. ` +
        `En voici quelques-unes ; vous pouvez aussi cliquer sur un point de la carte.\n\n` +
        "La disponibilité des terrains n'est pas indiquée dans les données de démonstration.",
    );
  }

  // 8. Selected zone
  if (hasAny(text, W.zoneSelected)) {
    const z = await findZoneById(ctx.zoneId);
    if (z) return answerZone(z);
    return { text: "Aucune zone n'est sélectionnée. Cliquez sur un point de la carte ou donnez-moi le nom d'une zone.", blocks: [] };
  }

  // 9. About AFI (validated AFI answer)
  if (hasAny(text, W.afi)) {
    const k = await knowledge(4);
    if (k) return { text: k.reponse, blocks: [{ type: "source", label: `Réponse validée par l'AFI (base de connaissances n° ${k.id})` }] };
  }

  // 10. Help / who is Dalila
  if (hasAny(text, W.dalila)) {
    return { text: HELP_TEXT, blocks: [{ type: "suggestions", items: await exampleSuggestions(["zones", "zone", "lots"]) }] };
  }

  // 11. Greeting / thanks
  if (hasAny(text, W.greeting)) {
    return {
      text: "Bonjour ! Je suis Dalila, l'assistante de l'AFI. Je peux vous aider à explorer les zones industrielles et leurs lots sur la carte.",
      blocks: [{ type: "suggestions", items: await exampleSuggestions(["zones", "zone", "help"]) }],
    };
  }
  if (hasAny(text, W.thanks)) {
    return { text: "Avec plaisir ! N'hésitez pas si vous avez une autre question sur les zones de l'AFI.", blocks: [] };
  }

  // 12. Not understood
  return {
    text:
      (arabic
        ? "En mode démonstration, je comprends surtout les questions en français et les noms de zones. "
        : "Je n'ai pas compris votre demande. ") +
      "Je peux vous montrer les zones industrielles, localiser une zone par son nom et afficher ses lots. Essayez par exemple :",
    blocks: [{ type: "suggestions", items: await exampleSuggestions(["zones", "zone", "lots", "help"]) }],
  };
}

// ---------- suggestions (built from real zone names) ----------
type SuggestionKind = "zones" | "zone" | "lots" | "lots2" | "help" | "afi";

async function exampleZones(): Promise<ZoneSummary[]> {
  const all = await zones();
  const withShapes = await data.getZoneIdsWithLots();
  const candidates = all.filter((z) => withShapes.includes(String(z.id)));
  const preferred = candidates.find((z) => normalize(z.name_fr) === PREFERRED_EXAMPLE_ZONE);
  return preferred ? [preferred, ...candidates.filter((z) => z !== preferred)] : candidates;
}

async function exampleSuggestions(kinds: SuggestionKind[]): Promise<string[]> {
  const ex = await exampleZones();
  const title = (z?: ZoneSummary) => (z ? z.name_fr.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : "");
  const out: string[] = [];
  for (const k of kinds) {
    if (k === "zones") out.push("Quelles zones sont disponibles ?");
    if (k === "zone" && ex[0]) out.push(`Je cherche un terrain à ${title(ex[0])}`);
    if (k === "lots" && ex[0]) out.push(`Afficher les lots de ${title(ex[0])}`);
    if (k === "lots2" && ex[1]) out.push(`Afficher les lots de ${title(ex[1])}`);
    if (k === "help") out.push("Comment utiliser Dalila ?");
    if (k === "afi") out.push("Qu'est-ce que l'AFI ?");
  }
  return out;
}

export function initialSuggestions(): Promise<string[]> {
  return exampleSuggestions(["zones", "zone", "lots", "afi", "help"]);
}
