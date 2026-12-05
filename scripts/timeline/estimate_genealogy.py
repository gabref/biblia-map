#!/usr/bin/env python3
"""Estimate when people known only from genealogies lived.

A person with no `born`, `died` or period is placed in time by counting generations from the
nearest dated relatives along `parents` (up and down), with a generation length measured on the
parent-child pairs already dated in the data. Each estimate is written as one low-confidence
period whose `notes` start with "Estimated:" and show the arithmetic. The method is explained for
readers in docs/timeline/estimates.md.

Dry run by default; `--write` edits the TOML files as text (one period block appended to the
person's section), so the rest of each file is left exactly as it was.

Standard library only (Python 3.11+ for tomllib).
"""
from __future__ import annotations

import argparse
import heapq
import math
import re
import statistics
import sys
import tomllib
from dataclasses import dataclass, field
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA = REPO_ROOT / "data" / "timeline"

ESTIMATE_PREFIX = "Estimated:"
MIN_PAIRS = 5
MIN_FLORUIT_GAP = 10  # floruit pairs closer than this are not counted (see collect_pairs)
MAX_ANCHOR_WIDTH = 20  # a reference known within this many years makes a precise anchor
CREATION = -4025  # 4026 BCE, the earliest year the validator accepts without a warning
LABEL_EN = "Estimated lifetime from the genealogy"
LABEL_IT = "Epoca stimata dalla genealogia"

# Eras, by the parent's reference year (astronomical: 2370 BCE = -2369, 1700 BCE = -1699).
FLOOD = -2369
JOSEPH = -1699
ERAS = ("pre-flood", "flood-to-joseph", "after-1700")
ERA_LABELS = {
    "pre-flood": "before the Flood (parents before 2370 BCE)",
    "flood-to-joseph": "Flood to Joseph (parents 2370-1700 BCE)",
    "after-1700": "after 1700 BCE",
}
NEIGHBOURS = {  # the nearest era to fall back on
    "pre-flood": ("flood-to-joseph",),
    "flood-to-joseph": ("pre-flood", "after-1700"),
    "after-1700": ("flood-to-joseph",),
}
MEASURES = ("birth", "floruit")
MEASURE_LABELS = {
    "birth": "birth gaps (parent's birth to child's birth; both known within 10 years)",
    "floruit": "floruit gaps (parent's first period start to child's; both starts known within 10 years; "
               "gaps under 10 years and pairs with the same start year left out)",
}
MEASURE_SHORT = {"birth": "from birth to birth", "floruit": "from first period to first period"}

# --------------------------------------------------------------------------------------------
# Dates (docs/timeline/data-model.md §3)
# --------------------------------------------------------------------------------------------

BCE_ERAS = {"bce", "bc", "aev", "ac"}
CE_ERAS = {"ce", "ad", "ev", "dc"}

QUALIFIERS = [  # longest first, so "ca." is not read as "c."
    ("circa", "circa"),
    ("ca.", "circa"),
    ("c.", "circa"),
    ("~", "circa"),
    ("prima del", "before"),
    ("before", "before"),
    ("b.", "before"),
    ("dopo il", "after"),
    ("after", "after"),
    ("a.", "after"),
]

YEAR_RE = re.compile(r"^(?P<num>\d+)\s*(?P<era>[A-Za-z.\s]*)$")
SPAN_SPLIT_RE = re.compile(r"\s*(?:-|–|—|\bto\b)\s*")
BETWEEN_RE = re.compile(r"^between\s+(?P<a>.+?)\s+and\s+(?P<b>.+)$", re.IGNORECASE)


class DateError(ValueError):
    pass


@dataclass(frozen=True)
class Point:
    """One moment: lo..hi in astronomical years; None is an open bound."""

    lo: int | None
    hi: int | None
    qualifier: str = "exact"

    def mid(self) -> float:
        """Midpoint; an open bound (`before X`, `after X`) uses X."""
        if self.lo is not None and self.hi is not None:
            return (self.lo + self.hi) / 2
        if self.lo is not None:
            return float(self.lo)
        if self.hi is not None:
            return float(self.hi)
        raise DateError("a date with no bound at all")

    def width(self) -> int | None:
        if self.lo is None or self.hi is None:
            return None
        return self.hi - self.lo


@dataclass(frozen=True)
class When:
    """An instant or window (`start is end`), or a span from `start` to `end` (either open)."""

    start: Point | None
    end: Point | None
    is_span: bool

    def start_ref(self) -> float:
        """Reference for the start: the start's midpoint, or the end's if the start is open."""
        if self.start is not None:
            return self.start.mid()
        if self.end is not None:
            return self.end.mid()
        raise DateError("a span with no ends")

    def end_ref(self) -> float:
        if self.end is not None:
            return self.end.mid()
        return self.start_ref()


def era_of(token: str) -> str | None:
    norm = token.replace(".", "").replace(" ", "").lower()
    if not norm:
        return None
    if norm in BCE_ERAS:
        return "bce"
    if norm in CE_ERAS:
        return "ce"
    raise DateError(f"unknown era {token!r}")


def to_astro(num: int, era: str) -> int:
    if num == 0:
        raise DateError("there is no year 0")
    return 1 - num if era == "bce" else num


