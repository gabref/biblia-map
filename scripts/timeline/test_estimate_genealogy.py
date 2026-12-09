"""Tests for estimate_genealogy.py. Run: python3 -I -m unittest discover -s scripts/timeline"""
from __future__ import annotations

import io
import tempfile
import textwrap
import tomllib
import unittest
from pathlib import Path

import estimate_genealogy as eg

def gl(gmin=20, gmax=40, **over):
    """A generation length of gmin-gmax for every (measure, era); `over` replaces some."""
    out = {(m, e): eg.GenLength(m, e, 5, gmin, gmax, source_era=e, source_measure=m, own_n=5)
           for m in eg.MEASURES for e in eg.ERAS}
    out.update(over)
    return out


GL = gl()

PLACES = """
[[places]]
id = "jerusalem"
name = "Jerusalem"
region = "judah"
"""

# Five measurable pairs, parents born 1050 BCE, ages 20 25 30 35 40: gmin 22, gmax 38.
MEASURE = "".join(
    textwrap.dedent(f"""
    [[people]]
    id = "mp{n}"
    name = "MP{n}"
    born = "1050 BCE"

    [[people]]
    id = "mc{n}"
    name = "MC{n}"
    born = "{1050 - age} BCE"
    parents = ["mp{n}"]
    """)
    for n, age in enumerate([20, 25, 30, 35, 40])
)


class Fixture:
    def __init__(self, files: dict[str, str]):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        (self.root / "people").mkdir()
        (self.root / "places").mkdir()
        (self.root / "places" / "places.toml").write_text(PLACES, encoding="utf-8")
        for name, text in files.items():
            (self.root / "people" / name).write_text(textwrap.dedent(text), encoding="utf-8")

    def data(self) -> eg.Data:
        return eg.load(self.root)

    def run(self, *args: str) -> str:
        out = io.StringIO()
        eg.main(["--data", str(self.root), *args], out=out)
        return out.getvalue()

    def text(self, name: str) -> str:
        return (self.root / "people" / name).read_text(encoding="utf-8")

    def close(self):
        self.tmp.cleanup()


def est_for(data: eg.Data, pid: str, max_gen: int = 6, refresh: bool = False) -> eg.Estimate:
    return eg.estimate_one(data, GL, data.people[pid], max_gen, refresh)


def window(est: eg.Estimate) -> tuple[str, str]:
    return eg.fmt_year(est.window[0]), eg.fmt_year(est.window[1])


class DateParsing(unittest.TestCase):
    def point(self, v):
        w = eg.parse_when(v)
        self.assertFalse(w.is_span)
        return w.start

    def test_single_year(self):
        self.assertEqual(self.point("1513 BCE"), eg.Point(-1512, -1512, "exact"))
        self.assertEqual(self.point("29 CE"), eg.Point(29, 29, "exact"))
        self.assertEqual(self.point("1 BCE").lo, 0)

    def test_era_spellings(self):
        for s in ("607 BCE", "607 B.C.E.", "607 BC", "607 a.E.V.", "607 a.C.", "607 bce"):
            self.assertEqual(self.point(s).lo, -606, s)
        for s in ("33 CE", "33 C.E.", "33 AD", "33 E.V.", "33 d.C."):
            self.assertEqual(self.point(s).lo, 33, s)

    def test_circa(self):
        for s in ("c. 1450 BCE", "ca. 1450 BCE", "circa 1450 BCE", "~1450 BCE"):
            self.assertEqual(self.point(s), eg.Point(-1449, -1449, "circa"), s)

    def test_before_after_use_the_year(self):
        before = self.point("before 1000 BCE")
        self.assertEqual(before, eg.Point(None, -999, "before"))
        self.assertEqual(before.mid(), -999)
        after = self.point("after 443 BCE")
        self.assertEqual(after, eg.Point(-442, None, "after"))
        self.assertEqual(after.mid(), -442)
        self.assertEqual(self.point("prima del 1000 a.C.").hi, -999)
        self.assertEqual(self.point("dopo il 443 a.C.").lo, -442)

    def test_between(self):
        self.assertEqual(self.point("between 60 and 65 CE"), eg.Point(60, 65, "between"))
        self.assertEqual(self.point({"between": ["60", "65 CE"]}), eg.Point(60, 65, "between"))
        p = self.point({"between": ["1774 BCE", "1767 BCE"], "confidence": "low"})
        self.assertEqual((p.lo, p.hi, p.mid(), p.width()), (-1773, -1766, -1769.5, 7))

    def test_spans(self):
        w = eg.parse_when("1657-1512 BCE")
        self.assertTrue(w.is_span)
        self.assertEqual((w.start.lo, w.end.lo), (-1656, -1511))
        w = eg.parse_when("c. 1450 BCE - c. 1120 BCE")
        self.assertEqual((w.start.qualifier, w.start.lo, w.end.lo), ("circa", -1449, -1119))
        w = eg.parse_when("2 BCE - 33 CE")
        self.assertEqual((w.start.lo, w.end.lo), (-1, 33))
        w = eg.parse_when("2-33 CE")
        self.assertEqual(w.start.lo, 2)
        w = eg.parse_when("1474 BCE - after 1467 BCE")
        self.assertEqual((w.start.lo, w.end.lo, w.end.hi), (-1473, -1466, None))
        self.assertEqual(eg.parse_when("29 to 33 CE").start_ref(), 29)

    def test_open_spans(self):
        w = eg.parse_when({"to": "1657 BCE"})
        self.assertIsNone(w.start)
        self.assertEqual(w.start_ref(), -1656)  # open start uses the known end
        w = eg.parse_when({"from": "607 BCE"})
        self.assertEqual((w.start_ref(), w.end), (-606, None))
        w = eg.parse_when({"from": {"year": "659 BCE", "alternatives": [{"year": "660 BCE", "notes": "x"}]},
                           "to": "before 1078 BCE"})
        self.assertEqual((w.start.lo, w.end.hi), (-658, -1077))

    def test_table_year(self):
        self.assertEqual(self.point({"year": "c. 625 BCE", "label": {"en": "x"}}), eg.Point(-624, -624, "circa"))

    def test_errors(self):
        for bad in ("607", "0 BCE", "607 XYZ", {"between": ["65 CE", "60 CE"]}, {"label": "x"}):
            with self.assertRaises(eg.DateError, msg=str(bad)):
                eg.parse_when(bad)

    def test_format_and_rounding(self):
        self.assertEqual(eg.fmt_year(-606), "607 BCE")
        self.assertEqual(eg.fmt_year(29), "29 CE")
        self.assertEqual(eg.fmt_year(eg.round_outward(-955, earlier=True)), "960 BCE")
        self.assertEqual(eg.fmt_year(eg.round_outward(-923, earlier=False)), "920 BCE")
        self.assertEqual(eg.fmt_year(eg.round_outward(31, earlier=True)), "30 CE")
        self.assertEqual(eg.fmt_year(eg.round_outward(31, earlier=False)), "35 CE")
        self.assertEqual(eg.fmt_year(eg.round_outward(-1, earlier=False)), "5 CE")  # 2 BCE, no "0 BCE"
        self.assertEqual(eg.fmt_year(eg.round_outward(3, earlier=True)), "5 BCE")


