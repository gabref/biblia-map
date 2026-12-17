"""Offline checks for the Insight refresh command."""
import datetime
import json
import re
import tomllib
import unittest
from unittest.mock import patch

import refresh_insight as insight


class Sections(unittest.TestCase):
    def setUp(self):
        self.lines = insight.paragraphs("""
            <nav>Other material</nav>
            <article class="pub-it-1" lang="en">
            <h1>EXAMPLE</h1><p>Shared introduction</p>
            <p><strong>1.</strong> First <a href="#">person</a>.</p>
            <p>More&nbsp;about him.</p>
            <p><strong>2, 3.</strong> Joint section.</p>
            <p><strong>4.</strong> Another person.</p>
            <p>Individual topic. Some words.</p><p>Next topic. Unrelated.</p>
            </article><p>Footer</p>""")

    def test_only_the_requested_person(self):
        self.assertEqual(insight.measure({"section": 1}, self.lines)["words"], 5)
        row = {"section": 4, "start": "Individual topic.", "until": "Next topic."}
        self.assertEqual(insight.measure(row, self.lines)["words"], 4)
        for missing in [None, 2, 3, 5]:
            with self.assertRaises(ValueError):
                insight.measure({"section": missing}, self.lines)

    def test_wrong_publication_or_changed_identity_stops_refresh(self):
        with self.assertRaises(ValueError):
            insight.paragraphs('<article lang="en"><h1>Example</h1></article>')
        row = insight.measure({"section": 1}, self.lines)
        with self.assertRaises(ValueError):
            insight.measure(row, self.lines[:2] + [("p", "1. Someone else")] + self.lines[3:])

    def test_read_a_shared_url_once_and_refuse_duplicate_sections(self):
        rows = [dict(id="a", url="example", section=1), dict(id="b", url="example", section=4)]
        with patch.object(insight, "fetch", return_value=self.lines) as fetch:
            self.assertEqual([r["words"] for r in insight.refresh(rows)], [5, 9])
            fetch.assert_called_once_with("example")
            with self.assertRaises(ValueError):
                insight.refresh([rows[0], rows[0]])

    def test_snapshot_only_credits_main_roster_and_unique_sections(self):
        main = {p["id"] for f in (insight.DATA.parent / "timeline/people").rglob("*.toml")
                if not re.search(r"-b[0-9]+$", f.stem)
                for p in tomllib.loads(f.read_text())["people"]}
        rows = json.loads(insight.DATA.read_text())
        self.assertTrue(rows)
        ids = [row["id"] for row in rows]
        self.assertEqual(ids, sorted(set(ids)))
        self.assertTrue(set(ids) <= main)
        sections = set()
        for row in rows:
            key = row["url"], row["section"], row.get("start")
            self.assertNotIn(key, sections)
            sections.add(key)
            self.assertRegex(row["url"], r"^https://wol\.jw\.org/en/wol/d/r1/lp-e/\d+$")
            self.assertRegex(row["identity"], r"^[0-9a-f]{16}$")
            self.assertGreater(row["words"], 0)
            datetime.date.fromisoformat(row["fetched"])

    def test_unambiguous_articles_exclude_the_title(self):
        self.assertEqual(insight.measure({"section": None}, self.lines[:2])["words"], 2)


if __name__ == "__main__":
    unittest.main()