def split_year(text: str) -> tuple[int, str | None]:
    """'607 BCE' -> (607, 'bce'); '647' -> (647, None)."""
    m = YEAR_RE.match(text.strip())
    if not m:
        raise DateError(f"not a year: {text!r}")
    return int(m.group("num")), era_of(m.group("era"))


def strip_qualifier(text: str) -> tuple[str, str]:
    s = text.strip()
    low = s.lower()
    for prefix, qual in QUALIFIERS:
        if low.startswith(prefix):
            rest = s[len(prefix):]
            # a word qualifier needs a space after it ("before 1000"), a dotted one may not
            if prefix[-1].isalpha() and rest and not rest[0].isspace():
                continue
            return rest.strip(), qual
    return s, "exact"


def parse_point(text: str, borrow_era: str | None = None) -> tuple[Point, str]:
    """One year with an optional qualifier. Returns the point and the era it used."""
    m = BETWEEN_RE.match(text.strip())
    if m:
        return parse_between([m.group("a"), m.group("b")]), "?"
    rest, qual = strip_qualifier(text)
    num, era = split_year(rest)
    era = era or borrow_era
    if era is None:
        raise DateError(f"year without era: {text!r}")
    y = to_astro(num, era)
    if qual == "before":
        return Point(None, y, qual), era
    if qual == "after":
        return Point(y, None, qual), era
    return Point(y, y, qual), era


def era_in(text: str) -> str | None:
    rest, _ = strip_qualifier(text)
    try:
        return split_year(rest)[1]
    except DateError:
        return None


def parse_between(items: list) -> Point:
    if len(items) != 2:
        raise DateError(f"between needs two years: {items!r}")
    a, b = (str(x) for x in items)
    era_b = era_in(b)
    pa, _ = parse_point(a, borrow_era=era_b)
    pb, _ = parse_point(b)
    lo, hi = pa.mid(), pb.mid()
    if lo > hi:
        raise DateError(f"window runs backwards: {items!r}")
    return Point(int(lo), int(hi), "between")


def parse_when(value) -> When:
    """Parse any date value of the data model: string or table form."""
    if isinstance(value, str):
        return parse_when_str(value)
    if isinstance(value, dict):
        if "year" in value:
            return parse_when_str(str(value["year"]))
        if "between" in value:
            p = parse_between(value["between"])
            return When(p, p, False)
        if "from" in value or "to" in value:
            start = point_of(value.get("from"))
            end = point_of(value.get("to"))
            return When(start, end, True)
    raise DateError(f"not a date: {value!r}")


def point_of(value) -> Point | None:
    if value is None:
        return None
    w = parse_when(value)
    if w.is_span:
        raise DateError(f"a span inside from/to: {value!r}")
    return w.start


def parse_when_str(text: str) -> When:
    s = text.strip()
    if BETWEEN_RE.match(s):
        p, _ = parse_point(s)
        return When(p, p, False)
    parts = SPAN_SPLIT_RE.split(s, maxsplit=1)
    if len(parts) == 2 and parts[0] and parts[1]:
        end, era_end = parse_point(parts[1])
        start, _ = parse_point(parts[0], borrow_era=era_end)
        return When(start, end, True)
    p, _ = parse_point(s)
    return When(p, p, False)


def fmt_year(astro: int) -> str:
    return f"{1 - astro} BCE" if astro <= 0 else f"{astro} CE"


def round_half_up(x: float) -> int:
    return math.floor(x + 0.5)


def round_outward(astro: int, earlier: bool) -> int:
    """Round a year to a multiple of 5 as written (BCE/CE), moving earlier or later."""
    if astro <= 0:
        n = 1 - astro  # BCE number
        n = math.ceil(n / 5) * 5 if earlier else math.floor(n / 5) * 5
        if n == 0:  # "0 BCE" does not exist: the next multiple of 5 later is 5 CE
            return 5
        return 1 - n
    n = astro
    n = math.floor(n / 5) * 5 if earlier else math.ceil(n / 5) * 5
    if n == 0:  # "0 CE": the next multiple of 5 earlier is 5 BCE
        return -4
    return n


# --------------------------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------------------------


@dataclass
class Person:
    id: str
    file: Path
    index: int  # position among the [[people]] of its file
    raw: dict
    parents: list[str] = field(default_factory=list)
    ancestors: list[str] = field(default_factory=list)
    children: list[str] = field(default_factory=list)
    descendants: list[str] = field(default_factory=list)  # reverse of `ancestors`
    born: Point | None = None
    periods: list[When] = field(default_factory=list)  # real periods (not estimates)
    estimated: bool = False  # has an `Estimated:` period
    has_died: bool = False
    writer: bool = False  # named as a writer of a Bible book
    first_start: Point | None = None  # start of the earliest real period (None: open start)
    floruit: float | None = None  # reference of that start (an open start uses the end)
    ref: int | None = None
    ref_from: str | None = None  # "born" | "first period"
    ref_lo: int | None = None  # how far the reference itself may run (None: open)
    ref_hi: int | None = None
    errors: list[str] = field(default_factory=list)

    @property
    def placed(self) -> bool:
        return self.born is not None or self.has_died or bool(self.periods) or self.writer

    @property
    def precise_ref(self) -> bool:
        """The reference year is known within MAX_ANCHOR_WIDTH years (a precise anchor)."""
        return (self.ref is not None and self.ref_lo is not None and self.ref_hi is not None
                and self.ref_hi - self.ref_lo <= MAX_ANCHOR_WIDTH)

    def ref_range(self) -> tuple[int, int]:
        """The reference as a range: the midpoint for a precise anchor, else its own lo/hi."""
        if self.precise_ref:
            return self.ref, self.ref
        lo = self.ref_lo if self.ref_lo is not None else self.ref
        hi = self.ref_hi if self.ref_hi is not None else self.ref
        return lo, hi

    @property
    def passable(self) -> bool:
        """Dated only by a before/after birth: the walk goes through, counting the generation."""
        return (self.born is not None and self.ref is None and not self.has_died
                and not self.periods and not self.writer)