class Measure(unittest.TestCase):
    def test_percentile(self):
        self.assertEqual(eg.percentile([20, 25, 30, 35, 40], 0.1), 22)
        self.assertEqual(eg.percentile([20, 25, 30, 35, 40], 0.9), 38)
        self.assertEqual(eg.percentile([7], 0.9), 7)

    def test_eras(self):
        self.assertEqual(eg.era_of_year(-2370), "pre-flood")  # 2371 BCE
        self.assertEqual(eg.era_of_year(-2369), "flood-to-judges")  # 2370 BCE
        self.assertEqual(eg.era_of_year(-1099), "flood-to-judges")  # 1100 BCE
        self.assertEqual(eg.era_of_year(-1098), "kings")  # 1099 BCE

    def test_pairs_one_per_parent_and_fallback(self):
        floruit = "".join(f"""
            [[people]]
            id = "fp{n}"
            name = "FP{n}"
            periods = [{{ region = "judah", when = "c. 1000 BCE - 960 BCE" }}]

            [[people]]
            id = "fc{n}"
            name = "FC{n}"
            parents = ["fp{n}"]
            periods = [{{ region = "judah", when = "{1000 - gap} BCE" }}, {{ region = "judah", when = "800 BCE" }}]
            """ for n, gap in enumerate([10, 20, 30, 40, 50]))
        fx = Fixture({"m.toml": MEASURE + textwrap.dedent(floruit) + """
            [[people]]
            id = "old"
            name = "Old"
            born = "3000 BCE"

            [[people]]
            id = "old-son"
            name = "Old son"
            born = "2900 BCE"
            parents = ["old"]

            [[people]]
            id = "multi"
            name = "Many children"
            born = "1050 BCE"

            [[people]]
            id = "k1"
            name = "K1"
            born = "1020 BCE"
            parents = ["multi"]

            [[people]]
            id = "k2"
            name = "K2"
            born = "1010 BCE"
            parents = ["multi"]

            [[people]]
            id = "k3"
            name = "K3"
            born = "960 BCE"
            parents = ["multi"]

            [[people]]
            id = "wide"
            name = "Wide window"
            born = { between = ["1050 BCE", "1030 BCE"] }
            parents = ["mp0"]
            periods = [{ region = "judah", when = { between = ["1050 BCE", "950 BCE"] } }]

            [[people]]
            id = "bound"
            name = "Open bound"
            born = "before 1010 BCE"
            parents = ["fp0"]

            [[people]]
            id = "est"
            name = "Estimated child"
            parents = ["fp1"]
            periods = [{ region = "judah", when = "990 BCE", notes = "Estimated: test" }]

            [[people]]
            id = "same-start"
            name = "Shares the parent's scene"
            parents = ["fp2"]
            periods = [{ region = "judah", when = "1000 BCE" }]

            [[people]]
            id = "close"
            name = "Under ten years"
            parents = ["fp2"]
            periods = [{ region = "judah", when = "995 BCE" }]
            """})
        try:
            pairs = eg.collect_pairs(fx.data().people)
            birth = [x for x in pairs if x.measure == "birth"]
            floru = [x for x in pairs if x.measure == "floruit"]
            # multi's three children count once, at their median gap (30, 40, 90 -> 40)
            multi = next(x for x in birth if x.parent == "multi")
            self.assertEqual((multi.age, len(multi.children)), (40, 3))
            self.assertEqual(len(birth), 7)  # mp0-4, multi, old: wide window and open bound left out
            # estimate, same start year and a gap under 10 years left out
            self.assertEqual(sorted(x.age for x in floru), [10, 20, 30, 40, 50])
            self.assertEqual(next(x for x in floru if x.parent == "fp2").children, (("fc2", 30),))
            self.assertEqual([x.era for x in birth].count("pre-flood"), 1)
            gls, messages = eg.measure(pairs)
            g = gls[("birth", "kings")]
            self.assertEqual((g.gmin, g.gmax, g.n, g.source_era), (23, 40, 6, "kings"))
            g = gls[("floruit", "kings")]
            self.assertEqual((g.gmin, g.gmax, g.n), (14, 46, 5))
            # Flood to the judges has none: falls back to the neighbour with more pairs
            g = gls[("birth", "flood-to-judges")]
            self.assertEqual((g.source_era, g.gmin, g.own_n), ("kings", 23, 0))
            self.assertIn("used because birth gaps Flood to the judges", g.describe())
            # before the Flood: 1 pair, and its nearest era has none of its own: not usable
            self.assertFalse(gls[("birth", "pre-flood")].usable)
            self.assertTrue(any("listed, not written" in m for m in messages))
            self.assertTrue(any("using the birth range of kings and after (parents after 1100 BCE)" in m for m in messages))
        finally:
            fx.close()

    def test_same_era_other_measure_comes_first(self):
        def pairs(measure, era, n, age):
            return [eg.Pair(measure, era, f"{measure}-{era}-{i}", -1000, (("c", age + i),), age + i)
                    for i in range(n)]
        ps = pairs("birth", "kings", 1, 30) + pairs("floruit", "kings", 5, 20) \
            + pairs("birth", "flood-to-judges", 5, 60)
        gls, messages = eg.measure(ps)
        g = gls[("birth", "kings")]
        self.assertEqual((g.source_measure, g.source_era, g.gmin, g.gmax), ("floruit", "kings", 20, 24))
        self.assertIn("from first period to first period", g.describe())
        self.assertIn("used because birth gaps kings and after (parents after 1100 BCE) have only 1 pair)", g.describe())
        # no same-era range of the other measure: the neighbouring era of the same measure
        g = gls[("floruit", "flood-to-judges")]
        self.assertEqual((g.source_measure, g.source_era), ("birth", "flood-to-judges"))
        g = gls[("floruit", "pre-flood")]
        self.assertFalse(g.usable)  # neither birth gaps before the Flood nor floruit Flood to the judges
        self.assertTrue(any("listed, not written" in m for m in messages))


FAMILY = """
[[people]]
id = "top"
name = "Top"
born = "1000 BCE"

[[people.periods]]
place = "jerusalem"
when = "990-940 BCE"

[[people]]
id = "mid"
name = "Mid"
parents = ["top"]
refs = ["1 Chr 2:10"]

[[people]]
id = "low"
name = "Low"
parents = ["mid"]
refs = "1 Chr 2:11"
"""


