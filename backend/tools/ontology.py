"""Ontology (ontology/dalila.ttl, rdflib): find_concepts, describe, SPARQL.

BF17: "terrain", "plot", "أرض", "9at3a" -> the same concept (dal:Lot). Matching is on the SKOS labels
(8 languages + arabizi), after the same normalisation for labels and message (accents, Arabic letter forms,
Arabic prefixes like ال/و/ب, a few Latin plural/Turkish suffixes). Places (governorates, zones) are in the graph
for SPARQL, but matching them is left to agent/places.py.
"""
import logging
import re
import threading
import unicodedata
from functools import lru_cache
from typing import Optional

from rdflib import Graph, Namespace, URIRef
from rdflib.namespace import RDF, RDFS, SKOS

from app.config import REPO_ROOT

log = logging.getLogger(__name__)
DAL = Namespace("https://afi.nat.tn/ontology/dalila#")
FILES = (REPO_ROOT / "ontology" / "dalila.ttl", REPO_ROOT / "ontology" / "core.ttl")

FAMILIES = {  # class -> family name (spec IV.5)
    DAL.Lieu: "Lieu", DAL.Gouvernorat: "Lieu", DAL.ZoneIndustrielle: "Lieu", DAL.Lot: "Lot", DAL.StatutLot: "Lot",
    DAL.Secteur: "Secteur", DAL.Commodite: "Commodité", DAL.Demarche: "Démarche", DAL.Incitation: "Incitation",
    DAL.Organisme: "Organisme", DAL.Projet: "Projet", DAL.ServiceAFI: "Service AFI",
}
_NOT_MATCHED = {DAL.Gouvernorat, DAL.ZoneIndustrielle, DAL.Lieu}  # places.py does places
_SUFFIXES = ("s", "es", "e", "en", "n", "er", "x", "ı", "i", "sı", "si", "lar", "ler", "ları", "leri",
             "da", "de", "ta", "te", "nda", "nde", "yı", "yi")
_AR_PREFIXES = ("وال", "بال", "فال", "كال", "لل", "ال")
_AR_DIACRITICS = re.compile(r"[ً-ْـ]")


def _norm_token(tok: str) -> str:
    if re.search(r"[؀-ۿ]", tok):
        tok = _AR_DIACRITICS.sub("", tok)
        tok = tok.translate(str.maketrans("أإآىة", "ااايه"))
        for p in _AR_PREFIXES:
            if tok.startswith(p) and len(tok) - len(p) >= 2:
                return tok[len(p):]
        if tok[0] in "وبلف" and len(tok) >= 5:  # و/ب/ل/ف + word (keep short words whole)
            return tok[1:]
        return tok
    tok = unicodedata.normalize("NFD", tok.lower())
    return "".join(c for c in tok if unicodedata.category(c) != "Mn")


def tokens(text: str) -> list[str]:
    """Words with digits kept (arabizi: 9at3a, 7out). Apostrophes split (Choutrana'da -> choutrana, da)."""
    return [_norm_token(t) for t in re.findall(r"[\w؀-ۿ]+", text.lower()) if t]


def _tok_match(label_tok: str, msg_tok: str) -> bool:
    if label_tok == msg_tok or (len(label_tok) == 3 and msg_tok == label_tok + "s"):  # lot -> lots
        return True
    if len(label_tok) >= 4 and msg_tok.startswith(label_tok):
        return msg_tok[len(label_tok):] in _SUFFIXES
    return False


class _Onto:
    def __init__(self) -> None:
        path = next((p for p in FILES if p.is_file()), None)
        self.graph = Graph()
        if path:
            self.graph.parse(path)
        self.path = path
        self.labels: list[tuple[list[str], URIRef]] = []  # (label tokens, concept), longest first
        for prop in (SKOS.prefLabel, SKOS.altLabel):
            for s, _, label in self.graph.triples((None, prop, None)):
                if not isinstance(s, URIRef) or self.family_class(s) in _NOT_MATCHED or s in _NOT_MATCHED:
                    continue
                toks = tokens(str(label))
                if toks:
                    self.labels.append((toks, s))
        self.labels.sort(key=lambda x: -len(x[0]))

    def family_class(self, s: URIRef) -> Optional[URIRef]:
        if s in FAMILIES:  # a class itself (e.g. dal:Lot)
            return s
        for t in self.graph.objects(s, RDF.type):
            if t in FAMILIES:
                return t
        return None

    def find(self, text: str) -> list[URIRef]:
        msg = tokens(text)
        found: list[URIRef] = []
        used: set[int] = set()
        for toks, concept in self.labels:
            n = len(toks)
            for i in range(len(msg) - n + 1):
                if used & set(range(i, i + n)):
                    continue
                if all(_tok_match(toks[k], msg[i + k]) for k in range(n)):
                    used |= set(range(i, i + n))
                    if concept not in found:
                        found.append(concept)
                    break
        return found