def as_list(v) -> list:
    if v is None:
        return []
    return v if isinstance(v, list) else [v]


def link_ids(v) -> list[str]:
    out = []
    for item in as_list(v):
        if isinstance(item, str):
            out.append(item)
        elif isinstance(item, dict) and isinstance(item.get("person"), str):
            out.append(item["person"])
    return out


def writer_ids(node) -> list[str]:
    """Every person named in a `writers` list anywhere in a writing file."""
    out = []
    if isinstance(node, dict):
        for k, v in node.items():
            if k == "writers":
                out += link_ids(v)
            else:
                out += writer_ids(v)
    elif isinstance(node, list):
        for v in node:
            out += writer_ids(v)
    return out


def is_estimate(period: dict) -> bool:
    notes = period.get("notes")
    return isinstance(notes, str) and notes.startswith(ESTIMATE_PREFIX)


@dataclass
class Data:
    people: dict[str, Person]
    place_region: dict[str, object]
    files: dict[Path, str]  # original text of each people file


def load(data_dir: Path) -> Data:
    place_region: dict[str, object] = {}
    for path in sorted((data_dir / "places").glob("**/*.toml")):
        doc = tomllib.loads(path.read_text(encoding="utf-8"))
        for pl in doc.get("places", []):
            if "id" in pl and "region" in pl:
                place_region[pl["id"]] = pl["region"]

    people: dict[str, Person] = {}
    files: dict[Path, str] = {}
    for path in sorted((data_dir / "people").glob("**/*.toml")):
        text = path.read_text(encoding="utf-8")
        files[path] = text
        doc = tomllib.loads(text)
        for i, raw in enumerate(doc.get("people", [])):
            p = Person(id=raw["id"], file=path, index=i, raw=raw)
            p.parents = link_ids(raw.get("parents"))
            p.ancestors = link_ids(raw.get("ancestors"))
            fill_dates(p)
            people[p.id] = p

    # A writer of a Bible book is placed through the writing (data-model.md, People): never
    # estimated, but not an anchor either (a writing date is neither a birth nor a floruit start).
    for path in sorted((data_dir / "writings").glob("**/*.toml")):
        for wid in writer_ids(tomllib.loads(path.read_text(encoding="utf-8"))):
            if wid in people:
                people[wid].writer = True

    for p in people.values():
        for pid in p.parents:
            if pid in people:
                people[pid].children.append(p.id)
        for aid in p.ancestors:
            if aid in people:
                people[aid].descendants.append(p.id)
    return Data(people, place_region, files)


def fill_dates(p: Person) -> None:
    raw = p.raw
    if "born" in raw:
        try:
            p.born = parse_when(raw["born"]).start
        except DateError as e:
            p.errors.append(f"born: {e}")
    p.has_died = "died" in raw
    for period in as_list(raw.get("periods")):
        if not isinstance(period, dict):
            continue
        if is_estimate(period):
            p.estimated = True
            continue
        try:
            p.periods.append(parse_when(period["when"]))
        except (DateError, KeyError) as e:
            p.errors.append(f"period: {e}")
    if p.periods:
        first = min(p.periods, key=lambda w: w.start_ref())
        p.first_start, p.floruit = first.start, first.start_ref()
    # A birth is a reference only when it is closed (a year, `c.`, a window); "before X" or
    # "after X" is only a bound, so the person's floruit is used instead, if there is one.
    if p.born is not None and p.born.lo is not None and p.born.hi is not None:
        p.ref, p.ref_from = round_half_up(p.born.mid()), "born"
        p.ref_lo, p.ref_hi = p.born.lo, p.born.hi
    elif p.floruit is not None:
        p.ref, p.ref_from = round_half_up(p.floruit), "first period"
        if p.first_start is not None:  # an open start ({ to = X }) leaves both None: imprecise
            p.ref_lo, p.ref_hi = p.first_start.lo, p.first_start.hi


def anchor_measure(p: Person) -> str:
    return "birth" if p.ref_from == "born" else "floruit"


# --------------------------------------------------------------------------------------------
# Generation length
# --------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Pair:
    """One parent's gap to its dated children: the median when there are several."""

    measure: str  # birth | floruit
    era: str
    parent: str
    parent_ref: int  # the parent's reference year (decides the era)
    children: tuple[tuple[str, float], ...]  # (child id, gap in years)
    age: float  # median gap


def era_of_year(astro: float) -> str:
    if astro < FLOOD:
        return "pre-flood"
    if astro <= JOSEPH:
        return "flood-to-joseph"
    return "after-1700"