class Windows(unittest.TestCase):
    def setUp(self):
        self.fx = None

    def tearDown(self):
        if self.fx:
            self.fx.close()

    def load(self, text: str) -> eg.Data:
        if self.fx:
            self.fx.close()
        self.fx = Fixture({"f.toml": text})
        return self.fx.data()

    def test_from_above(self):
        data = self.load(FAMILY)
        e = est_for(data, "low")
        self.assertEqual(e.status, "estimated")
        self.assertEqual((e.above.anchor, e.above.gens, e.below), ("top", 2, None))
        # -999 + 2*20 = -959, -999 + 2*40 = -919 -> 960 BCE .. 920 BCE
        self.assertEqual(window(e), ("960 BCE", "920 BCE"))
        self.assertEqual(e.region, "judah")  # the place of the anchor's longest period
        self.assertTrue(e.notes.startswith("Estimated: 2 generations below top (reference year 1000 BCE, from its born)"))
        self.assertTrue(e.notes.endswith("Not a date stated by any source."))
        self.assertEqual(window(est_for(data, "mid")), ("980 BCE", "960 BCE"))

    def test_from_below(self):
        data = self.load("""
            [[people]]
            id = "anc"
            name = "Anc"
            region = "egypt"

            [[people]]
            id = "kid"
            name = "Kid"
            parents = ["anc"]

            [[people]]
            id = "dated"
            name = "Dated"
            parents = ["kid"]

            [[people.periods]]
            region = "canaan"
            when = "c. 700 BCE - 650 BCE"
            """)
        e = est_for(data, "anc")
        self.assertEqual((e.below.anchor, e.below.gens, e.above), ("dated", 2, None))
        # reference year 700 BCE (-699, first period): -699 - 80 = -779, -699 - 40 = -739
        self.assertEqual(window(e), ("780 BCE", "740 BCE"))
        self.assertEqual(e.region, "egypt")  # the person's own region wins
        self.assertIn("2 generations above dated (reference year 700 BCE, from its first period)", e.notes)

    def test_relative_scene_region_only_when_it_overlaps_the_window(self):
        tree = """
            [[people]]
            id = "mid"
            name = "Mid"

            [[people]]
            id = "kid"
            name = "Kid"
            parents = ["mid"]
            born = "700 BCE"

            [[people]]
            id = "grandkid"
            name = "Grandkid"
            parents = ["kid"]

            [[people.periods]]
            region = "canaan"
            when = "{scene}"
            """
        # mid is one generation above kid (born 700 BCE): the window is 740-720 BCE, and kid has
        # no region, so the region would come from grandkid's scene, if the scene overlaps it
        far = est_for(self.load(tree.format(scene="c. 600 BCE - 560 BCE")), "mid")
        self.assertEqual(far.target, "born")  # the scene starts long after the window: no region
        self.assertIsNone(far.region)
        near = est_for(self.load(tree.format(scene="c. 735 BCE - 560 BCE")), "mid")
        self.assertEqual(near.region, "canaan")  # the scene runs through the window

    def test_intersection(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "grandchild"
            name = "Grandchild"
            born = "920 BCE"
            parents = ["low"]
            """)
        e = est_for(data, "low")
        # above: -959..-919; below: -919-40 = -959 .. -919-20 = -939 -> -959..-939
        self.assertEqual(window(e), ("960 BCE", "940 BCE"))
        self.assertIn("; and 1 generation above grandchild", e.notes)

    def test_conflict(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "grandchild"
            name = "Grandchild"
            born = "990 BCE"
            parents = ["low"]
            """)
        e = est_for(data, "low")
        self.assertEqual(e.status, "conflict")
        self.assertIsNone(e.window)

    def test_ancestors_only_a_bound(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "far"
            name = "Far descendant"
            ancestors = [{ person = "top" }]
            """)
        e = est_for(data, "far")
        self.assertEqual(e.status, "unreachable")
        self.assertIn("only an ancestors bound", e.reason)

    def test_ancestors_clip_a_window(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "early"
            name = "Early"
            born = "1100 BCE"

            [[people]]
            id = "late-kid"
            name = "Late kid"
            parents = ["early"]
            ancestors = [{ person = "top" }]
            """)
        e = est_for(data, "late-kid")
        # parent: -1099+20 .. -1099+40 = -1079..-1059; ancestors: after -999 + 2*20 = -959 -> conflict
        self.assertEqual(e.status, "conflict")
        data = self.load(FAMILY + """
            [[people]]
            id = "early"
            name = "Early"
            born = "1000 BCE"
            region = "judah"

            [[people]]
            id = "late-kid"
            name = "Late kid"
            parents = ["early"]
            ancestors = [{ person = "top", kind = "blood" }]
            """)
        e = est_for(data, "late-kid")
        # parent: -979..-959; ancestors: not before -959 -> -959..-959
        self.assertEqual(window(e), ("960 BCE", "960 BCE"))  # collapsed: kept
        self.assertIn("not before 960 BCE: top is an ancestor", e.notes)
        out = io.StringIO()
        eg.report(data, [e], out)
        self.assertIn("collapsed windows (from = to): 1", out.getvalue())

    def test_measure_matches_the_anchor(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "king"
            name = "King"
            born = "before 900 BCE"
            periods = [{ region = "samaria", when = "c. 880 BCE - 860 BCE" }]

            [[people]]
            id = "prince"
            name = "Prince"
            parents = ["king"]

            [[people]]
            id = "nobody"
            name = "Bound only"
            born = "after 900 BCE"

            [[people]]
            id = "nobodys-son"
            name = "Son of a bound"
            parents = ["nobody"]
            """)
        lengths = gl()
        lengths[("floruit", "kings")] = eg.GenLength("floruit", "kings", 7, 10, 15,
                                                             source_era="kings", source_measure="floruit",
                                                             own_n=7)
        # a birth anchor uses birth gaps (20-40)
        e = eg.estimate_one(data, lengths, data.people["mid"], 6, False)
        self.assertEqual(window(e), ("980 BCE", "960 BCE"))
        self.assertIn("from birth to birth, measured on 5 parent-child pairs", e.notes)
        # "before 900 BCE" is not a birth reference: the king's floruit (880 BCE) and floruit gaps
        self.assertEqual((data.people["king"].ref, data.people["king"].ref_from), (-879, "first period"))
        e = eg.estimate_one(data, lengths, data.people["prince"], 6, False)
        self.assertEqual(window(e), ("870 BCE", "865 BCE"))  # -879+10 = 870 BCE, -879+15 = 865 BCE
        self.assertIn("from first period to first period, measured on 7 parent-child pairs", e.notes)
        # "after 900 BCE" and no period: placed, but not an anchor
        self.assertTrue(data.people["nobody"].placed)
        self.assertIsNone(data.people["nobody"].ref)
        self.assertEqual(eg.estimate_one(data, lengths, data.people["nobodys-son"], 6, False).status,
                         "unreachable")

    def test_too_few_pairs_listed_not_written(self):
        data = self.load(FAMILY)
        lengths = gl()
        lengths[("birth", "kings")] = eg.GenLength("birth", "kings", 2, own_n=2)
        e = eg.estimate_one(data, lengths, data.people["low"], 6, False)
        self.assertEqual(e.status, "too-few-pairs")
        self.assertIsNone(e.window)
        self.assertIn("birth gaps / kings and after (parents after 1100 BCE)", e.reason)
        self.assertEqual(eg.write_estimates(data, [e], None), [])

    def test_walk_passes_through_before_after_births(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "bounded"
            name = "Born before"
            born = "before 960 BCE"
            parents = ["top"]

            [[people]]
            id = "bounded-son"
            name = "Son"
            parents = ["bounded"]

            [[people]]
            id = "died-only"
            name = "Died only"
            died = "900 BCE"
            parents = ["top"]

            [[people]]
            id = "died-only-son"
            name = "Son"
            parents = ["died-only"]
            """)
        self.assertTrue(data.people["bounded"].passable)
        self.assertFalse(data.people["died-only"].passable)
        e = est_for(data, "bounded-son")
        self.assertEqual((e.status, e.above.anchor, e.above.gens), ("estimated", "top", 2))
        self.assertEqual(window(e), ("960 BCE", "920 BCE"))  # counted, no extra bound
        self.assertEqual(est_for(data, "died-only-son").status, "unreachable")  # only before/after births
        # a person dated only by a bound is estimated too, inside its bound
        e = next(x for x in eg.estimate_all(data, GL, 6, False) if x.person.id == "bounded")
        self.assertEqual((e.status, window(e)), ("estimated", ("980 BCE", "960 BCE")))

    WIDE = FAMILY + """
        [[people]]
        id = "wide"
        name = "Dated by a wide window"
        parents = ["top"]
        periods = [{ region = "judah", when = { between = ["990 BCE", "900 BCE"] } }]

        [[people]]
        id = "wide-kid"
        name = "Kid"
        parents = ["wide"]

        [[people]]
        id = "lone-wide"
        name = "Wide, no dated parents"
        periods = [{ region = "egypt", when = { between = ["990 BCE", "900 BCE"] } }]

        [[people]]
        id = "lone-kid"
        name = "Kid"
        parents = ["lone-wide"]

        [[people]]
        id = "open"
        name = "Open start"
        periods = [{ region = "egypt", when = { to = "950 BCE" } }]

        [[people]]
        id = "open-kid"
        name = "Kid"
        region = "egypt"
        parents = ["open"]
        """

    def test_precise_anchor_preferred_over_a_nearer_wide_one(self):
        data = self.load(self.WIDE)
        self.assertTrue(data.people["top"].precise_ref)
        self.assertFalse(data.people["wide"].precise_ref)  # a 90-year window
        e = est_for(data, "wide-kid")
        # the walk passes through "wide" and counts from top, 2 generations up
        self.assertEqual((e.above.anchor, e.above.gens, e.above.precise), ("top", 2, True))
        self.assertEqual(window(e), ("960 BCE", "920 BCE"))
        self.assertNotIn("imprecise", e.notes)

    def test_imprecise_anchor_widens_the_window(self):
        data = self.load(self.WIDE)
        e = est_for(data, "lone-kid")
        self.assertEqual((e.above.anchor, e.above.precise), ("lone-wide", False))
        # 990 BCE + 20 = 970 BCE; 900 BCE + 40 = 860 BCE (the midpoint would give 925-905 BCE)
        self.assertEqual(window(e), ("970 BCE", "860 BCE"))
        self.assertIn("imprecise anchor: known only between 990 BCE and 900 BCE", e.notes)
        # no precise anchor within --max-gen: the nearer imprecise one is used
        e = est_for(data, "wide-kid", max_gen=1)
        self.assertEqual((e.above.anchor, e.above.precise), ("wide", False))
        self.assertEqual(window(e), ("970 BCE", "860 BCE"))
        # an open start is imprecise too; it can only be counted from the known end
        e = est_for(data, "open-kid")
        self.assertFalse(e.above.precise)
        self.assertIn("imprecise anchor: its start is open", e.notes)
        out = io.StringIO()
        eg.report(data, eg.estimate_all(data, GL, 6, False), out)
        self.assertIn("estimates from an imprecise anchor (no precise one within --max-gen): 2", out.getvalue())

    def test_walk_only_through_unplaced(self):
        data = self.load(FAMILY)
        self.assertEqual([h.anchor for h in eg.walk(data.people, "low", up=True)], ["top"])
        self.assertEqual(eg.walk(data.people, "top", up=False), [])  # top is placed: start only

    def test_max_gen(self):
        data = self.load(FAMILY)
        e = est_for(data, "low", max_gen=1)
        self.assertEqual(e.status, "too-far")
        self.assertEqual(est_for(data, "mid", max_gen=1).status, "estimated")

    def test_estimate_is_not_an_anchor(self):
        data = self.load(FAMILY.replace('refs = "1 Chr 2:11"', 'refs = "1 Chr 2:11"\n\n[[people.periods]]\n'
                                        'region = "judah"\nwhen = "900 BCE"\nnotes = "Estimated: test"'))
        self.assertFalse(data.people["low"].placed)
        self.assertTrue(data.people["low"].estimated)
        self.assertEqual(est_for(data, "low").status, "skipped")
        self.assertEqual(est_for(data, "low", refresh=True).status, "estimated")

    def test_writer_is_placed_but_no_anchor(self):
        data = self.load(FAMILY + """
            [[people]]
            id = "scribe"
            name = "Scribe"
            parents = ["mid"]
            """)
        (self.fx.root / "writings").mkdir()
        (self.fx.root / "writings" / "01.toml").write_text('book = 1\nwriters = [{ person = "scribe" }]\n')
        data = self.fx.data()
        self.assertTrue(data.people["scribe"].placed)
        self.assertIsNone(data.people["scribe"].ref)
        self.assertFalse(any(e.person.id == "scribe" for e in eg.estimate_all(data, GL, 6, False)))