_onto: Optional[_Onto] = None
_lock = threading.Lock()


def onto() -> _Onto:
    global _onto
    if _onto is None:
        with _lock:
            if _onto is None:
                _onto = _Onto()
                log.info("ontology loaded: %s, %d triples, %d labels", _onto.path, len(_onto.graph), len(_onto.labels))
    return _onto


def _label(s: URIRef, lang: str = "fr") -> str:
    g = onto().graph
    labels = list(g.objects(s, SKOS.prefLabel))
    for l in labels:
        if getattr(l, "language", None) == lang:
            return str(l)
    return str(labels[0]) if labels else s.split("#")[-1]


def _ints(s: URIRef, prop: URIRef) -> list[int]:
    return sorted(int(v) for v in onto().graph.objects(s, prop))


def describe(concept: URIRef) -> dict:
    """Compact facts for the agent. Prices / availability are NOT here: they come from the DB tools."""
    g = onto().graph
    fam = onto().family_class(concept)
    out: dict = {"concept": concept.split("#")[-1], "family": FAMILIES.get(fam, ""), "label": _label(concept)}
    definition = g.value(concept, SKOS.definition)
    if definition:
        out["definition"] = str(definition)
    orgs = [{"name": _label(o), "site": str(g.value(o, DAL.siteWeb) or "")}
            for o in g.objects(concept, DAL.organismeCompetent)]
    if orgs:
        out["bodies"] = orgs
    needs = [{"amenity": _label(c), "com_id": int(g.value(c, DAL.comId))} for c in g.objects(concept, DAL.necessite)]
    if needs:
        out["useful_amenities"] = needs
    why = g.value(concept, DAL.pourquoi)
    if why:
        out["why"] = str(why)
    if fam == DAL.Organisme and g.value(concept, DAL.siteWeb):
        out["site"] = str(g.value(concept, DAL.siteWeb))
    knowledge = _ints(concept, DAL.connaissanceId)
    if knowledge:
        out["validated_answer_ids"] = knowledge
    tool = g.value(concept, DAL.outil)
    if tool:
        out["tool"] = str(tool)
    return out


def find_concepts(text: str, limit: int = 4) -> list[dict]:
    try:
        return [describe(c) for c in onto().find(text)[:limit]]
    except Exception:
        log.exception("find_concepts failed")
        return []


def concept_hints(text: str) -> str:
    """One short line for the system prompt (no LLM call). Empty if nothing matches."""
    try:
        concepts = onto().find(text)[:4]
    except Exception:
        log.exception("concept_hints failed")
        return ""
    if not concepts:
        return ""
    parts = []
    for c in concepts:
        fam = FAMILIES.get(onto().family_class(c), "")
        parts.append(f"{_label(c)} ({fam})")
    return "Ontology concepts in the user's message: " + "; ".join(parts)


def sparql(query: str) -> list[dict]:
    """Run a SELECT query (prefixes dal, skos, rdfs, rdf are bound). Returns rows as dicts of strings."""
    result = onto().graph.query(query, initNs={"dal": DAL, "skos": SKOS, "rdfs": RDFS, "rdf": RDF})
    return [{str(k): str(v) for k, v in row.asdict().items()} for row in result]


@lru_cache(maxsize=1)
def family_counts() -> dict[str, int]:
    """Instances per family (BNF19: one SPARQL test query per family)."""
    rows = sparql("""SELECT ?cls (COUNT(DISTINCT ?x) AS ?n) WHERE { ?x rdf:type ?cls } GROUP BY ?cls""")
    counts: dict[str, int] = {}
    for r in rows:
        fam = FAMILIES.get(URIRef(r["cls"]))
        if fam:
            counts[fam] = counts.get(fam, 0) + int(r["n"])
    return counts