def precise(pt: Point | None) -> bool:
    """A single year (also `c.`) or a window of at most 10 years."""
    w = pt.width() if pt is not None else None
    return w is not None and w <= 10


def collect_pairs(people: dict[str, Person]) -> list[Pair]:
    gaps: dict[tuple[str, str], list[tuple[str, float]]] = {}
    for child in people.values():
        for pid in child.parents:
            parent = people.get(pid)
            if parent is None or parent.ref is None:
                continue
            if precise(child.born) and precise(parent.born):
                gaps.setdefault(("birth", pid), []).append((child.id, child.born.mid() - parent.born.mid()))
            if precise(child.first_start) and precise(parent.first_start):
                gap = child.first_start.mid() - parent.first_start.mid()
                # Same start year: the child was given the parent's scene (a queen mother, a
                # household), not a floruit of its own. A gap under 10 years is no generation.
                same_start = (child.first_start.lo, child.first_start.hi) == (parent.first_start.lo, parent.first_start.hi)
                if not same_start and gap >= MIN_FLORUIT_GAP:
                    gaps.setdefault(("floruit", pid), []).append((child.id, gap))
    pairs = []
    for (measure_, pid), kids in gaps.items():
        parent = people[pid]
        kids.sort()
        pairs.append(Pair(measure_, era_of_year(parent.ref), pid, parent.ref, tuple(kids),
                          statistics.median(g for _, g in kids)))
    pairs.sort(key=lambda x: (MEASURES.index(x.measure), x.parent_ref, x.parent))
    return pairs


def percentile(values: list[float], q: float) -> float:
    """Linear interpolation between closest ranks (numpy's default)."""
    xs = sorted(values)
    if not xs:
        raise ValueError("no values")
    pos = (len(xs) - 1) * q
    lo = math.floor(pos)
    hi = min(lo + 1, len(xs) - 1)
    return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo)


@dataclass(frozen=True)
class GenLength:
    measure: str  # the measure the anchor needs
    era: str  # the era the anchor is in
    n: int  # pairs (one per parent) the range was measured on
    gmin: int | None = None
    gmax: int | None = None
    source_era: str | None = None  # where the pairs come from (differs after a fallback)
    source_measure: str | None = None
    own_n: int = 0  # pairs of the anchor's own measure and era

    @property
    def usable(self) -> bool:
        return self.gmin is not None

    @property
    def borrowed(self) -> bool:
        return (self.source_era, self.source_measure) != (self.era, self.measure)

    def describe(self) -> str:
        text = (f"{self.gmin}-{self.gmax} years a generation ({MEASURE_SHORT[self.source_measure]}, measured "
                f"on {self.n} parent-child pairs in the data, one per parent, {ERA_LABELS[self.source_era]}")
        if self.borrowed:
            text += (f", used because {self.measure} gaps {ERA_LABELS[self.era]} have only {self.own_n} "
                     f"pair{'' if self.own_n == 1 else 's'}")
        return text + ")"


def measure(pairs: list[Pair]) -> tuple[dict[tuple[str, str], GenLength], list[str]]:
    """gmin-gmax per (measure, era): 10th-90th percentile of the per-parent gaps.

    With fewer than MIN_PAIRS pairs, borrow first the other measure of the same era, then the
    same measure of the nearest era (the neighbour with more pairs). One step only.
    """
    ages = {(m, e): [x.age for x in pairs if x.measure == m and x.era == e] for m in MEASURES for e in ERAS}
    out: dict[tuple[str, str], GenLength] = {}
    messages = []
    for m in MEASURES:
        other = next(x for x in MEASURES if x != m)
        for e in ERAS:
            own = ages[(m, e)]
            candidates = [(m, e), (other, e)]
            candidates.append((m, max(NEIGHBOURS[e], key=lambda x: (len(ages[(m, x)]), NEIGHBOURS[e].index(x)))))
            src = next((c for c in candidates if len(ages[c]) >= MIN_PAIRS), None)
            if src is None:
                out[(m, e)] = GenLength(m, e, len(own), own_n=len(own))
                messages.append(f"{m} / {ERA_LABELS[e]}: {len(own)} pairs, and too few in "
                                + " and ".join(f"{sm} / {ERA_LABELS[se]} ({len(ages[(sm, se)])})"
                                               for sm, se in candidates[1:])
                                + f": fewer than {MIN_PAIRS}, so estimates that need it are listed, not written")
                continue
            xs = ages[src]
            out[(m, e)] = GenLength(m, e, len(xs), round_half_up(percentile(xs, 0.1)),
                                    round_half_up(percentile(xs, 0.9)), src[1], src[0], len(own))
            if src != (m, e):
                messages.append(f"{m} / {ERA_LABELS[e]}: only {len(own)} pairs, using the {src[0]} range "
                                f"of {ERA_LABELS[src[1]]} ({len(xs)} pairs)")
    return out, messages


# --------------------------------------------------------------------------------------------
# Walking the family graph
# --------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Hit:
    anchor: str
    gens: int  # generations; an `ancestors` link counts 2 (its minimum)
    via_ancestors: bool  # True: an `ancestors` link is on the way, so only a bound
    precise: bool = True  # the anchor's reference is known within MAX_ANCHOR_WIDTH years