def eras_gl(pre=(66, 187), mid=(30, 92), late=(20, 40)):
    """Generation lengths that differ by era, the same for both measures."""
    out = {}
    for m in eg.MEASURES:
        for e, (a, b) in zip(eg.ERAS, (pre, mid, late)):
            out[(m, e)] = eg.GenLength(m, e, 5, a, b, source_era=e, source_measure=m, own_n=5)
    return out


FLOOD_FAMILY = """
[[people]]
id = "noah"
name = "Noah"
born = "2970 BCE"

[[people]]
id = "ham"
name = "Ham"
born = { between = ["2470 BCE", "2370 BCE"] }
parents = ["noah"]

[[people]]
id = "canaan"
name = "Canaan"
born = "after 2369 BCE"
parents = ["ham"]

[[people]]
id = "heth"
name = "Heth"
parents = ["canaan"]
region = "canaan"

[[people]]
id = "japheth"
name = "Japheth"
born = "2470 BCE"
parents = ["noah"]

[[people]]
id = "gomer"
name = "Gomer"
born = { year = "after 2370 BCE", sources = ["Gen 10:1"], notes = "after the Flood" }
parents = ["japheth"]
region = "asia-minor"

[[people]]
id = "ashkenaz"
name = "Ashkenaz"
parents = ["gomer"]
region = "asia-minor"

[[people]]
id = "late"
name = "Late"
born = "after 1107 BCE"
parents = ["noah"]
"""


class Bounds(unittest.TestCase):
    """Fix 1: stated birth bounds clamp the window and propagate; each generation uses its parent's era."""

    def setUp(self):
        self.fx = Fixture({"f.toml": FLOOD_FAMILY})
        self.data = self.fx.data()
        self.gl = eras_gl()

    def tearDown(self):
        self.fx.close()

    def est(self, pid):
        return eg.estimate_one(self.data, self.gl, self.data.people[pid], 6, False)

    def test_own_after_bound_clamps_and_person_is_estimated(self):
        # Japheth 2470 BCE (-2469), pre-Flood gaps 66-187: -2403..-2282, clamped to after 2370 BCE
        self.assertTrue(self.data.people["gomer"].passable)
        e = self.est("gomer")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("2370 BCE", "2280 BCE"))
        self.assertIn("not before 2370 BCE: its own stated birth", e.notes)
        self.assertTrue(any(x.person.id == "gomer" for x in eg.estimate_all(self.data, self.gl, 6, False)))

    def test_bound_propagates_with_the_era_of_each_parent(self):
        # Gomer is now -2369..-2282 (after the Flood), so his son is counted with Flood-to-judges gaps
        e = self.est("ashkenaz")
        self.assertEqual(window(e), ("2340 BCE", "2190 BCE"))  # -2369+30 = -2339, -2282+92 = -2190
        self.assertIn("2 generations below japheth", e.notes)
        self.assertIn("at gomer: narrowed to its stated birth", e.notes)
        self.assertIn("30-92 years a generation", e.notes)

    def test_stated_window_on_the_way_wins_over_the_count(self):
        # Noah -> Ham: 2904-2783 BCE does not meet Ham's stated 2470-2370 BCE: the stated window is used
        e = self.est("heth")
        # Ham -2469..-2369 -> Canaan: pre-Flood part -2469..-2370 gives -2403..-2183, the 2370 BCE part
        # -2339..-2277: -2403..-2183, clamped after 2369 BCE: -2368..-2183; Heth: -2338..-2091
        self.assertEqual(window(e), ("2340 BCE", "2090 BCE"))
        self.assertIn("at ham: the count", e.notes)
        self.assertIn("used instead", e.notes)

    def test_rounding_never_goes_before_an_own_after_bound(self):
        e = self.est("canaan")
        self.assertEqual(e.window[0], -2368)  # 2369 BCE, not rounded out to 2370 BCE
        self.assertEqual(eg.fmt_year(e.window[0]), "2369 BCE")

    def test_own_bound_that_the_count_cannot_meet_is_a_conflict(self):
        e = self.est("late")  # born after 1107 BCE, son of a man born 2970 BCE
        self.assertEqual(e.status, "conflict")
        self.assertIn("its own stated birth", e.reason)

    def test_step_crosses_eras(self):
        g = eras_gl()
        # a parent born 2400-2300 BCE: the earliest child comes from a 2370 BCE parent (+30), the
        # latest from a 2371 BCE parent (+187)
        lo, hi, eras = eg.step(-2399, -2299, "birth", g, down=True)
        self.assertEqual((lo, hi), (-2339, -2183))
        self.assertEqual(eras, {"pre-flood", "flood-to-judges"})
        # going up from a child born 2368 BCE: a Flood-to-judges parent (2460-2398 BCE) is impossible
        # (the parent would be born before 2370 BCE), a pre-Flood one is 2555-2434 BCE
        lo, hi, eras = eg.step(-2367, -2367, "birth", g, down=False)
        self.assertEqual((lo, hi, eras), (-2554, -2433, {"pre-flood"}))


