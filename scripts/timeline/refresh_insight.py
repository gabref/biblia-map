#!/usr/bin/env python3
"""Refresh the reviewed English Insight sections. See docs/timeline/importance.md."""
import datetime
import hashlib
import html
import json
from pathlib import Path
import re
import time
import urllib.request

DATA = Path(__file__).resolve().parents[2] / "data/insight-people.json"


def text(fragment):
    return " ".join(html.unescape(re.sub(r"<[^>]*>", "", fragment)).split())


def paragraphs(page):
    """Extract the English publication body, excluding the site's navigation and page numbers."""
    article = re.search(r'<article\b[^>]*\bpub-it-[12]\b[^>]*lang="en"[^>]*>(.*?)</article>', page, re.S)
    if not article:
        raise ValueError("expected an English Insight article")
    result = []
    for tag, contents in re.findall(r'<(h[1234]|p)\b[^>]*>(.*?)</\1>', article[1], re.S):
        line = text(contents)
        if line:
            result.append((tag, line))
    if not result or result[0][0] != "h1":
        raise ValueError("missing article title")
    return result


def words(line):
    return sum(any(c.isalnum() for c in token) for token in line.split())


def fetch(url):
    if not re.fullmatch(r"https://wol\.jw\.org/en/wol/d/r1/lp-e/\d+", url):
        raise ValueError(f"unexpected publication URL {url}")
    request = urllib.request.Request(url, headers={"User-Agent": "BibliaMap article word count"})
    for delay in [1, 10, 30]:
        time.sleep(delay)
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                if response.url != url:
                    raise ValueError(f"redirected to {response.url}")
                return paragraphs(response.read().decode("utf-8"))
        except OSError:
            if delay == 30:
                raise


# A joint section such as “26, 27.” ends its predecessor but cannot be
# assigned to either individual.
NUMBER = re.compile(r"^(\d+(?:, \d+)*)\.\s+")


def section(lines, row):
    body = [line for _, line in lines[1:]]
    starts = [(i, m[1]) for i, line in enumerate(body) if (m := NUMBER.match(line))]
    number = row["section"]
    if number is not None:
        start, = [i for i, label in starts if label == str(number)]
        end = next((i for i, _ in starts if i > start), len(body))
        body = body[start:end]
        body[0] = NUMBER.sub("", body[0])
    elif starts:
        raise ValueError("numbered article needs a reviewed section")
    if "start" in row:
        first, = [i for i, line in enumerate(body) if line.startswith(row["start"])]
        body = body[first:]
    if "until" in row:
        last, = [i for i, line in enumerate(body) if line.startswith(row["until"])]
        body = body[:last]
    if not body:
        raise ValueError("empty section")
    return body


def measure(row, lines):
    body = section(lines, row)
    # Do not silently credit a different person after a heading or numbering change.
    identity = lines[0][1] + "\n" + body[0][:24]
    fingerprint = hashlib.sha256(identity.encode()).hexdigest()[:16]
    if row.get("identity", fingerprint) != fingerprint:
        raise ValueError("section opening changed, review before refreshing")
    return dict(row, identity=fingerprint, words=sum(map(words, body)),
                fetched=datetime.date.today().isoformat())


def refresh(rows):
    by_url = {}
    seen = set()
    for row in rows:
        key = (row["url"], row["section"], row.get("start"))
        if key in seen:
            raise ValueError(f"duplicate section for {row['id']}")
        seen.add(key)
        by_url.setdefault(row["url"], []).append(row)
    result = {}
    for url, group in by_url.items():
        lines = fetch(url)
        for row in group:
            try:
                if row["id"] in result:
                    raise ValueError("duplicate person")
                result[row["id"]] = measure(row, lines)
            except ValueError as exc:
                raise ValueError(f"{row['id']} at {url}: {exc}") from exc
    return [result[key] for key in sorted(result)]


def write(rows):
    # One row per person keeps future word count changes easy to review.
    output = "[\n" + ",\n".join("  " + json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n"
    temp = DATA.with_suffix(".json.new")
    temp.write_text(output, encoding="utf-8")
    temp.replace(DATA)


if __name__ == "__main__":
    updated = refresh(json.loads(DATA.read_text(encoding="utf-8")))
    write(updated)
    print(f"Refreshed {len(updated)} people in {DATA}")