def walk(people: dict[str, Person], start: str, up: bool) -> list[Hit]:
    """Nearest placed relatives above (up) or below.

    The walk goes through unplaced people and through people dated only by a before/after birth
    (they count as a generation but are not anchors); it stops at every other placed person.
    """
    heap: list[tuple[int, bool, str]] = [(0, False, start)]
    seen: set[tuple[str, bool]] = set()
    hits: dict[tuple[str, bool], Hit] = {}
    while heap:
        dist, flag, pid = heapq.heappop(heap)
        if (pid, flag) in seen:
            continue
        seen.add((pid, flag))
        p = people[pid]
        if pid != start and p.placed:
            if p.ref is not None:
                hits.setdefault((pid, flag), Hit(pid, dist, flag, p.precise_ref))
                if p.precise_ref:
                    continue
                # an imprecise anchor is kept in reserve, and the walk goes on through it
            elif not p.passable:
                continue  # died only, or a writer: neither an anchor nor a way through
        steps = [(x, 1, False) for x in (p.parents if up else p.children)]
        steps += [(x, 2, True) for x in (p.ancestors if up else p.descendants)]
        for nid, w, via in steps:
            if nid not in people or nid == start:
                continue
            nflag = flag or via
            if (nid, nflag) not in seen:
                heapq.heappush(heap, (dist + w, nflag, nid))
    return sorted(hits.values(), key=lambda h: (h.gens, h.anchor))


def nearest(people: dict[str, Person], hits: list[Hit], max_gen: int) -> Hit | None:
    """The anchor through `parents` only, within max_gen: the nearest precise one if any is
    reachable, else the nearest imprecise one. Ties go to a born year, then by id."""
    usable = [h for h in hits if not h.via_ancestors and h.gens <= max_gen]
    usable = [h for h in usable if h.precise] or usable
    if not usable:
        return None
    best = min(h.gens for h in usable)
    tied = [h for h in usable if h.gens == best]
    tied.sort(key=lambda h: (people[h.anchor].ref_from != "born", h.anchor))
    return tied[0]


# --------------------------------------------------------------------------------------------
# Estimates
# --------------------------------------------------------------------------------------------


@dataclass
class Estimate:
    person: Person
    status: str  # estimated | conflict | unreachable | too-far | too-few-pairs | no-region | skipped
    above: Hit | None = None
    below: Hit | None = None
    window: tuple[int, int] | None = None  # rounded, astronomical
    raw_window: tuple[float, float] | None = None
    region: object = None
    notes: str = ""
    reason: str = ""


def gens_text(n: int) -> str:
    return f"{n} generation" if n == 1 else f"{n} generations"


def anchor_text(people, hit: Hit, gl: GenLength, direction: str) -> str:
    a = people[hit.anchor]
    ref = f"reference year {fmt_year(a.ref)}, from its {a.ref_from}"
    if not hit.precise:
        lo, hi = a.ref_range()
        known = (f"known only between {fmt_year(lo)} and {fmt_year(hi)}" if lo != hi
                 else "its start is open")
        ref += f"; imprecise anchor: {known}, and the window carries that width"
    return f"{gens_text(hit.gens)} {direction} {a.id} ({ref}), {gl.describe()}"


def longest_period_region(person: Person, place_region: dict) -> object:
    best, best_len = None, -1.0
    for period in as_list(person.raw.get("periods")):
        if not isinstance(period, dict) or is_estimate(period):
            continue
        region = period.get("region")
        if region is None and isinstance(period.get("place"), str):
            region = place_region.get(period["place"])
        if region is None:
            continue
        try:
            w = parse_when(period["when"])
            length = w.end_ref() - w.start_ref()
        except (DateError, KeyError):
            continue
        if length > best_len:
            best, best_len = region, length
    return best


def pick_region(data: Data, p: Person, anchors: list[Hit]) -> object:
    if p.raw.get("region"):
        return p.raw["region"]
    for hit in anchors:
        r = longest_period_region(data.people[hit.anchor], data.place_region)
        if r:
            return r
    for hit in anchors:
        r = data.people[hit.anchor].raw.get("region")
        if r:
            return r
    return None


def gl_for(gl: dict[tuple[str, str], GenLength], anchor: Person) -> GenLength:
    """The generation length matched to the anchor: its measure (birth or floruit) and era."""
    return gl[(anchor_measure(anchor), era_of_year(anchor.ref))]