NO_REGION = MEASURE + """
[[people]]
id = "root"
name = "Root"
born = "1000 BCE"

[[people]]
id = "son"
name = "Son"
parents = ["root"]
refs = ["Gen 4:17"]

[[people]]
id = "grandson"
name = "Grandson"
parents = ["son"]

[[people]]
id = "far"
name = "Great-great-grandson with a region"
parents = ["grandson"]
region = "egypt"

[[people]]
id = "lone"
name = "Lone"
parents = ["root"]

[[people]]
id = "bounded"
name = "Bounded"
born = "after 990 BCE"
parents = ["root"]
"""


class Regions(unittest.TestCase):
    """Fix 2: a region from the nearest relative; otherwise the estimate goes in `born`."""

    def setUp(self):
        self.fx = Fixture({"a.toml": NO_REGION})

    def tearDown(self):
        self.fx.close()

    def test_region_from_the_nearest_relative_with_one(self):
        data = self.fx.data()
        e = est_for(data, "son")
        self.assertEqual((e.status, e.target, e.region), ("estimated", "period", "egypt"))
        self.assertEqual(e.region_from, ("far", 2))  # two generations down
        self.assertEqual(est_for(data, "grandson").region_from, ("far", 1))

    def test_no_region_writes_the_birth(self):
        data = self.fx.data()
        e = est_for(data, "lone")
        self.assertEqual((e.status, e.target, e.region), ("estimated", "born", None))
        self.assertIn("Written as the birth", e.notes)
        self.assertTrue(e.notes.endswith("Not a date stated by any source."))

    def test_stated_bound_and_no_region_is_not_written(self):
        e = est_for(self.fx.data(), "bounded")
        self.assertEqual(e.status, "no-region")
        self.assertIn("stated", e.reason)

    def test_floruit_window_is_not_a_birth(self):
        fx = Fixture({"a.toml": """
            [[people]]
            id = "king"
            name = "King"
            periods = [{ region = "judah", when = "900 BCE - 850 BCE" }]

            [[people]]
            id = "prince"
            name = "Prince"
            parents = ["king"]

            [[people]]
            id = "other"
            name = "Other with no region"

            [[people.periods]]
            place = "nowhere-known"
            when = "c. 880 BCE - 860 BCE"

            [[people]]
            id = "other-son"
            name = "Son"
            parents = ["other"]
            """})
        try:
            data = fx.data()
            self.assertEqual(est_for(data, "prince").region, "judah")
            e = est_for(data, "other-son")
            self.assertEqual(e.status, "no-region")
            self.assertIn("not a birth", e.reason)
        finally:
            fx.close()

    def test_born_written_read_back_and_refreshed(self):
        path = str(self.fx.root / "people" / "a.toml")
        out = self.fx.run("--write", "--only", path)
        self.assertNotIn("NOT written", out)
        doc = tomllib.loads(self.fx.text("a.toml"))
        lone = next(p for p in doc["people"] if p["id"] == "lone")
        self.assertEqual(lone["born"]["between"], ["980 BCE", "960 BCE"])
        self.assertEqual(lone["born"]["confidence"], "low")
        self.assertTrue(lone["born"]["notes"].startswith("Estimated:"))
        self.assertNotIn("periods", lone)
        self.assertIn('id = "lone"\nname = "Lone"\nborn = { between = ["980 BCE", "960 BCE"]', self.fx.text("a.toml"))
        # an estimated birth is neither a birth nor an anchor
        data = self.fx.data()
        self.assertFalse(data.people["lone"].placed)
        self.assertTrue(data.people["lone"].estimated)
        self.assertIn("skipped", self.fx.run())
        first = self.fx.text("a.toml")
        self.fx.run("--write", "--only", path, "--refresh")
        self.assertEqual(self.fx.text("a.toml"), first)
        # a region turns up: refresh moves the estimate from the birth to a period
        moved = first.replace('id = "lone"\nname = "Lone"\n', 'id = "lone"\nname = "Lone"\nregion = "judah"\n')
        (self.fx.root / "people" / "a.toml").write_text(moved, encoding="utf-8")
        self.fx.run("--write", "--only", path, "--refresh")
        lone = next(p for p in tomllib.loads(self.fx.text("a.toml"))["people"] if p["id"] == "lone")
        self.assertNotIn("born", lone)
        self.assertEqual(len([x for x in lone["periods"] if eg.is_estimate(x)]), 1)


SPOUSES = """
[[people]]
id = "husband"
name = "Husband"
born = "1000 BCE"
region = "edom"
spouses = ["wife"]

[[people]]
id = "wife"
name = "Wife"

[[people]]
id = "grandpa"
name = "Grandpa"
born = "1050 BCE"
region = "judah"

[[people]]
id = "undated-husband"
name = "Undated husband"
parents = ["grandpa"]

[[people]]
id = "second-wife"
name = "Second wife"
spouses = ["undated-husband"]

[[people]]
id = "blood-wife"
name = "Wife with a dated father"
parents = ["grandpa"]
spouses = ["husband"]

[[people]]
id = "a"
name = "A"
born = "1000 BCE"
spouses = ["b"]

[[people]]
id = "b"
name = "B"
born = "990 BCE"
"""


class Spouses(unittest.TestCase):
    """Fix 3: a spouse is a link of 0 generations, crossed only as the first step and only when no
    blood relative is dated."""

    def setUp(self):
        self.fx = Fixture({"s.toml": SPOUSES + '\n[[people]]\nid = "wifes-son"\nname = "Son"\nparents = ["wife"]\n'})
        self.data = self.fx.data()

    def tearDown(self):
        self.fx.close()

    def test_spouse_links_both_ways(self):
        self.assertIn("husband", self.data.people["wife"].spouses)
        self.assertIn("wife", self.data.people["husband"].spouses)
        self.assertEqual(self.data.spouse_pairs, 1)  # a/b: both births known

    def test_dated_spouse(self):
        e = est_for(self.data, "wife")
        self.assertEqual(e.status, "estimated")
        self.assertEqual((e.above.anchor, e.above.gens), ("husband", 0))
        self.assertEqual(window(e), ("1020 BCE", "980 BCE"))  # ±20 years
        self.assertIn("spouse of husband", e.notes)
        self.assertIn("fixed allowance", e.notes)
        self.assertEqual(e.region, "edom")

    def test_spouse_first_then_parents(self):
        e = est_for(self.data, "second-wife")
        # grandpa -1049 -> undated husband -1029..-1009 -> ±20: -1049..-989
        self.assertEqual(window(e), ("1050 BCE", "990 BCE"))
        self.assertIn("through the spouse undated-husband", e.notes)

    def test_blood_relatives_first(self):
        e = est_for(self.data, "blood-wife")
        self.assertEqual(e.above.anchor, "grandpa")  # not her husband
        self.assertNotIn("spouse", e.notes)

    def test_no_walking_on_beyond_the_spouse_hop(self):
        # the son of a wife known only through her husband: counted through his mother and her
        # husband would be two hops away from a date that is itself an allowance: not done
        self.assertEqual(est_for(self.data, "wifes-son").status, "unreachable")


SCENES = """
[[people]]
id = "levi"
name = "Levi"
born = "1000 BCE"

[[people]]
id = "izhar"
name = "Izhar"
region = "sinai"
parents = ["levi"]

[[people]]
id = "korah"
name = "Korah"
parents = ["izhar"]
periods = [{ region = "sinai", when = "900 BCE" }]

[[people]]
id = "early"
name = "Early"
parents = ["levi"]

[[people]]
id = "early-son"
name = "Son seen too early"
parents = ["early"]
periods = [{ region = "sinai", when = "1010 BCE" }]
"""


