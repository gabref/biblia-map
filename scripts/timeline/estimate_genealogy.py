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
# A spouse's birth is taken as within this many years of the other's. Fixed, not measured: the
# data has too few couples with both births known (see Data.spouse_pairs); with MIN_PAIRS or more
# the 90th percentile of their gaps is used instead.
SPOUSE_ALLOWANCE = 20
CREATION = -4025  # 4026 BCE, the earliest year the validator accepts without a warning
LABEL_EN = "Estimated lifetime from the genealogy"
LABEL_IT = "Epoca stimata dalla genealogia"

# Eras, by the parent's reference year (astronomical: 2370 BCE = -2369, 1100 BCE = -1099).
# The second era runs to 1100 BCE, a round year just after Saul's reign began (1117 BCE): from
# Jacob's sons through the judges generations were long (Levi 137 years, Kohath 133, Amram 137;
# Salmon, Boaz, Obed and Jesse span about 1470-1100 BCE), so the short gaps of the kings must not
# be used before the monarchy.
FLOOD = -2369
JUDGES_END = -1099
ERAS = ("pre-flood", "flood-to-judges", "kings")
ERA_LABELS = {
    "pre-flood": "before the Flood (parents before 2370 BCE)",
    "flood-to-judges": "Flood to the judges (parents 2370-1100 BCE)",
    "kings": "kings and after (parents after 1100 BCE)",
}
NEIGHBOURS = {  # the nearest era to fall back on
    "pre-flood": ("flood-to-judges",),
    "flood-to-judges": ("pre-flood", "kings"),
    "kings": ("flood-to-judges",),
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
    spouses: list[str] = field(default_factory=list)  # both ways: listed here or there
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
    spouse_pairs: int = 0  # couples with both births known within 10 years
    spouse_allowance: int = 20  # years a spouse's birth may lie from the other's

    @property
    def spouse_measured(self) -> bool:
        return self.spouse_pairs >= MIN_PAIRS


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
        for sid in link_ids(p.raw.get("spouses")):
            if sid in people and sid != p.id:
                for x, y in ((p, people[sid]), (people[sid], p)):
                    if y.id not in x.spouses:
                        x.spouses.append(y.id)
    couples = {tuple(sorted((p.id, s))) for p in people.values() for s in p.spouses}
    gaps = [abs(people[a].born.mid() - people[b].born.mid()) for a, b in sorted(couples)
            if precise(people[a].born) and precise(people[b].born)]
    allowance = SPOUSE_ALLOWANCE if len(gaps) < MIN_PAIRS else round_half_up(percentile(gaps, 0.9))
    return Data(people, place_region, files, len(gaps), allowance)


def fill_dates(p: Person) -> None:
    raw = p.raw
    if isinstance(raw.get("born"), dict) and is_estimate(raw["born"]):
        p.estimated = True  # an estimate written as the birth (no region known): not a date
    elif "born" in raw:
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
    if astro <= JUDGES_END:
        return "flood-to-judges"
    return "kings"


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

# A move on the walk, read from the person being estimated outwards, and how many generations it
# crosses: an `ancestors` link counts 2 (its minimum).
MOVE_GENS = {"parent": 1, "child": 1, "ancestor": 2, "descendant": 2, "spouse": 0}


@dataclass(frozen=True)
class Hit:
    anchor: str
    gens: int  # generations; an `ancestors` link counts 2 (its minimum)
    via_ancestors: bool  # True: an `ancestors` link is on the way, so only a bound
    precise: bool = True  # the anchor's reference is known within MAX_ANCHOR_WIDTH years
    path: tuple[tuple[str, str], ...] = ()  # (move, person) from the start out to the anchor


def walk_all(people: dict[str, Person], start: str, up: bool,
             spouse: bool = False) -> tuple[list[Hit], list[Hit]]:
    """Nearest placed relatives above (up) or below, and the relatives met on the way whose birth
    is stated only as a bound or a wide window (returned as the second list, for bounds).

    The walk goes through unplaced people, through people dated only by a before/after birth
    and through imprecise anchors (they count as a generation); it stops at every other placed
    person. With `spouse`, the first step may also go to a spouse (0 generations), and only the
    first: a date reached through a spouse is an allowance, not counted on from.
    """
    heap: list[tuple[int, bool, str, tuple]] = [(0, False, start, ())]
    seen: set[tuple[str, bool]] = set()
    hits: dict[tuple[str, bool], Hit] = {}
    met: dict[tuple[str, bool], Hit] = {}
    while heap:
        dist, flag, pid, path = heapq.heappop(heap)
        if (pid, flag) in seen:
            continue
        seen.add((pid, flag))
        p = people[pid]
        only_spouse = len(path) == 1 and path[0][0] == "spouse"
        if only_spouse and not up:
            pass  # the spouse itself is met by the upward walk; downward only beyond it
        elif pid != start and p.born is not None and not p.precise_ref:
            met.setdefault((pid, flag), Hit(pid, dist, flag, False, path))
        if pid != start and p.placed:
            if p.ref is not None:
                if not (only_spouse and not up):
                    hits.setdefault((pid, flag), Hit(pid, dist, flag, p.precise_ref, path))
                if p.precise_ref:
                    continue
                # an imprecise anchor is kept in reserve, and the walk goes on through it
            elif not p.passable:
                continue  # died only, or a writer: neither an anchor nor a way through
        steps = [(x, "parent" if up else "child") for x in (p.parents if up else p.children)]
        steps += [(x, "ancestor" if up else "descendant") for x in (p.ancestors if up else p.descendants)]
        if spouse and pid == start:
            steps += [(x, "spouse") for x in p.spouses]
        for nid, move in steps:
            if nid not in people or nid == start:
                continue
            nflag = flag or move in ("ancestor", "descendant")
            if (nid, nflag) not in seen:
                heapq.heappush(heap, (dist + MOVE_GENS[move], nflag, nid, path + ((move, nid),)))
    order = lambda h: (h.gens, h.anchor)  # noqa: E731
    return sorted(hits.values(), key=order), sorted(met.values(), key=order)


def walk(people: dict[str, Person], start: str, up: bool) -> list[Hit]:
    return walk_all(people, start, up)[0]


def is_side(hit: Hit) -> bool:
    """A sibling or cousin: the path goes up and then down."""
    return any(m == "child" for m, _ in hit.path) and any(m == "parent" for m, _ in hit.path)


def walk_side(people: dict[str, Person], start: str, max_gen: int) -> list[Hit]:
    """Nearest placed relatives on a side line: k generations up to a common forefather, then m
    down (a sibling is up 1 and down 1, a first cousin up 2 and down 2), at most max_gen steps.

    Only `parents` links are followed (an `ancestors` link hides how many generations lie
    between). The walk never comes back down the line it went up, passes through the same
    people as the straight walks and stops at every other placed person.
    """
    heap: list[tuple[int, int, str, tuple]] = [(0, 0, start, ())]  # (steps, phase 0 up / 1 down, id, path)
    seen: set[tuple[str, int]] = set()
    hits: dict[str, Hit] = {}
    while heap:
        dist, phase, pid, path = heapq.heappop(heap)
        if (pid, phase) in seen:
            continue
        seen.add((pid, phase))
        p = people[pid]
        if pid != start and p.placed:
            if phase == 1 and p.ref is not None:
                hits.setdefault(pid, Hit(pid, dist, False, p.precise_ref, path))
            if p.ref is not None and p.precise_ref:
                continue
            if p.ref is None and not p.passable:
                continue
        if dist >= max_gen:
            continue
        came_from = path[-2][1] if len(path) >= 2 else start
        moves = []
        if phase == 0:
            moves += [(x, 0, "parent") for x in p.parents]
            if pid != start:  # turn down at a common forefather, not back down the line we came up
                moves += [(x, 1, "child") for x in p.children if x != came_from]
        else:
            moves += [(x, 1, "child") for x in p.children]
        for nid, nphase, move in moves:
            if nid in people and nid != start and (nid, nphase) not in seen:
                heapq.heappush(heap, (dist + 1, nphase, nid, path + ((move, nid),)))
    return sorted(hits.values(), key=lambda h: (h.gens, h.anchor))


def nearest(people: dict[str, Person], hits: list[Hit], max_gen: int) -> Hit | None:
    """The anchor through `parents` (straight, or up and then down a side line), within max_gen:
    the nearest precise one if any is reachable, else the nearest imprecise one. Ties go to the
    straight line, then to a born year, then by id."""
    usable = [h for h in hits if not h.via_ancestors and h.gens <= max_gen]
    usable = [h for h in usable if h.precise] or usable
    if not usable:
        return None
    best = min(h.gens for h in usable)
    tied = [h for h in usable if h.gens == best]
    tied.sort(key=lambda h: (is_side(h), people[h.anchor].ref_from != "born", h.anchor))
    return tied[0]


# --------------------------------------------------------------------------------------------
# Counting generations
# --------------------------------------------------------------------------------------------

INF = math.inf
ERA_SPANS = {  # astronomical years each era covers, by the parent's year
    "pre-flood": (-INF, FLOOD - 1),
    "flood-to-judges": (FLOOD, JUDGES_END),
    "kings": (JUDGES_END + 1, INF),
}


class TooFew(Exception):
    def __init__(self, keys: set[tuple[str, str]]):
        super().__init__(keys)
        self.keys = keys


class Conflict(Exception):
    pass


class Disagree(Conflict):
    """Two counts that do not meet (a wrong link or date, usually): never replaced by the stated dates."""


def step(lo: float, hi: float, measure: str, gl: dict[tuple[str, str], GenLength], down: bool,
         strict: bool = True) -> tuple[float, float, set[str]]:
    """One generation: from a parent's range to the child's (down) or back (up).

    Each generation uses the gap of the era its parent falls in (the pairs are grouped the same
    way). When the parent's possible years straddle the Flood or 1100 BCE, every era it may fall
    in is tried and the widest result is kept. `strict`: an era with too few pairs raises TooFew;
    otherwise it is skipped (used for bounds, which only narrow).
    """
    reach = max((g.gmax for g in gl.values() if g.usable), default=0)
    out_lo, out_hi, eras = INF, -INF, set()
    for e in ERAS:
        elo, ehi = ERA_SPANS[e]
        g = gl[(measure, e)]
        if down:
            slo, shi = max(lo, elo), min(hi, ehi)
            if slo > shi:
                continue
            if not g.usable:
                if strict:
                    raise TooFew({(measure, e)})
                continue
            clo, chi = slo + g.gmin, shi + g.gmax
        else:
            if not g.usable:
                if strict and elo <= hi and ehi >= lo - reach:
                    raise TooFew({(measure, e)})
                continue
            clo, chi = max(lo - g.gmax, elo), min(hi - g.gmin, ehi)
            if clo > chi:
                continue
        out_lo, out_hi = min(out_lo, clo), max(out_hi, chi)
        eras.add(e)
    if not eras:
        if down:
            raise TooFew(set())  # an empty range; cannot happen with lo <= hi
        # no era fits exactly (a gap range that jumps over an era): count with the child's era
        e = era_of_year(lo if lo != -INF else hi)
        g = gl[(measure, e)]
        if not g.usable:
            if strict:
                raise TooFew({(measure, e)})
            return -INF, INF, set()
        return lo - g.gmax, hi - g.gmin, {e}
    return out_lo, out_hi, eras


def fmt_range(lo: float, hi: float) -> str:
    a = "open" if lo == -INF else fmt_year(math.floor(lo))
    b = "open" if hi == INF else fmt_year(math.ceil(hi))
    return a if a == b else f"{a}–{b}"


def fmt_point(pt: Point) -> str:
    if pt.lo is None:
        return f"before {fmt_year(pt.hi)}"
    if pt.hi is None:
        return f"after {fmt_year(pt.lo)}"
    return fmt_range(pt.lo, pt.hi)


def clamp(person: Person, measure: str, lo: float, hi: float, notes: list[str],
          stated: tuple[float, float] = (-INF, INF), fallbacks: list[str] | None = None) -> tuple[float, float]:
    """Keep a counted range inside a stated birth met on the way (or the person's own).

    A birth bounds a birth range on both sides and a first-period range only from below (a
    person is seen alive after being born). When the count misses a stated window entirely, the
    stated window is used instead: a stated date outweighs a measured average. When it misses an
    open bound ("before 1728 BCE"), the range between that bound and the stated dates met on the
    way (`stated`: a descendant is born after its ancestors' references, an ancestor before its
    descendants') is used, with no generation length counted for it, and the person is added to
    `fallbacks`; with no such range (or no `fallbacks` list) it is a conflict.
    """
    b = person.born
    if b is None:
        return lo, hi
    blo = -INF if b.lo is None else b.lo
    bhi = INF if b.hi is None or measure != "birth" else b.hi
    nlo, nhi = max(lo, blo), min(hi, bhi)
    if nlo > nhi:
        if b.lo is not None and b.hi is not None and measure == "birth":
            notes.append(f"at {person.id}: the count ({fmt_range(lo, hi)}) does not meet its stated birth "
                         f"({fmt_point(b)}), which is used instead")
            return b.lo, b.hi
        slo, shi = max(stated[0], blo), min(stated[1], bhi)
        if fallbacks is not None and slo > -INF and shi < INF and slo <= shi:
            notes.append(f"at {person.id}: the count ({fmt_range(lo, hi)}) does not meet its stated birth "
                         f"({fmt_point(b)}), so it is taken as {fmt_range(slo, shi)}, between that bound and the "
                         "stated dates of its relatives on the way, with no generation length counted for it")
            fallbacks.append(person.id)
            return slo, shi
        raise Conflict(f"at {person.id}: the count ({fmt_range(lo, hi)}) does not meet its stated birth "
                       f"({fmt_point(b)})")
    if (nlo, nhi) != (lo, hi):
        notes.append(f"at {person.id}: narrowed to its stated birth ({fmt_point(b)})")
    return nlo, nhi


INVERSE = {"parent": "down", "ancestor": "down", "child": "up", "descendant": "up", "spouse": "same"}


def propagate(people: dict[str, Person], gl: dict[tuple[str, str], GenLength], measure: str,
              lo: float, hi: float, path: tuple[tuple[str, str], ...],
              strict: bool = True, allowance: int = SPOUSE_ALLOWANCE,
              fallbacks: list[str] | None = None) -> tuple[float, float, set[str], list[str]]:
    """Count from the anchor at the end of `path` back to the person at its start, one generation
    at a time, keeping each relative on the way inside its stated birth. The person's own birth
    is not applied here.

    Alongside the count it keeps the range the stated dates alone allow (no generation length):
    going down, not before the anchor's reference or a stated birth met above; going up, not after
    them. It is used only where the count misses an open stated bound (see `clamp`)."""
    eras: set[str] = set()
    notes: list[str] = []
    anchor = people[path[-1][1]] if path else None
    slo = anchor.ref_lo if anchor is not None and anchor.ref_lo is not None else lo
    shi = anchor.ref_hi if anchor is not None and anchor.ref_hi is not None else hi
    for i in range(len(path) - 1, -1, -1):
        move = path[i][0]
        if INVERSE[move] == "down":
            shi = INF
        elif INVERSE[move] == "up":
            slo = -INF
        else:
            slo, shi = -INF, INF
        if move == "spouse":  # same generation: the spouse's range, widened by the allowance
            lo, hi = lo - allowance, hi + allowance
        for _ in range(MOVE_GENS[move]):
            lo, hi, used = step(lo, hi, measure, gl, INVERSE[move] == "down", strict)
            eras |= used
        if i > 0:
            rel = people[path[i - 1][1]]
            lo, hi = clamp(rel, measure, lo, hi, notes, (slo, shi), fallbacks)
            if rel.born is not None and rel.born.lo is not None:
                slo = max(slo, rel.born.lo)
            if rel.born is not None and rel.born.hi is not None:
                shi = min(shi, rel.born.hi)
    return lo, hi, eras, notes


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
    target: str = "period"  # period | born (no region known: the window is written as the birth)
    region_from: tuple[str, int] | None = None  # (person, generations away) the region came from
    flag: str = ""  # a check for the reader of the dry run (a region from far away)
    fallback: str = ""  # the stated dates were used where the count could not fit them (checked by hand)
    parts: list[str] = field(default_factory=list)  # the pieces of `notes`, before the tail
    tail: str = ""
    birth_start: bool = False  # the window starts with a birth (not a first period): it limits children

    def set_notes(self) -> None:
        self.notes = (f"{ESTIMATE_PREFIX} " + "; and ".join(self.parts[:2])
                      + "".join(f"; {x}" for x in self.parts[2:]) + self.tail)


def gens_text(n: int) -> str:
    return f"{n} generation" if n == 1 else f"{n} generations"


def lengths_text(gl: dict[tuple[str, str], GenLength], measure: str, eras: set[str]) -> str:
    used = [gl[(measure, e)].describe() for e in ERAS if e in eras]
    if len(used) == 1:
        return used[0]
    return "each generation counted with the range of its parent's era: " + "; ".join(used)


SIDE_NAMES = {(1, 1): "a sibling", (2, 1): "an uncle or aunt", (1, 2): "a nephew or niece",
              (2, 2): "a first cousin", (3, 1): "a great-uncle or great-aunt", (1, 3): "a grandnephew or grandniece",
              (3, 2): "a first cousin once removed", (2, 3): "a first cousin once removed",
              (3, 3): "a second cousin"}
FAR_REGION = 3  # a region taken from further away than this is flagged when a nearer relative is placed


def spouse_text(data: Data) -> str:
    if data.spouse_measured:
        return (f"the spouse's birth taken as within {data.spouse_allowance} years of this person's (measured on "
                f"{data.spouse_pairs} couples with both births known)")
    return (f"the spouse's birth taken as within {data.spouse_allowance} years of this person's (a fixed "
            f"allowance, not measured: only {data.spouse_pairs} couple{'' if data.spouse_pairs == 1 else 's'} "
            f"in the data have both births known)")


def anchor_text(people, hit: Hit, gl, eras: set[str], direction: str, data: Data | None = None) -> str:
    a = people[hit.anchor]
    ref = f"reference year {fmt_year(a.ref)}, from its {a.ref_from}"
    if not hit.precise:
        lo, hi = a.ref_range()
        known = (f"known only between {fmt_year(lo)} and {fmt_year(hi)}" if lo != hi
                 else "its start is open")
        ref += f"; imprecise anchor: {known}, and the window carries that width"
    if is_side(hit):
        k = sum(1 for m, _ in hit.path if m == "parent")
        m = len(hit.path) - k
        pivot = hit.path[k - 1][1]
        rel = SIDE_NAMES.get((k, m), "a relative on a side line")
        return (f"{gens_text(k)} up to {pivot} and {gens_text(m)} down to {a.id} ({rel}) ({ref}), "
                f"{lengths_text(gl, anchor_measure(a), eras)}")
    if hit.path and hit.path[0][0] == "spouse":
        if len(hit.path) == 1:
            return f"spouse of {a.id} ({ref}), {spouse_text(data)}"
        return (f"through the spouse {hit.path[0][1]}, {gens_text(hit.gens)} {direction} {a.id} ({ref}), "
                f"{lengths_text(gl, anchor_measure(a), eras)}, then {spouse_text(data)}")
    return f"{gens_text(hit.gens)} {direction} {a.id} ({ref}), {lengths_text(gl, anchor_measure(a), eras)}"


# A region is never copied from these periods: an exile or a prison says where the relative was
# taken, not where the family lived (1 Chr 5:6, Beerah deported to Assyria).
NOT_HOME_ROLES = {"exiled", "imprisoned"}


def period_overlaps(w: When, window: tuple[float, float]) -> bool:
    """Whether a period's years overlap the window; an open end reaches without limit."""
    start = w.start.mid() if w.start is not None else float("-inf")
    end = w.end.mid() if w.end is not None else float("inf")
    return end >= window[0] and start <= window[1]


def longest_period_region(person: Person, place_region: dict,
                          window: tuple[float, float] | None = None) -> object:
    """The region of the person's longest real period; with a window, only periods whose years
    overlap it count (a relative's scene says nothing about a window that ends before it)."""
    best, best_len = None, -1.0
    for period in as_list(person.raw.get("periods")):
        if not isinstance(period, dict) or is_estimate(period) or period.get("role") in NOT_HOME_ROLES:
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
        if window is not None and not period_overlaps(w, window):
            continue
        if length > best_len:
            best, best_len = region, length
    return best


def own_region(person: Person, place_region: dict, window: tuple[float, float] | None = None) -> object:
    """A person's region: the longest real period's (overlapping the window, when one is given),
    else the entry's own `region` (not when the window is given and every scene lies outside it)."""
    found = longest_period_region(person, place_region, window)
    if found:
        return found
    if window is not None and longest_period_region(person, place_region):
        return None  # it has scenes, but none near the window: its `region` is not known to fit it
    return person.raw.get("region") or None


def relatives(people: dict[str, Person], start: str, max_gen: int) -> list[tuple[int, int, str]]:
    """Every relative straight up or straight down within max_gen, dated or not, nearest first:
    (generations, 0 up / 1 down, id)."""
    out = {}
    for side, up in ((0, True), (1, False)):
        heap = [(0, start)]
        seen = set()
        while heap:
            dist, pid = heapq.heappop(heap)
            if pid in seen:
                continue
            seen.add(pid)
            if pid != start:
                out.setdefault(pid, (dist, side, pid))
            p = people[pid]
            steps = [(x, 1) for x in (p.parents if up else p.children)]
            steps += [(x, 2) for x in (p.ancestors if up else p.descendants)]
            for nid, w in steps:
                if nid in people and nid not in seen and dist + w <= max_gen:
                    heapq.heappush(heap, (dist + w, nid))
    return sorted(out.values())


def pick_region(data: Data, p: Person, anchors: list[Hit], max_gen: int = 6,
                window: tuple[float, float] | None = None) -> tuple[object, tuple[str, int] | None]:
    """The person's own region; else the anchors' (nearest first); else the nearest relative
    straight up or down (within max_gen) that has one. Returns the region and where it came from."""
    if p.raw.get("region"):
        return p.raw["region"], (p.id, 0)
    for hit in anchors:
        r = own_region(data.people[hit.anchor], data.place_region, window)
        if r:
            return r, (hit.anchor, hit.gens)
    for dist, _, rid in relatives(data.people, p.id, max_gen):
        r = own_region(data.people[rid], data.place_region, window)
        if r:
            return r, (rid, dist)
    return None, None


def gl_for(gl: dict[tuple[str, str], GenLength], anchor: Person) -> GenLength:
    """The generation length matched to the anchor: its measure (birth or floruit) and era."""
    return gl[(anchor_measure(anchor), era_of_year(anchor.ref))]


def estimate_one(data: Data, gl: dict[tuple[str, str], GenLength], p: Person, max_gen: int,
                 refresh: bool) -> Estimate:
    people = data.people
    if p.estimated and not refresh:
        return Estimate(p, "skipped", reason="already has an Estimated: period (use --refresh)")

    up_hits, up_met = walk_all(people, p.id, up=True)
    down_hits, down_met = walk_all(people, p.id, up=False)
    side_hits = walk_side(people, p.id, max_gen)
    above = nearest(people, up_hits + side_hits, max_gen)
    below = nearest(people, down_hits, max_gen)
    if not above and not below and p.spouses:
        # no blood relative dated within reach: try once more with a spouse as the first step
        s_up, s_up_met = walk_all(people, p.id, up=True, spouse=True)
        s_down, s_down_met = walk_all(people, p.id, up=False, spouse=True)
        s_above, s_below = nearest(people, s_up, max_gen), nearest(people, s_down, max_gen)
        if s_above or s_below:
            up_hits, up_met, down_hits, down_met = s_up, s_up_met, s_down, s_down_met
            above, below = s_above, s_below
    bound_hits = [h for h in up_hits + down_hits if h.via_ancestors and people[h.anchor].ref is not None]

    if not above and not below:
        far = [min((h for h in hs if not h.via_ancestors), key=lambda h: h.gens, default=None)
               for hs in (up_hits, down_hits)]
        far = [h for h in far if h]
        if far:
            return Estimate(p, "too-far", reason="nearest dated relative is " + ", ".join(
                f"{h.anchor} at {gens_text(h.gens)}" for h in far) + f" (more than --max-gen {max_gen})")
        why = "no dated relative through parents"
        if bound_hits:
            why += "; only an ancestors bound (" + ", ".join(
                f"{'after' if h in up_hits else 'before'} {h.anchor}, at least {gens_text(h.gens)}"
                for h in bound_hits) + ")"
        return Estimate(p, "unreachable", reason=why)

    try:
        return combine(data, gl, p, above, below, up_hits, bound_hits, up_met, down_met, max_gen, down_hits)
    except TooFew as e:
        return Estimate(p, "too-few-pairs", above, below, reason=f"fewer than {MIN_PAIRS} pairs for "
                        + ", ".join(f"{m} gaps / {ERA_LABELS[era]}" for m, era in sorted(e.keys)))
    except Conflict as e:
        return Estimate(p, "conflict", above, below, reason=str(e))


def own_line(hits: list[Hit]) -> list[Hit]:
    """The hits reached through the person's own line (not through a spouse)."""
    return [h for h in hits if not (h.path and h.path[0][0] == "spouse")]


def relation(h: Hit, up: bool) -> str:
    if len(h.path) == 1 and h.path[0][0] in ("parent", "child"):
        return "a parent" if up else "a child"
    word = "an ancestor" if up else "a descendant"
    return f"{word}, {'at least ' if h.via_ancestors else ''}{gens_text(h.gens)} {'up' if up else 'down'}"


def dated_text(a: Person) -> str:
    if a.ref_from == "born":
        return f"its birth ({fmt_point(a.born)})"
    return f"its first period (from {fmt_point(a.first_start)})" if a.first_start else "its first period"


def stated_limits(data: Data, p: Person, up_hits: list[Hit], down_hits: list[Hit], up_met: list[Hit],
                  down_met: list[Hit]) -> tuple[list[tuple[int, str]], list[tuple[int, str]]]:
    """What the stated dates alone say of the person's birth, with no generation length counted:
    not before its own `born` lower bound or the reference of any relative up its own line (a
    child is never placed before a parent), not after its own upper bound or the reference of any
    relative down its own line. Returns (lows, highs) as (year, why)."""
    people = data.people
    lows: list[tuple[int, str]] = []
    highs: list[tuple[int, str]] = []
    own = p.born
    if own is not None and own.lo is not None:
        lows.append((own.lo, f"its own stated birth ({fmt_point(own)})"))
    if own is not None and own.hi is not None:
        highs.append((own.hi, f"its own stated birth ({fmt_point(own)})"))
    for h in own_line(up_hits):
        a = people[h.anchor]
        if a.ref_lo is not None:
            lows.append((a.ref_lo, f"{a.id}, {relation(h, True)}, is dated by {dated_text(a)}"))
    for h in own_line(up_met):
        b = people[h.anchor].born
        if b.lo is not None:
            lows.append((b.lo, f"{h.anchor}, {relation(h, True)}, has a stated birth ({fmt_point(b)})"))
    for h in own_line(down_hits):
        a = people[h.anchor]
        if a.ref_hi is not None:
            highs.append((a.ref_hi, f"{a.id}, {relation(h, False)}, is dated by {dated_text(a)}"))
    for h in own_line(down_met):
        b = people[h.anchor].born
        if b.hi is not None:
            highs.append((b.hi, f"{h.anchor}, {relation(h, False)}, has a stated birth ({fmt_point(b)})"))
    return lows, highs


def limits_start(a: Person) -> bool:
    """Whether a forefather's reference limits a descendant's start (rule "parents first"): a
    birth does, and so does a period with an open start ("after 1881 BCE": a relationship that
    begins then, as Keturah's marriage); a period with a known start is a scene that shows the
    parent alive, not that the children came after it (Korah's rebellion, Ex 6:24)."""
    if a.ref_from == "born":
        return True
    return a.first_start is not None and a.first_start.lo is not None and a.first_start.hi is None


def start_limits(data: Data, up_hits: list[Hit], up_met: list[Hit]) -> list[tuple[int, str]]:
    """The lows of `stated_limits` that bound the counted window from below: births of relatives
    up the own line and their open-start periods."""
    people = data.people
    out = []
    for h in own_line(up_hits):
        a = people[h.anchor]
        if a.ref_lo is not None and limits_start(a):
            out.append((a.ref_lo, f"{a.id}, {relation(h, True)}, is dated by {dated_text(a)}"))
    for h in own_line(up_met):
        b = people[h.anchor].born
        if b.lo is not None:
            out.append((b.lo, f"{h.anchor}, {relation(h, True)}, has a stated birth ({fmt_point(b)})"))
    return out


def combine(data: Data, gl, p: Person, above: Hit | None, below: Hit | None, up_hits: list[Hit],
            bound_hits: list[Hit], up_met: list[Hit], down_met: list[Hit], max_gen: int,
            down_hits: list[Hit] | None = None) -> Estimate:
    """The window counted from the anchors (see `counted`). When a stated date cannot be met by
    the count (the measured generation lengths are too long or too short for it), the window the
    stated dates alone allow is written instead, flagged; two counts that disagree stay a conflict."""
    lows, highs = stated_limits(data, p, up_hits, down_hits or [], up_met, down_met)
    own_lows = [x for x in lows if x[1].startswith("its own stated birth")]
    try:
        return counted(data, gl, p, above, below, up_hits, bound_hits, up_met, down_met, max_gen,
                       own_lows + start_limits(data, up_hits, up_met))
    except Disagree:
        raise
    except Conflict as e:
        return from_stated(data, p, above, below, lows, highs, str(e), max_gen)


def from_stated(data: Data, p: Person, above: Hit | None, below: Hit | None, lows: list[tuple[int, str]],
                highs: list[tuple[int, str]], why: str, max_gen: int) -> Estimate:
    if not lows or not highs:
        raise Conflict(f"{why}; the stated dates alone leave the window open, so nothing is written")
    lo, lo_why = max(lows, key=lambda x: x[0])
    hi, hi_why = min(highs, key=lambda x: x[0])
    if lo > hi:
        raise Conflict(f"{why}; the stated dates alone leave no room either (not before {fmt_year(lo)}: {lo_why}; "
                       f"not after {fmt_year(hi)}: {hi_why})")
    counted_from = ", ".join(f"{h.anchor} ({gens_text(h.gens)} {word})"
                             for h, word in ((above, "up"), (below, "down")) if h)
    parts = [f"from the stated dates alone, with no generation length counted: not before {fmt_year(lo)}: {lo_why}; "
             f"not after {fmt_year(hi)}: {hi_why}; the generation lengths measured in the data cannot fit them "
             f"when counting from {counted_from} ({why})"]
    est = finish(data, p, above, below, lo, hi, (lo, hi), None, parts, max_gen, lo, hi)
    est.fallback = (f"the count cannot fit the stated dates, so the window is {fmt_range(lo, hi)}, from the stated "
                    "dates alone")
    return est


def counted(data: Data, gl, p: Person, above: Hit | None, below: Hit | None, up_hits: list[Hit],
            bound_hits: list[Hit], up_met: list[Hit], down_met: list[Hit], max_gen: int,
            lows: list[tuple[int, str]]) -> Estimate:
    """Two windows are kept apart: one for the birth (counted from relatives dated by birth) and
    one for the first period (counted from relatives dated by a period, such as a scene in adult
    life). Windows of the same kind are intersected; a birth window and a first-period window
    describe different moments of one life, so they are joined (from the earliest birth to the
    latest first period). The birth must come first."""
    people = data.people
    win: dict[str, list[float]] = {"birth": [-INF, INF], "floruit": [-INF, INF]}
    has: dict[str, str] = {}  # measure -> description of the side that gave it
    parts: list[str] = []
    extra: list[str] = []
    fallbacks: list[str] = []
    for hit, direction in ((above, "below"), (below, "above")):
        if not hit:
            continue
        a = people[hit.anchor]
        m = anchor_measure(a)
        alo, ahi = a.ref_range()
        wlo, whi, eras, notes = propagate(people, gl, m, alo, ahi, hit.path, allowance=data.spouse_allowance,
                                          fallbacks=fallbacks)
        parts.append(anchor_text(people, hit, gl, eras, direction, data))
        extra += notes
        side = f"from {a.id} ({m}) {fmt_range(wlo, whi)}"
        cur = win[m]
        if m in has and (wlo > cur[1] or whi < cur[0]):
            raise Disagree(f"{has[m]}, {side}: no overlap; two counts of the same kind that disagree usually "
                           "mean a wrong link or date, so nothing is written")
        win[m] = [max(cur[0], wlo), min(cur[1], whi)]
        has[m] = f"{has[m]} and {side}" if m in has else side

    # Bounds: they only narrow. `ancestors` links (at least two generations), and relatives met
    # on the way whose birth is stated only as a bound or a wide window, counted at the shortest
    # gap of each generation's era. A birth bound limits the birth window on both sides and the
    # first-period window from below (a person is seen after being born).
    bounds: list[tuple[str, str, float, str]] = []
    for h in bound_hits:
        a = people[h.anchor]
        rlo, rhi = a.ref_range()
        m = anchor_measure(a)
        if h in up_hits:
            v = propagate(people, gl, m, rlo, INF, h.path, strict=False, allowance=data.spouse_allowance)[0]
            bounds.append(("after", m, v, f"{h.anchor} is an ancestor at least {gens_text(h.gens)} up through an "
                                          "ancestors link (counted at the shortest gap of each generation)"))
        else:
            v = propagate(people, gl, m, -INF, rhi, h.path, strict=False, allowance=data.spouse_allowance)[1]
            bounds.append(("before", m, v, f"{h.anchor} is a descendant at least {gens_text(h.gens)} down through "
                                           "an ancestors link (counted at the shortest gap of each generation)"))
    for h in up_met:
        b = people[h.anchor].born
        if b.lo is not None and h.gens <= max_gen:
            v = propagate(people, gl, "birth", b.lo, INF, h.path, strict=False, allowance=data.spouse_allowance)[0]
            bounds.append(("after", "birth", v, f"{h.anchor}, {gens_text(h.gens)} up, has a stated birth "
                                                f"({fmt_point(b)})"))
    for h in down_met:
        b = people[h.anchor].born
        if b.hi is not None and h.gens <= max_gen:
            v = propagate(people, gl, "birth", -INF, b.hi, h.path, strict=False, allowance=data.spouse_allowance)[1]
            bounds.append(("before", "birth", v, f"{h.anchor}, {gens_text(h.gens)} down, has a stated birth "
                                                 f"({fmt_point(b)})"))
    own = p.born
    if own is not None:
        if own.lo is not None:
            bounds.append(("after", "birth", own.lo, f"its own stated birth ({fmt_point(own)})"))
        if own.hi is not None:
            bounds.append(("before", "birth", own.hi, f"its own stated birth ({fmt_point(own)})"))

    for kind, m, value, why in bounds:
        targets = [m] + (["floruit"] if m == "birth" and kind == "after" else [])
        changed = False
        for t in targets:
            lo, hi = win[t]
            if kind == "after" and value > lo:
                if value > hi:
                    raise Conflict(f"not before {fmt_year(math.floor(value))}: {why}; this leaves no room for the "
                                   f"window counted from relatives ({fmt_range(lo, hi)})")
                win[t][0] = value
                changed |= t in has
            if kind == "before" and value < hi:
                if value < lo:
                    raise Conflict(f"not after {fmt_year(math.ceil(value))}: {why}; this leaves no room for the "
                                   f"window counted from relatives ({fmt_range(lo, hi)})")
                win[t][1] = value
                changed |= t in has
        if changed:
            word = "before" if kind == "after" else "after"
            year = fmt_year(math.floor(value) if kind == "after" else math.ceil(value))
            extra.append(f"not {word} {year}: {why}")

    (blo, bhi), (flo, fhi) = win["birth"], win["floruit"]
    if "birth" in has and "floruit" in has:
        if blo > fhi:
            raise Disagree(f"the person would be born after its own first period: birth window {fmt_range(blo, bhi)} "
                           f"({has['birth']}), first-period window {fmt_range(flo, fhi)} ({has['floruit']})")
        bhi, flo = min(bhi, fhi), max(flo, blo)
        extra.append(f"the birth window ({fmt_range(blo, bhi)}) and the first-period window ({fmt_range(flo, fhi)}) "
                     "are different moments of one life, so they are joined, from the earliest birth to the "
                     "latest first period")
        lo, hi = blo, fhi
    elif "birth" in has:
        lo, hi = blo, bhi
    else:
        lo, hi = flo, fhi
    # A child's window never starts before a parent's (or any forefather's) reference: also the
    # imprecise ones the count passed over, such as a mother dated only by a period.
    for value, why in sorted(lows, key=lambda x: x[0]):
        if why.startswith("its own stated birth"):
            continue  # already applied above
        if value > lo:
            if value > hi or ("birth" in has and value > bhi):
                raise Conflict(f"not before {fmt_year(value)}: {why}; this leaves no room for the window counted "
                               f"from relatives ({fmt_range(lo, hi)})")
            lo = value
            if "birth" in has:
                blo = max(blo, value)
            extra.append(f"not before {fmt_year(value)}: {why}")
    if own is not None and own.hi is not None and lo > own.hi:
        # Only a first-period window gets here (a birth window is held before the bound): the
        # person was alive by the year of its stated birth bound, so the window starts by then.
        if lows and own.hi < max(v for v, _ in lows):
            raise Conflict(f"its own stated birth ({fmt_point(own)}) comes before "
                           f"{max(lows, key=lambda x: x[0])[1]}")
        lo = own.hi
        extra.append(f"the window starts no later than {fmt_year(own.hi)}: its own stated birth ({fmt_point(own)}) "
                     "means it was alive by then")

    est = finish(data, p, above, below, lo, hi, (blo, bhi) if "birth" in has else None, has, parts + extra,
                 max_gen, max((v for v, _ in lows), default=None), None)
    if fallbacks:
        est.fallback = ("the count does not meet the stated birth of " + ", ".join(dict.fromkeys(fallbacks))
                        + ", taken there from the stated dates alone")
    return est


def finish(data: Data, p: Person, above: Hit | None, below: Hit | None, lo: float, hi: float,
           birth: tuple[float, float] | None, has: dict[str, str] | None, parts: list[str], max_gen: int,
           hard_lo: float | None, hard_hi: float | None) -> Estimate:
    """Region, target, rounding: the estimate from a window. `birth` is the birth window, if there
    is one; `has` the kinds of window counted (None: the window comes from stated dates, a birth
    window); the rounded window never goes before `hard_lo` or after `hard_hi`."""
    people = data.people
    own = p.born
    floruit = has is not None and "floruit" in has
    anchors = sorted([h for h in (above, below) if h], key=lambda h: h.gens)
    region, region_from = pick_region(data, p, anchors, max_gen, (lo, hi))
    target = "period"
    tail = ". Not a date stated by any source."
    status, reason = "estimated", ""
    if region is None:
        # No region anywhere: a period cannot be written (it needs a region or a place, and an
        # invented one is never acceptable), so the birth window goes in `born`.
        target = "born"
        nowhere = f"no region on the person, its anchors or its relatives within {gens_text(max_gen)}"
        if own is not None:
            status, reason = "no-region", f"{nowhere}, and its birth is already stated ({fmt_point(own)})"
        elif birth is None:
            status, reason = "no-region", (f"{nowhere}, and the window is counted from a first period, "
                                           "not a birth, so it cannot be written as the birth")
        else:
            lo, hi = birth
            tail = (". Written as the birth (the birth window only): no region is known for this person or its "
                    "relatives, and a period needs one" + tail)

    wlo = round_outward(math.floor(lo), earlier=True)
    whi = round_outward(math.ceil(hi), earlier=False)
    if hard_lo is not None and wlo < hard_lo:
        wlo = math.ceil(hard_lo)  # rounding must not move the window before a stated bound or a parent
    if own is not None and own.hi is not None and whi > own.hi and not floruit:
        whi = own.hi
    if hard_hi is not None and whi > hard_hi:
        whi = math.floor(hard_hi)
    if wlo < CREATION:
        wlo = CREATION
        parts.append(f"start held at {fmt_year(CREATION)}, the creation of Adam")
    if whi < wlo:
        raise Disagree("window lies before the creation of Adam")

    est = Estimate(p, status, above, below, (wlo, whi), (lo, hi), region, reason=reason, target=target,
                   region_from=region_from, parts=parts, tail=tail,
                   birth_start=has is None or "birth" in has or target == "born")
    est.set_notes()
    est.flag = far_region_flag(people, p, region_from, max_gen)
    return est


def far_region_flag(people: dict[str, Person], p: Person, region_from: tuple[str, int] | None,
                    max_gen: int) -> str:
    """A region taken from a relative more than FAR_REGION steps away, while a placed relative is
    nearer (up, down, or on a side line), may be the wrong place: say so in the dry run."""
    if not region_from or region_from[1] <= FAR_REGION:
        return ""
    near = [(d, rid) for d, rid in kin(people, p.id, region_from[1] - 1) if people[rid].placed]
    if not near:
        return ""
    d, rid = min(near)
    return (f"region from {region_from[0]}, {gens_text(region_from[1])} away, while {rid} is placed "
            f"{gens_text(d)} away")


def kin(people: dict[str, Person], start: str, max_steps: int) -> list[tuple[int, str]]:
    """Every relative within max_steps along parents and children, straight or up-then-down."""
    out: dict[str, int] = {}
    heap: list[tuple[int, int, str, str]] = [(0, 0, start, start)]
    seen: set[tuple[str, int]] = set()
    while heap:
        dist, phase, pid, came = heapq.heappop(heap)
        if (pid, phase) in seen:
            continue
        seen.add((pid, phase))
        if pid != start:
            out[pid] = min(out.get(pid, dist), dist)
        if dist >= max_steps:
            continue
        p = people[pid]
        nxt = [(x, 1) for x in p.children if x != came or phase == 1]
        if phase == 0:
            nxt += [(x, 0) for x in p.parents]
        for nid, nphase in nxt:
            if nid in people and nid != start:
                heapq.heappush(heap, (dist + 1, nphase, nid, pid))
    return sorted((d, rid) for rid, d in out.items())


def estimable(p: Person) -> bool:
    """Undated, or dated only by a before/after birth (estimated inside that bound)."""
    return not p.placed or p.passable


def estimate_all(data: Data, gl: dict[tuple[str, str], GenLength], max_gen: int, refresh: bool) -> list[Estimate]:
    out = []
    for p in data.people.values():
        if estimable(p):
            est = estimate_one(data, gl, p, max_gen, refresh)
            out.append(est)
    parents_first(data, out)
    for est in out:
        if est.person.estimated and est.status not in ("estimated", "skipped"):
            if dropped(est):
                est.reason += "; its older Estimated: period is removed with --write (no region fits it any more)"
            else:
                est.reason += "; its older Estimated: period stays in the file, check it by hand"
    return out


def written_window_start(p: Person) -> int | None:
    """Start of the Estimated: window already in the file (period or birth), if it starts with a
    birth: written as the birth, counted from a relative's birth (a window joined with a first
    period starts with the birth too), or taken from the stated dates. A window counted only from
    first periods does not limit the children."""
    items = [x for x in as_list(p.raw.get("periods")) if isinstance(x, dict) and is_estimate(x)
             and ("from its born)" in x["notes"] or "from its born;" in x["notes"]
                  or "from the stated dates alone" in x["notes"])]
    whens = [x.get("when") for x in items]
    if isinstance(p.raw.get("born"), dict) and is_estimate(p.raw["born"]):
        whens.append(p.raw["born"])
    for w in whens:
        try:
            pt = parse_when(w).start
        except DateError:
            continue
        if pt is not None and pt.lo is not None:
            return pt.lo
    return None


def parents_first(data: Data, ests: list[Estimate]) -> None:
    """A child's window never starts before an estimated parent's window: the parent's estimate
    of this run, or (when it is skipped) the one already written. Repeated until nothing moves,
    so a raised parent raises its children in turn."""
    by_id = {e.person.id: e for e in ests}

    def start_of(pid: str) -> int | None:
        e = by_id.get(pid)
        if e is None:
            return None
        if e.status == "estimated":
            return e.window[0] if e.birth_start else None
        if e.status == "skipped":
            return written_window_start(e.person)
        return None

    moved = True
    while moved:
        moved = False
        for e in ests:
            if e.status != "estimated":
                continue
            for pid in e.person.parents:
                start = start_of(pid)
                if start is None or start <= e.window[0]:
                    continue
                own = e.person.born
                if start > e.window[1] or (own is not None and own.hi is not None and start > own.hi):
                    e.status, e.window = "conflict", None
                    e.reason = (f"the estimated window of its parent {pid} starts in {fmt_year(start)}, after this "
                                "window ends or after its own stated birth")
                else:
                    e.window = (start, e.window[1])
                    e.parts.append(f"not before {fmt_year(start)}: the estimated window of its parent {pid} starts then")
                    e.set_notes()
                moved = True
                break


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


def born_line(est: Estimate) -> list[str]:
    """The estimate as the person's `born` (one line), when no region is known."""
    wlo, whi = est.window
    refs = [str(r) for r in as_list(est.person.raw.get("refs"))]
    items = [f"between = [{toml_str(fmt_year(wlo))}, {toml_str(fmt_year(whi))}]", 'confidence = "low"']
    if refs:
        items.append(f"sources = {toml_value(refs)}")
    items.append(f"notes = {toml_str(est.notes)}")
    return ["born = { " + ", ".join(items) + " }\n"]


def dropped(est: Estimate) -> bool:
    """A refreshed estimate that finds no region: its older Estimated: period is removed, because
    the region it carries was taken from a relative's scene that does not fit the person."""
    return est.status == "no-region" and any(isinstance(x, dict) and is_estimate(x) for x in as_list(est.person.raw.get("periods")))


def estimate_lines(est: Estimate) -> list[str]:
    return born_line(est) if est.target == "born" else period_block(est)


PEOPLE_HEADER = re.compile(r"^\s*\[\[\s*people\s*\]\]\s*(#.*)?$")
ANY_HEADER = re.compile(r"^\s*\[")
SUBTABLE_HEADER = re.compile(r"^\s*\[\[?\s*people\s*\.")
PERIOD_HEADER = re.compile(r"^\s*\[\[\s*people\s*\.\s*periods\s*\]\]\s*(#.*)?$")
ESTIMATE_NOTES = re.compile(r'^\s*notes\s*=\s*"' + re.escape(ESTIMATE_PREFIX))
ESTIMATE_BORN = re.compile(r'^\s*born\s*=\s*\{.*\bnotes\s*=\s*"' + re.escape(ESTIMATE_PREFIX))
ANY_BORN = re.compile(r"^\s*born\s*=")
INLINE_PERIODS = re.compile(r"^\s*periods\s*=")
# a written birth goes before the first of these keys (after id, name, aliases, sex, roles)
AFTER_BORN = re.compile(r"^\s*(died|region|periods|parents|ancestors|spouses|relations|passages|groups|refs|tags|"
                        r"scope|importance|confidence|review|reviewedBy|sources|notes)\s*=")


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


def estimate_period_range(lines: list[str], start: int, end: int) -> tuple[int, int] | None:
    """Lines [i, k) of the section's Estimated: period block, if it has one."""
    for i in range(start, end):
        if PERIOD_HEADER.match(lines[i]):
            j = i + 1
            while j < end and not ANY_HEADER.match(lines[j]):
                j += 1
            k = j
            while k > i + 1 and (not lines[k - 1].strip() or lines[k - 1].lstrip().startswith("#")):
                k -= 1
            if any(ESTIMATE_NOTES.match(x) for x in lines[i:k]):
                return i, k
    return None


def plain_end(lines: list[str], start: int, end: int) -> int:
    """First line after the section's own keys (its first sub-table header, or its end)."""
    return next((n for n in range(start + 1, end) if ANY_HEADER.match(lines[n])), end)


def edit_text(text: str, edits: list[tuple[int, list[str]]]) -> str:
    """Apply (person index in file, estimate lines) edits; returns the new text.

    The lines are a period block or a one-line `born`. An older estimate of the other kind in the
    same entry is removed; one of the same kind is replaced in place.
    """
    lines = text.splitlines(keepends=True)
    if lines and not lines[-1].endswith("\n"):
        lines[-1] += "\n"
    secs = sections(lines)
    doc = tomllib.loads(text)
    if len(secs) != len(doc.get("people", [])):
        raise WriteError("could not match [[people]] headers to entries; edit by hand")
    for index, block in sorted(edits, key=lambda e: -secs[e[0]][0]):
        start, end = secs[index]
        if not block:  # no region is known any more: the older Estimated: period or birth is removed
            old_born = next((n for n in range(start, plain_end(lines, start, end)) if ESTIMATE_BORN.match(lines[n])), None)
            if old_born is not None:
                del lines[old_born]
                end -= 1
            while (old_period := estimate_period_range(lines, start, end)):  # a doubled estimate goes too
                i, k = old_period
                if i > start and not lines[i - 1].strip():
                    i -= 1
                del lines[i:k]
                end -= k - i
            continue
        as_born = ESTIMATE_BORN.match(block[0]) is not None
        old_born = next((n for n in range(start, plain_end(lines, start, end)) if ESTIMATE_BORN.match(lines[n])), None)
        old_period = estimate_period_range(lines, start, end)
        if as_born:
            if old_period:  # remove the older period block (and the blank line written before it)
                i, k = old_period
                if i > start and not lines[i - 1].strip():
                    i -= 1
                del lines[i:k]
                end -= k - i
            if old_born is not None:
                lines[old_born] = block[0]
                continue
            pend = plain_end(lines, start, end)
            if any(ANY_BORN.match(ln) for ln in lines[start:pend]):
                raise WriteError(f"entry {index} already has a `born`; edit by hand")
            at = next((n for n in range(start + 1, pend) if AFTER_BORN.match(lines[n])), None)
            if at is None:
                at = pend
                while at > start + 1 and (not lines[at - 1].strip() or lines[at - 1].lstrip().startswith("#")):
                    at -= 1
            lines[at:at] = block
            continue
        if old_born is not None:
            del lines[old_born]
            end -= 1
            old_period = estimate_period_range(lines, start, end)
        if old_period:
            i, k = old_period
            lines[i:k] = block
            continue
        pend = plain_end(lines, start, end)
        if any(INLINE_PERIODS.match(ln) for ln in lines[start:pend]):
            raise WriteError(f"entry {index} has an inline `periods = [...]`; edit by hand")
        p = end
        while p > start + 1 and (not lines[p - 1].strip() or lines[p - 1].lstrip().startswith("#")):
            p -= 1
        lines[p:p] = ["\n"] + block
    return "".join(lines)


def write_estimates(data: Data, ests: list[Estimate], only: set[Path] | None,
                    only_ids: set[str] | None = None) -> list[str]:
    """Edit files; returns messages. Each file is checked by re-parsing before it is saved.

    `only` (files) and `only_ids` (people): when either is given, only the estimates of those
    files or people are written."""
    by_file: dict[Path, list[Estimate]] = {}
    limited = only is not None or only_ids is not None
    for e in ests:
        if e.status != "estimated" and not dropped(e):
            continue
        if limited and e.person.file.resolve() not in (only or set()) and e.person.id not in (only_ids or set()):
            continue
        by_file.setdefault(e.person.file, []).append(e)
    messages = []
    for path, items in sorted(by_file.items()):
        text = data.files[path]
        try:
            new = edit_text(text, [(e.person.index, [] if dropped(e) else estimate_lines(e)) for e in items])
            doc = tomllib.loads(new)
            check_written(doc, items)
        except (WriteError, tomllib.TOMLDecodeError) as err:
            messages.append(f"NOT written {path}: {err}")
            continue
        path.write_text(new, encoding="utf-8")
        births = sum(1 for e in items if e.target == "born" and e.status == "estimated")
        gone = sum(1 for e in items if dropped(e))
        wrote = f"wrote {len(items) - gone} estimate(s) to {path}" if len(items) > gone else f"edited {path}"
        messages.append(wrote
                        + (f", removed {gone} older estimate(s) that no region fits any more" if gone else "")
                        + (f" ({births} as the birth, no region known)" if births else ""))
    return messages


def check_written(doc: dict, items: list[Estimate]) -> None:
    people = doc.get("people", [])
    for e in items:
        entry = people[e.person.index]
        if entry.get("id") != e.person.id:
            raise WriteError(f"entry {e.person.index} is not {e.person.id} after editing")
        if dropped(e):
            if any(isinstance(x, dict) and is_estimate(x) for x in as_list(entry.get("periods"))):
                raise WriteError(f"{e.person.id}: an Estimated: period is left after removing it")
            continue
        est = [x for x in as_list(entry.get("periods")) if isinstance(x, dict) and is_estimate(x)]
        born = entry.get("born")
        born_est = isinstance(born, dict) and is_estimate(born)
        if e.target == "born":
            if est or not born_est or born["notes"] != e.notes:
                raise WriteError(f"{e.person.id}: expected an Estimated: birth and no Estimated: period after editing")
        elif len(est) != 1 or est[0]["notes"] != e.notes or born_est:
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
            where = "as birth" if e.target == "born" else f"region {e.region}"
            print(f"{e.person.id:32} {window_text(e.window):26} {anchors:48} {gens}; {where}", file=out)
        print(file=out)
    flagged = [e for e in ests if e.status == "estimated" and e.flag]
    if flagged:
        print(f"Region from far away (more than {gens_text(FAR_REGION)}, with a nearer placed relative; "
              "check by hand):", file=out)
        for e in flagged:
            print(f"  {e.person.id}: {e.flag}", file=out)
        print(file=out)
    stated = [e for e in ests if e.status == "estimated" and e.fallback]
    if stated:
        print("Stated dates used instead of the count (the measured generation lengths cannot fit them; written, "
              "check by hand):", file=out)
        for e in stated:
            print(f"  {e.person.id}: {window_text(e.window)}; {e.fallback}", file=out)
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
    print(f"from stated dates: {len(stated)} (the count could not fit a stated date)", file=out)
    imprecise = sum(1 for e in ests if e.status == "estimated"
                    and any(h and not h.precise for h in (e.above, e.below)))
    print(f"estimates from an imprecise anchor (no precise one within --max-gen): {imprecise}", file=out)
    no_ref = sorted(p.id for p in data.people.values() if p.placed and p.ref is None)
    if no_ref:
        print(f"placed but no reference year, so not used as anchors (died only, a birth given only as "
              f"before/after with no period, or a writer placed through a writing; the walk passes through the "
              f"before/after ones, and they are estimated inside their bound): {', '.join(no_ref)}",
              file=out)


def main(argv: list[str] | None = None, out=sys.stdout) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--data", type=Path, default=DEFAULT_DATA, help="timeline data folder (default: data/timeline)")
    ap.add_argument("--write", action="store_true", help="edit the files (default: dry run)")
    ap.add_argument("--only", nargs="+", metavar="FILE_OR_ID",
                    help="with --write: only write the estimates of these files or person ids")
    ap.add_argument("--max-gen", type=int, default=6, help="ignore anchors more than N generations away (default 6)")
    ap.add_argument("--refresh", action="store_true", help="replace existing Estimated: periods")
    ap.add_argument("--pairs", action="store_true", help="print the parent-child pairs used to measure a generation")
    args = ap.parse_args(argv)

    data = load(args.data)
    only_files: set[Path] | None = None
    only_ids: set[str] | None = None
    if args.only:
        only_files, only_ids = set(), set()
        for item in args.only:
            if Path(item).is_file():
                only_files.add(Path(item).resolve())
            elif item in data.people:
                only_ids.add(item)
            else:
                print(f"--only: not a file or a person id: {item}", file=out)
                return 2
    errors = [f"{p.id}: {e}" for p in data.people.values() for e in p.errors]
    for e in errors:
        print(f"date not understood: {e}", file=out)
    pairs = collect_pairs(data.people)
    gl, messages = measure(pairs)
    report_lengths(gl, pairs, messages, args.pairs, out)
    print(f"spouses (used only when no blood relative is dated, and only as the first step): "
          f"{data.spouse_pairs} couple(s) with both births known within 10 years; "
          + (f"allowance ±{data.spouse_allowance} years, measured (90th percentile)" if data.spouse_measured
             else f"fewer than {MIN_PAIRS}, so a fixed allowance of ±{data.spouse_allowance} years is used")
          + "\n", file=out)
    ests = estimate_all(data, gl, args.max_gen, args.refresh)
    report(data, ests, out)
    if args.write:
        for m in write_estimates(data, ests, only_files, only_ids):
            print(m, file=out)
    else:
        print("dry run: nothing written (use --write)", file=out)
    return 0


if __name__ == "__main__":
    sys.exit(main())