def estimate_one(data: Data, gl: dict[tuple[str, str], GenLength], p: Person, max_gen: int,
                 refresh: bool) -> Estimate:
    people = data.people
    if p.estimated and not refresh:
        return Estimate(p, "skipped", reason="already has an Estimated: period (use --refresh)")

    up_hits = walk(people, p.id, up=True)
    down_hits = walk(people, p.id, up=False)
    above = nearest(people, up_hits, max_gen)
    below = nearest(people, down_hits, max_gen)
    far = [min((h for h in hs if not h.via_ancestors), key=lambda h: h.gens, default=None)
           for hs in (up_hits, down_hits)]

    bound_hits = [h for h in up_hits + down_hits if h.via_ancestors and people[h.anchor].ref is not None]
    short = sorted({(g.measure, g.era) for h in [x for x in (above, below) if x] + bound_hits
                    if not (g := gl_for(gl, people[h.anchor])).usable})
    if short:
        return Estimate(p, "too-few-pairs", above, below, reason="fewer than "
                        f"{MIN_PAIRS} pairs for " + ", ".join(f"{m} gaps / {ERA_LABELS[e]}" for m, e in short))

    lo, hi = -math.inf, math.inf
    parts, bounds = [], []
    if above:
        a = people[above.anchor]
        g = gl_for(gl, a)
        alo, ahi = a.ref_range()
        lo, hi = alo + above.gens * g.gmin, ahi + above.gens * g.gmax
        parts.append(anchor_text(people, above, g, "below"))
    if below:
        b = people[below.anchor]
        g = gl_for(gl, b)
        slo, shi = b.ref_range()
        blo, bhi = slo - below.gens * g.gmax, shi - below.gens * g.gmin
        parts.append(anchor_text(people, below, g, "above"))
        if above and (blo > hi or bhi < lo):
            return Estimate(p, "conflict", above, below, raw_window=(blo, bhi),
                            reason=f"from above {fmt_year(math.floor(lo))} to {fmt_year(math.ceil(hi))}, "
                                   f"from below {fmt_year(math.floor(blo))} to {fmt_year(math.ceil(bhi))}: no overlap")
        lo, hi = max(lo, blo), min(hi, bhi)

    # `ancestors` links: at least two generations, so only a bound on one side
    for h in bound_hits:
        a = people[h.anchor]
        g = gl_for(gl, a)
        rlo, rhi = a.ref_range()
        if h in up_hits:
            bounds.append(("after", rlo + h.gens * g.gmin, h))
        else:
            bounds.append(("before", rhi - h.gens * g.gmin, h))

    if not parts:
        far = [h for h in far if h]
        if far:
            return Estimate(p, "too-far", reason="nearest dated relative is " + ", ".join(
                f"{h.anchor} at {gens_text(h.gens)}" for h in far) + f" (more than --max-gen {max_gen})")
        why = "no dated relative through parents"
        if bounds:
            why += "; only an ancestors bound (" + ", ".join(
                f"{k} {fmt_year(round_half_up(v))} from {h.anchor}" for k, v, h in bounds) + ")"
        return Estimate(p, "unreachable", reason=why)

    for kind, value, h in bounds:
        g = gl_for(gl, people[h.anchor])
        if kind == "after" and value > lo:
            lo = value
            parts.append(f"not before {fmt_year(math.floor(value))}: {h.anchor} is an ancestor at least "
                         f"{gens_text(h.gens)} up through an ancestors link (counted at {g.gmin} years each)")
        if kind == "before" and value < hi:
            hi = value
            parts.append(f"not after {fmt_year(math.ceil(value))}: {h.anchor} is a descendant at least "
                         f"{gens_text(h.gens)} down through an ancestors link (counted at {g.gmin} years each)")
    if lo > hi:
        return Estimate(p, "conflict", above, below, raw_window=(lo, hi),
                        reason="the ancestors bound leaves no room for the window from parents")

    wlo = round_outward(math.floor(lo), earlier=True)
    whi = round_outward(math.ceil(hi), earlier=False)
    if wlo < CREATION:
        wlo = CREATION
        parts.append(f"start held at {fmt_year(CREATION)}, the creation of Adam")
    if whi < wlo:
        return Estimate(p, "conflict", above, below, raw_window=(lo, hi),
                        reason="window lies before the creation of Adam")

    anchors = sorted([h for h in (above, below) if h], key=lambda h: h.gens)
    region = pick_region(data, p, anchors)
    est = Estimate(p, "estimated", above, below, (wlo, whi), (lo, hi), region)
    est.notes = (f"{ESTIMATE_PREFIX} " + "; and ".join(parts[:2])
                 + "".join(f"; {x}" for x in parts[2:])
                 + ". Not a date stated by any source.")
    if region is None:
        est.status = "no-region"
        est.reason = "no region on the person or on its anchors' periods"
    return est


def estimate_all(data: Data, gl: dict[tuple[str, str], GenLength], max_gen: int, refresh: bool) -> list[Estimate]:
    out = []
    for p in data.people.values():
        if not p.placed:
            est = estimate_one(data, gl, p, max_gen, refresh)
            if p.estimated and est.status not in ("estimated", "skipped"):
                est.reason += "; its older Estimated: period stays in the file, check it by hand"
            out.append(est)
    return out


# --------------------------------------------------------------------------------------------
# Writing
# --------------------------------------------------------------------------------------------


def toml_str(s: str) -> str:
    out = ['"']
    for ch in s:
        if ch == '"':
            out.append('\\"')
        elif ch == "\\":
            out.append("\\\\")
        elif ch == "\n":
            out.append("\\n")
        elif ch == "\t":
            out.append("\\t")
        elif ord(ch) < 0x20 or ord(ch) == 0x7F:
            out.append(f"\\u{ord(ch):04X}")
        else:
            out.append(ch)
    out.append('"')
    return "".join(out)


def toml_value(v) -> str:
    if isinstance(v, list):
        return "[" + ", ".join(toml_value(x) for x in v) + "]"
    return toml_str(str(v))