class Removal(unittest.TestCase):
    """A refresh that finds no region removes the older Estimated: period, and only that one."""

    TWO = """[[people]]
id = "a"
name = "A"

[[people.periods]]
region = "egypt"
when = "c. 800 BCE"
notes = "Written by hand."

[[people.periods]]
region = "sinai"
when = { between = ["740 BCE", "720 BCE"] }
notes = "Estimated: test. Not a date stated by any source."

[[people]]
id = "b"
name = "B"

[[people.periods]]
region = "sinai"
when = { between = ["740 BCE", "720 BCE"] }
notes = "Estimated: test. Not a date stated by any source."
"""

    def test_empty_block_removes_only_the_estimate(self):
        for index in (0, 1):  # the second entry is the last in the file
            new = eg.edit_text(self.TWO, [(index, [])])
            doc = tomllib.loads(new)
            periods = doc["people"][index].get("periods", [])
            self.assertFalse(any(eg.is_estimate(x) for x in periods))
            self.assertEqual(len(doc["people"]), 2)
        kept = tomllib.loads(eg.edit_text(self.TWO, [(0, [])]))["people"][0]["periods"]
        self.assertEqual([x["notes"] for x in kept], ["Written by hand."])
        self.assertEqual(len(tomllib.loads(eg.edit_text(self.TWO, [(0, []), (1, [])]))["people"]), 2)
        doubled = '[[people]]\nid = "d"\nname = "D"\n\n[[people.periods]]\nregion = "sinai"\nwhen = { between = ["740 BCE", "720 BCE"] }\nnotes = "Estimated: test."\n\n[[people.periods]]\nregion = "sinai"\nwhen = { between = ["740 BCE", "720 BCE"] }\nnotes = "Estimated: test."\n'
        doc = tomllib.loads(eg.edit_text(doubled, [(0, [])]))
        self.assertFalse(any(eg.is_estimate(x) for x in doc["people"][0].get("periods", [])))

    def test_empty_block_with_an_estimated_birth_in_the_same_entry(self):
        text = ('[[people]]\nid = "c"\nname = "C"\nborn = { between = ["740 BCE", "720 BCE"], '
                'notes = "Estimated: test." }\n\n[[people.periods]]\nregion = "sinai"\n'
                'when = "c. 700 BCE"\nnotes = "Written by hand."\n')
        doc = tomllib.loads(eg.edit_text(text, [(0, [])]))
        self.assertEqual(len(doc["people"][0]["periods"]), 1)

    def test_refresh_drops_an_older_period_when_no_region_fits(self):
        fx = Fixture({"a.toml": """
            [[people]]
            id = "mid"
            name = "Mid"
            born = "before 710 BCE"

            [[people.periods]]
            region = "canaan"
            when = { between = ["740 BCE", "720 BCE"] }
            role = "lived"
            notes = "Estimated: old."

            [[people]]
            id = "kid"
            name = "Kid"
            parents = ["mid"]
            born = "700 BCE"

            [[people]]
            id = "grandkid"
            name = "Grandkid"
            parents = ["kid"]

            [[people.periods]]
            region = "canaan"
            when = "c. 600 BCE - 560 BCE"
            """, "m.toml": MEASURE})
        try:
            out = fx.run("--write", "--refresh")
            self.assertIn("removed 1 older estimate", out)
            doc = tomllib.loads(fx.text("a.toml"))
            mid = next(x for x in doc["people"] if x["id"] == "mid")
            self.assertEqual(mid.get("periods", []), [])
            self.assertEqual(fx.run("--write", "--refresh").count("removed"), 0)  # a fixed point
        finally:
            fx.close()


class Scenes(unittest.TestCase):
    """Fix 4: a birth window and a first-period window are different moments of one life."""

    def setUp(self):
        self.fx = Fixture({"s.toml": SCENES})
        self.data = self.fx.data()

    def tearDown(self):
        self.fx.close()

    def test_birth_above_and_scene_below_are_joined(self):
        e = est_for(self.data, "izhar")
        # birth from Levi: -979..-959; first period from Korah's scene (900 BCE, floruit gaps):
        # -939..-919. Joined: from the earliest birth to the latest first period
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("980 BCE", "920 BCE"))
        self.assertIn("joined", e.notes)

    def test_birth_after_the_first_period_is_a_conflict(self):
        e = est_for(self.data, "early")
        self.assertEqual(e.status, "conflict")
        self.assertIn("born after", e.reason)

    def test_same_kind_conflict_names_both_anchors(self):
        fx = Fixture({"f.toml": FAMILY + """
            [[people]]
            id = "grandchild"
            name = "Grandchild"
            born = "990 BCE"
            parents = ["low"]
            """})
        try:
            e = est_for(fx.data(), "low")
            self.assertEqual(e.status, "conflict")
            self.assertIn("top", e.reason)
            self.assertIn("grandchild", e.reason)
            self.assertIn("wrong link or date", e.reason)
        finally:
            fx.close()

    def test_birth_window_written_as_born_when_mixed(self):
        fx = Fixture({"s.toml": SCENES.replace('region = "sinai"\n', '').replace('region = "sinai", ', 'place = "nowhere", ')})
        try:
            e = est_for(fx.data(), "izhar")
            self.assertEqual((e.status, e.target), ("estimated", "born"))
            self.assertEqual(window(e), ("980 BCE", "960 BCE"))  # the birth window only
        finally:
            fx.close()


SIBLINGS = """
[[people]]
id = "nahshon"
name = "Nahshon"
periods = [{ region = "sinai", when = "1500 BCE" }]

[[people]]
id = "salmon"
name = "Salmon"
parents = ["nahshon"]

[[people]]
id = "boaz"
name = "Boaz"
parents = ["salmon"]

[[people]]
id = "obed"
name = "Obed"
parents = ["boaz"]
periods = [{ region = "judah", when = { between = ["1400 BCE", "1301 BCE"] } }]

[[people]]
id = "jesse"
name = "Jesse"
born = "before 1107 BCE"
parents = ["obed"]

[[people]]
id = "david"
name = "David"
born = "1107 BCE"
parents = ["jesse"]
region = "judah"

[[people]]
id = "nethanel"
name = "Nethanel"
parents = ["jesse"]

[[people]]
id = "amnon"
name = "Amnon"
parents = ["david"]

[[people]]
id = "nethanels-son"
name = "Nethanel's son"
parents = ["nethanel"]

[[people]]
id = "top4"
name = "Top"
born = "1000 BCE"
region = "egypt"

[[people]]
id = "a4"
name = "A"
parents = ["top4"]

[[people]]
id = "b4"
name = "B"
parents = ["a4"]

[[people]]
id = "c4"
name = "C"
parents = ["b4"]

[[people]]
id = "x4"
name = "X"
parents = ["c4"]

[[people]]
id = "s4"
name = "Sibling dated by death only"
parents = ["c4"]
died = "850 BCE"
"""


class Siblings(unittest.TestCase):
    """Fix 5: up-then-down paths (siblings, cousins) and the far-region flag."""

    def setUp(self):
        self.fx = Fixture({"s.toml": SIBLINGS})
        self.data = self.fx.data()

    def tearDown(self):
        self.fx.close()

    def test_sibling_is_the_nearest_anchor(self):
        e = est_for(self.data, "nethanel")
        self.assertEqual((e.above.anchor, e.above.gens), ("david", 2))
        # David -1106 up one: -1146..-1126 (Jesse, born before 1107 BCE); down one: -1126..-1086
        self.assertEqual(window(e), ("1130 BCE", "1085 BCE"))
        self.assertEqual(e.region, "judah")
        self.assertIn("1 generation up to jesse and 1 generation down to david (a sibling)", e.notes)

    def test_cousin_through_two_steps_each_way(self):
        e = est_for(self.data, "nethanels-son")
        # up 2 (nethanel, jesse), down 1 (david): a first cousin once removed is 3 steps
        self.assertEqual((e.above.anchor, e.above.gens), ("david", 3))
        self.assertIn("2 generations up to jesse and 1 generation down to david", e.notes)

    def test_side_paths_never_start_downwards(self):
        hits = eg.walk_side(self.data.people, "jesse", 6)
        self.assertNotIn("amnon", [h.anchor for h in hits])
        self.assertEqual([h.anchor for h in eg.walk_side(self.data.people, "david", 6)], [])  # nobody dated

    def test_far_region_is_flagged(self):
        e = est_for(self.data, "x4")
        self.assertEqual((e.above.anchor, e.above.gens, e.region), ("top4", 4, "egypt"))
        self.assertIn("s4", e.flag)  # a placed sibling 2 steps away
        self.assertEqual(est_for(self.data, "a4").flag, "")
        out = io.StringIO()
        eg.report(self.data, eg.estimate_all(self.data, GL, 6, False), out)
        self.assertIn("Region from far away", out.getvalue())