def period_block(est: Estimate) -> list[str]:
    wlo, whi = est.window
    refs = [str(r) for r in as_list(est.person.raw.get("refs"))]
    lines = [
        "[[people.periods]]",
        f"region = {toml_value(est.region)}",
        f"when = {{ between = [{toml_str(fmt_year(wlo))}, {toml_str(fmt_year(whi))}] }}",
        'role = "lived"',
        f"label = {{ en = {toml_str(LABEL_EN)}, it = {toml_str(LABEL_IT)} }}",
        'confidence = "low"',
    ]
    if refs:
        lines.append(f"sources = {toml_value(refs)}")
    lines.append(f"notes = {toml_str(est.notes)}")
    return [x + "\n" for x in lines]


PEOPLE_HEADER = re.compile(r"^\s*\[\[\s*people\s*\]\]\s*(#.*)?$")
ANY_HEADER = re.compile(r"^\s*\[")
SUBTABLE_HEADER = re.compile(r"^\s*\[\[?\s*people\s*\.")
PERIOD_HEADER = re.compile(r"^\s*\[\[\s*people\s*\.\s*periods\s*\]\]\s*(#.*)?$")
ESTIMATE_NOTES = re.compile(r'^\s*notes\s*=\s*"' + re.escape(ESTIMATE_PREFIX))
INLINE_PERIODS = re.compile(r"^\s*periods\s*=")


class WriteError(Exception):
    pass


def sections(lines: list[str]) -> list[tuple[int, int]]:
    """(start, end) line ranges of each [[people]] section, in file order."""
    starts = [i for i, ln in enumerate(lines) if PEOPLE_HEADER.match(ln)]
    out = []
    for n, s in enumerate(starts):
        end = len(lines)
        for j in range(s + 1, len(lines)):
            if PEOPLE_HEADER.match(lines[j]) or (ANY_HEADER.match(lines[j]) and not SUBTABLE_HEADER.match(lines[j])):
                end = j
                break
        out.append((s, end))
    return out


def edit_text(text: str, edits: list[tuple[int, list[str]]]) -> str:
    """Apply (person index in file, period block lines) edits; returns the new text."""
    lines = text.splitlines(keepends=True)
    if lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    secs = sections(lines)
    doc = tomllib.loads(text)
    if len(secs) != len(doc.get("people", [])):
        raise WriteError("could not match [[people]] headers to entries; edit by hand")
    for index, block in sorted(edits, key=lambda e: -secs[e[0]][0]):
        start, end = secs[index]
        # an Estimated: period already there? replace it in place
        replaced = False
        for i in range(start, end):
            if PERIOD_HEADER.match(lines[i]):
                j = i + 1
                while j < end and not ANY_HEADER.match(lines[j]):
                    j += 1
                k = j
                while k > i + 1 and (not lines[k - 1].strip() or lines[k - 1].lstrip().startswith("#")):
                    k -= 1
                if any(ESTIMATE_NOTES.match(x) for x in lines[i:k]):
                    lines[i:k] = block
                    replaced = True
                    break
        if replaced:
            continue
        own_keys = lines[start:end]
        first_sub = next((n for n, ln in enumerate(own_keys) if n and ANY_HEADER.match(ln)), len(own_keys))
        if any(INLINE_PERIODS.match(ln) for ln in own_keys[:first_sub]):
            raise WriteError(f"entry {index} has an inline `periods = [...]`; edit by hand")
        p = end
        while p > start + 1 and (not lines[p - 1].strip() or lines[p - 1].lstrip().startswith("#")):
            p -= 1
        lines[p:p] = ["\n"] + block
    return "".join(lines)


def write_estimates(data: Data, ests: list[Estimate], only: set[Path] | None) -> list[str]:
    """Edit files; returns messages. Each file is checked by re-parsing before it is saved."""
    by_file: dict[Path, list[Estimate]] = {}
    for e in ests:
        if e.status == "estimated":
            by_file.setdefault(e.person.file, []).append(e)
    messages = []
    for path, items in sorted(by_file.items()):
        if only is not None and path.resolve() not in only:
            continue
        text = data.files[path]
        try:
            new = edit_text(text, [(e.person.index, period_block(e)) for e in items])
            doc = tomllib.loads(new)
            check_written(doc, items)
        except (WriteError, tomllib.TOMLDecodeError) as err:
            messages.append(f"NOT written {path}: {err}")
            continue
        path.write_text(new, encoding="utf-8")
        messages.append(f"wrote {len(items)} estimate(s) to {path}")
    return messages


def check_written(doc: dict, items: list[Estimate]) -> None:
    people = doc.get("people", [])
    for e in items:
        entry = people[e.person.index]
        if entry.get("id") != e.person.id:
            raise WriteError(f"entry {e.person.index} is not {e.person.id} after editing")
        est = [x for x in as_list(entry.get("periods")) if isinstance(x, dict) and is_estimate(x)]
        if len(est) != 1 or est[0]["notes"] != e.notes:
            raise WriteError(f"{e.person.id}: expected exactly one Estimated: period after editing")


# --------------------------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------------------------


def window_text(w: tuple[int, int]) -> str:
    return f"{fmt_year(w[0])} – {fmt_year(w[1])}"


def report_lengths(gl: dict[tuple[str, str], GenLength], pairs: list[Pair], messages: list[str],
                   show_pairs: bool, out) -> None:
    print("Generation length: 10th-90th percentile of the gap, one pair per parent (the median of its "
          "dated children)", file=out)
    for m in MEASURES:
        print(f"{MEASURE_LABELS[m]}:", file=out)
        for e in ERAS:
            g = gl[(m, e)]
            own = [x for x in pairs if x.measure == m and x.era == e]
            if not g.usable:
                rng = "not usable, too few pairs"
            elif g.borrowed:
                rng = f"{g.gmin}-{g.gmax} years, borrowed: {g.source_measure} gaps {ERA_LABELS[g.source_era]} ({g.n} pairs)"
            else:
                rng = f"{g.gmin}-{g.gmax} years"
            print(f"  {ERA_LABELS[e]}: {len(own)} pairs; {rng}", file=out)
            if show_pairs:
                for x in own:
                    kids = ", ".join(f"{c} {a:g}" for c, a in x.children)
                    print(f"      {fmt_year(x.parent_ref):>9}  {x.parent}: {x.age:g}"
                          + (f"  (median of {kids})" if len(x.children) > 1 else f"  ({kids})"), file=out)
    for msg in messages:
        print(f"  note: {msg}", file=out)
    print(file=out)


def report(data: Data, ests: list[Estimate], out) -> None:
    done = [e for e in ests if e.status == "estimated"]
    if done:
        print(f"{'id':32} {'window':26} {'anchors':48} generations", file=out)
        for e in done:
            anchors = "; ".join(f"{d} {h.anchor} ({anchor_measure(data.people[h.anchor])} "
                                f"{fmt_year(data.people[h.anchor].ref)}{'' if h.precise else ', imprecise'})"
                                for d, h in (("up:", e.above), ("down:", e.below)) if h)
            gens = " / ".join(f"{n} {h.gens}" for n, h in (("up", e.above), ("down", e.below)) if h)
            print(f"{e.person.id:32} {window_text(e.window):26} {anchors:48} {gens}", file=out)
        print(file=out)
    for status, title in (("conflict", "Conflicts (nothing written)"), ("too-far", "Beyond --max-gen"),
                          ("too-few-pairs", "Too few pairs to measure (listed, not written)"),
                          ("no-region", "No region found (nothing written)"),
                          ("unreachable", "Unreachable (no dated relative)"),
                          ("skipped", "Skipped (already estimated)")):
        rows = [e for e in ests if e.status == status]
        if rows:
            print(f"{title}:", file=out)
            for e in rows:
                print(f"  {e.person.id}: {e.reason}", file=out)
            print(file=out)
    count = lambda s: sum(1 for e in ests if e.status == s)  # noqa: E731
    unplaced = sum(1 for p in data.people.values() if not p.placed)
    print(f"people: {len(data.people)}, unplaced: {unplaced}", file=out)
    print(f"estimated: {count('estimated')}, conflicts: {count('conflict')}, "
          f"unreachable: {count('unreachable')}, beyond max-gen: {count('too-far')}, "
          f"too few pairs: {count('too-few-pairs')}, no region: {count('no-region')}, "
          f"skipped: {count('skipped')}", file=out)
    collapsed = sum(1 for e in ests if e.status == "estimated" and e.window[0] == e.window[1])
    print(f"collapsed windows (from = to): {collapsed}", file=out)
    imprecise = sum(1 for e in ests if e.status == "estimated"
                    and any(h and not h.precise for h in (e.above, e.below)))
    print(f"estimates from an imprecise anchor (no precise one within --max-gen): {imprecise}", file=out)
    no_ref = sorted(p.id for p in data.people.values() if p.placed and p.ref is None)
    if no_ref:
        print(f"placed but no reference year, so not used as anchors (died only, a birth given only as "
              f"before/after with no period, or a writer placed through a writing; the walk passes through the "
              f"before/after ones): {', '.join(no_ref)}",
              file=out)


def main(argv: list[str] | None = None, out=sys.stdout) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--data", type=Path, default=DEFAULT_DATA, help="timeline data folder (default: data/timeline)")
    ap.add_argument("--write", action="store_true", help="edit the files (default: dry run)")
    ap.add_argument("--only", nargs="+", type=Path, metavar="FILE", help="with --write: only edit these files")
    ap.add_argument("--max-gen", type=int, default=6, help="ignore anchors more than N generations away (default 6)")
    ap.add_argument("--refresh", action="store_true", help="replace existing Estimated: periods")
    ap.add_argument("--pairs", action="store_true", help="print the parent-child pairs used to measure a generation")
    args = ap.parse_args(argv)

    data = load(args.data)
    errors = [f"{p.id}: {e}" for p in data.people.values() for e in p.errors]
    for e in errors:
        print(f"date not understood: {e}", file=out)
    pairs = collect_pairs(data.people)
    gl, messages = measure(pairs)
    report_lengths(gl, pairs, messages, args.pairs, out)
    ests = estimate_all(data, gl, args.max_gen, args.refresh)
    report(data, ests, out)
    if args.write:
        only = {p.resolve() for p in args.only} if args.only else None
        for m in write_estimates(data, ests, only):
            print(m, file=out)
    else:
        print("dry run: nothing written (use --write)", file=out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