class Writing(unittest.TestCase):
    FILE = MEASURE + """
# family
[[people]]
id = "top"
name = "Top"
born = "1000 BCE"
region = "judah"

[[people]]
id = "mid"
name = "Mid"
parents = ["top"]
refs = ["1 Chr 2:10", "Ruth 4:19"]

[[people.passages]]
refs = ["Matt 1:4"]
mode = "recalls"

# a comment about low
[[people]]
id = "low"
name = { en = "Low \\"quoted\\"", it = "Basso" }
parents = ["mid"]
"""

    def setUp(self):
        self.fx = Fixture({"a.toml": self.FILE, "b.toml": """
            [[people]]
            id = "other"
            name = "Other"
            parents = ["top"]
            """, "c.toml": """
            [[people]]
            id = "inline"
            name = "Inline"
            parents = ["top"]
            periods = []
            """})

    def tearDown(self):
        self.fx.close()

    def estimates(self, doc, pid):
        entry = next(p for p in doc["people"] if p["id"] == pid)
        return [x for x in entry.get("periods", []) if eg.is_estimate(x)]

    def test_insertion_keeps_valid_toml_and_other_lines(self):
        before = self.fx.text("a.toml")
        out = self.fx.run("--write", "--only", str(self.fx.root / "people" / "a.toml"))
        self.assertIn("wrote 2 estimate(s)", out)
        after = self.fx.text("a.toml")
        doc = tomllib.loads(after)
        self.assertEqual(len(self.estimates(doc, "mid")), 1)
        self.assertEqual(len(self.estimates(doc, "low")), 1)
        self.assertEqual(len(doc["people"]), len(tomllib.loads(before)["people"]))
        mid = next(p for p in doc["people"] if p["id"] == "mid")
        self.assertEqual(mid["passages"][0]["refs"], ["Matt 1:4"])
        period = self.estimates(doc, "mid")[0]
        self.assertEqual(period["sources"], ["1 Chr 2:10", "Ruth 4:19"])
        self.assertEqual((period["confidence"], period["role"], period["region"]), ("low", "lived", "judah"))
        self.assertEqual(period["when"], {"between": ["980 BCE", "960 BCE"]})  # 22-38 measured: -977..-961
        self.assertNotIn("sources", self.estimates(doc, "low")[0])  # no refs, no sources
        # only lines were added: every original line is still there, in order
        added = after.splitlines()
        it = iter(added)
        self.assertTrue(all(line in it for line in before.splitlines()))
        # the comment about low still sits right above low's header
        self.assertIn('# a comment about low\n[[people]]\nid = "low"', after)
        self.assertNotIn("Estimated:", self.fx.text("b.toml"))  # --only

    def test_inline_periods_file_not_written(self):
        out = self.fx.run("--write")
        self.assertIn("NOT written", out)
        self.assertIn("inline", out)
        self.assertNotIn("Estimated:", self.fx.text("c.toml"))  # the whole file is left alone
        self.assertIn("Estimated:", self.fx.text("a.toml"))
        self.assertIn("Estimated:", self.fx.text("b.toml"))

    def test_rerun_is_idempotent_and_refresh_replaces(self):
        a = str(self.fx.root / "people" / "a.toml")
        self.fx.run("--write", "--only", a)
        first = self.fx.text("a.toml")
        out = self.fx.run("--write", "--only", a)
        self.assertEqual(self.fx.text("a.toml"), first)
        self.assertIn("skipped: 2", out)
        self.fx.run("--write", "--only", a, "--refresh")
        self.assertEqual(self.fx.text("a.toml"), first)  # same data, same block, same place
        # change the anchor: refresh replaces the period in place, keeping one
        moved = first.replace('id = "top"\nname = "Top"\nborn = "1000 BCE"', 'id = "top"\nname = "Top"\nborn = "800 BCE"')
        self.assertNotEqual(moved, first)
        (self.fx.root / "people" / "a.toml").write_text(moved, encoding="utf-8")
        self.fx.run("--write", "--only", a, "--refresh")
        doc = tomllib.loads(self.fx.text("a.toml"))
        mids = self.estimates(doc, "mid")
        self.assertEqual(len(mids), 1)
        self.assertEqual(mids[0]["when"], {"between": ["780 BCE", "760 BCE"]})

    def test_only_accepts_person_ids(self):
        out = self.fx.run("--write", "--only", "mid", "other")
        self.assertIn("wrote 1 estimate(s)", out)
        doc = tomllib.loads(self.fx.text("a.toml"))
        self.assertEqual(len(self.estimates(doc, "mid")), 1)
        self.assertEqual(self.estimates(doc, "low"), [])  # same file, not named
        self.assertIn("Estimated:", self.fx.text("b.toml"))

    def test_only_mixes_files_and_ids_and_rejects_unknown(self):
        out = self.fx.run("--write", "--only", str(self.fx.root / "people" / "b.toml"), "low")
        doc = tomllib.loads(self.fx.text("a.toml"))
        self.assertEqual((len(self.estimates(doc, "mid")), len(self.estimates(doc, "low"))), (0, 1))
        self.assertIn("Estimated:", self.fx.text("b.toml"))
        before = self.fx.text("a.toml")
        out = self.fx.run("--write", "--refresh", "--only", "nobody-at-all")
        self.assertIn("--only: not a file or a person id: nobody-at-all", out)
        self.assertEqual(self.fx.text("a.toml"), before)

    def test_dry_run_writes_nothing(self):
        before = self.fx.text("a.toml")
        out = self.fx.run("--pairs")
        self.assertEqual(self.fx.text("a.toml"), before)
        self.assertIn("dry run", out)
        self.assertIn("mp0: 20  (mc0 20)", out)
        self.assertIn("kings and after (parents after 1100 BCE): 5 pairs; 22-38 years", out)
        self.assertIn("collapsed windows (from = to): 0", out)
        self.assertIn("estimated: 4", out)


class ParentsFirst(unittest.TestCase):
    """v6 (a): a child's window never starts before any parent's window or reference."""

    def setUp(self):
        self.fx = None

    def tearDown(self):
        if self.fx:
            self.fx.close()

    def load(self, text: str) -> eg.Data:
        self.fx = Fixture({"f.toml": text})
        return self.fx.data()

    def test_mother_dated_by_a_period_bounds_the_child(self):
        # the father (precise) is the anchor: -999+20..-999+40 = 980-960 BCE; the mother's period
        # starts after 970 BCE, so the son cannot be born before then
        data = self.load("""
            [[people]]
            id = "father"
            name = "Father"
            born = "1000 BCE"
            region = "judah"

            [[people]]
            id = "mother"
            name = "Mother"

            [[people.periods]]
            region = "judah"
            when = { from = "after 970 BCE", to = "before 900 BCE" }

            [[people]]
            id = "son"
            name = "Son"
            parents = ["father", "mother"]
            """)
        e = est_for(data, "son")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(e.above.anchor, "father")
        self.assertEqual(window(e), ("970 BCE", "960 BCE"))
        self.assertIn("not before 970 BCE: mother, a parent", e.notes)

    def mid_estimated(self, note: str) -> eg.Data:
        return self.load(FAMILY.replace('refs = ["1 Chr 2:10"]', 'refs = ["1 Chr 2:10"]\n\n'
                                        '[[people.periods]]\nregion = "judah"\n'
                                        'when = { between = ["950 BCE", "930 BCE"] }\nrole = "lived"\n'
                                        f'confidence = "low"\nnotes = "Estimated: {note}"\n'))

    def test_estimated_parent_window_floors_the_child(self):
        # mid's written estimate is a birth window (counted from a born anchor)
        data = self.mid_estimated("1 generation below top (reference year 1000 BCE, from its born), by hand.")
        ests = {e.person.id: e for e in eg.estimate_all(data, GL, 6, False)}
        self.assertEqual(ests["mid"].status, "skipped")
        e = ests["low"]
        # counted through mid: 960-920 BCE; mid's estimate starts in 950 BCE
        self.assertEqual(window(e), ("950 BCE", "920 BCE"))
        self.assertIn("not before 950 BCE: the estimated window of its parent mid starts then", e.notes)
        self.assertTrue(e.notes.endswith("Not a date stated by any source."))

    def test_estimated_first_period_window_of_a_parent_does_not_floor(self):
        # PM ruling: only a parent's birth (stated or estimated) limits the child's start
        data = self.mid_estimated("1 generation above x (reference year 900 BCE, from its first period), by hand.")
        e = {e.person.id: e for e in eg.estimate_all(data, GL, 6, False)}["low"]
        self.assertEqual(window(e), ("960 BCE", "920 BCE"))
        self.assertNotIn("its parent mid", e.notes)

    def test_parent_scene_with_a_closed_start_does_not_limit(self):
        # a scene shows the parent alive, not that the children came after it (Korah, Ex 6:24)
        data = self.load("""
            [[people]]
            id = "father"
            name = "Father"
            born = "1000 BCE"
            region = "judah"

            [[people]]
            id = "mother"
            name = "Mother"

            [[people.periods]]
            region = "judah"
            when = "970 BCE - 940 BCE"

            [[people]]
            id = "son"
            name = "Son"
            parents = ["father", "mother"]
            """)
        e = est_for(data, "son")
        self.assertEqual(window(e), ("980 BCE", "960 BCE"))
        self.assertNotIn("mother", e.notes)


KETURAH = """
[[people]]
id = "abraham"
name = "Abraham"
born = "2018 BCE"
region = "canaan"

[[people]]
id = "keturah"
name = "Keturah"
spouses = ["abraham"]

[[people.periods]]
region = "canaan"
when = { from = "after 1881 BCE", to = "before 1843 BCE" }

[[people]]
id = "zimran"
name = "Zimran"
parents = ["abraham", "keturah"]
born = { year = "before 1843 BCE", sources = ["Gen 25:1-2"] }

[[people]]
id = "judah"
name = "Judah"
born = { between = ["1774 BCE", "1767 BCE"] }
region = "canaan"

[[people]]
id = "perez"
name = "Perez"
born = "before 1728 BCE"
parents = ["judah"]

[[people]]
id = "hamul"
name = "Hamul"
born = "before 1728 BCE"
parents = ["perez"]
region = "egypt"

[[people]]
id = "hamuls-son"
name = "Son of Hamul"
parents = ["hamul"]
region = "egypt"
"""


class StatedBounds(unittest.TestCase):
    """v6 (b), (e): a stated birth bound wins over the measured generation length."""

    def setUp(self):
        self.fx = Fixture({"f.toml": KETURAH})
        self.data = self.fx.data()
        self.gl = eras_gl()  # Flood to the judges: 30-92 years

    def tearDown(self):
        self.fx.close()

    def est(self, pid):
        return eg.estimate_one(self.data, self.gl, self.data.people[pid], 6, False)

    def test_keturahs_son_between_his_mother_and_his_fathers_death(self):
        # counted from Abraham: 1988-1926 BCE, before Keturah's period (after 1881 BCE): the count
        # cannot fit, so the window runs between the stated dates
        e = self.est("zimran")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("1881 BCE", "1843 BCE"))
        self.assertTrue(e.fallback)
        self.assertIn("with no generation length counted", e.notes)
        self.assertIn("not before 1881 BCE: keturah, a parent", e.notes)
        self.assertIn("not after 1843 BCE: its own stated birth (before 1843 BCE)", e.notes)

    def test_gen46_grandson_inside_his_stated_bound(self):
        # Judah 1771 BCE + 2 x 30 = 1711 BCE at the earliest, but Hamul was born before 1728 BCE
        e = self.est("hamul")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("1774 BCE", "1728 BCE"))
        self.assertTrue(e.fallback)
        self.assertEqual(e.region, "egypt")

    def test_parent_whose_child_has_a_stated_bound(self):
        e = self.est("perez")  # the count (1740-1728 BCE) leaves no shortest generation before Hamul's 1728 BCE
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("1774 BCE", "1728 BCE"))
        self.assertTrue(e.fallback)

    def test_count_goes_on_from_the_stated_bound(self):
        # at Hamul the count misses "before 1728 BCE": Hamul is taken as 1774-1728 BCE, then +30..+92
        e = self.est("hamuls-son")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(window(e), ("1745 BCE", "1635 BCE"))
        self.assertIn("at hamul: the count", e.notes)
        self.assertTrue(e.fallback)

    def test_fallback_listed_in_the_dry_run(self):
        fx = Fixture({"f.toml": MEASURE + KETURAH})  # measured pairs, so the report has lengths to use
        try:
            out = fx.run()
        finally:
            fx.close()
        self.assertIn("Stated dates used instead of the count", out)
        self.assertIn("  zimran:", out)
        self.assertIn("from stated dates: ", out)

    def test_before_bound_moves_a_first_period_window_back(self):
        fx = Fixture({"f.toml": """
            [[people]]
            id = "mary"
            name = "Mary"

            [[people.periods]]
            region = "galilee"
            when = "c. 20 CE - c. 60 CE"

            [[people]]
            id = "joses"
            name = "Joses"
            parents = ["mary"]
            born = { year = "before 33 CE", sources = ["Mark 15:40"] }
            """})
        try:
            data = fx.data()
            e = est_for(data, "joses")
            # counted 40-60 CE (first period to first period), but he was alive in 33 CE
            self.assertEqual(e.status, "estimated")
            self.assertEqual(window(e), ("30 CE", "60 CE"))
            self.assertIn("starts no later than 33 CE: its own stated birth (before 33 CE)", e.notes)
        finally:
            fx.close()


class ExiledRegion(unittest.TestCase):
    """v6 (c): a region is not copied from an exile or a prison."""

    TEXT = """
        [[people]]
        id = "grandpa"
        name = "Grandpa"
        region = "israel"

        [[people]]
        id = "deported"
        name = "Deported"
        parents = ["grandpa"]

        [[people.periods]]
        region = "assyria"
        when = "c. 740 BCE"
        role = "exiled"

        [[people]]
        id = "jailed"
        name = "Jailed"
        periods = [{ region = "babylon", when = "c. 600 BCE", role = "imprisoned" }]

        [[people]]
        id = "son"
        name = "Son"
        parents = ["deported"]

        [[people]]
        id = "jailers-son"
        name = "Jailer's son"
        parents = ["jailed"]
        """

    def setUp(self):
        self.fx = Fixture({"f.toml": self.TEXT})
        self.data = self.fx.data()

    def tearDown(self):
        self.fx.close()

    def test_next_relative_gives_the_region(self):
        e = est_for(self.data, "son")
        self.assertEqual(e.status, "estimated")
        self.assertEqual(e.region, "israel")
        self.assertEqual(e.region_from, ("grandpa", 2))

    def test_no_other_region_writes_no_region(self):
        e = est_for(self.data, "jailers-son")
        self.assertIsNone(e.region)
        self.assertEqual(e.target, "born")


if __name__ == "__main__":
    unittest.main()
