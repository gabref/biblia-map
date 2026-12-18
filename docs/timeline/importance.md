# Person importance

The offline compiler uses the full roster to calculate one score per person before filtering by review status. The validator rejects `importance` on a person. Events and places retain their explicit grades. Both the map picker and the family tree use the resulting grade.

```
score = named verses + (local research words + Insight words) / 150
```

The minima are 6 for normal and 15 for major. Below 6 is minor. Both `THRESHOLDS` and `WORDS_PER_VERSE` live in `crates/bibliamap-timeline/src/compile/density.rs` with `importance()`. The original verse distribution dropped from 80 people at five verses to 37 at six. Fifteen included the top 4.4% by verse count. We kept both boundaries when adding article credit. At 150 words per verse, the apostle John's 2,160 words add 14.4 points to 35 attributed verses. David's 4,061 words add about 27 to 899 verses. The compiler calculates the tier from the original score and rounds only the published `importanceScore` to two decimals. This keeps the people files smaller and makes scores that round to the same hundredth tie within a tier. When individual children compete for one tree label, the higher tier comes first, then the higher score, then the smaller ID in code unit order.

## Named verses

The source is the 66 English NWT books in `frontend/public/generated/nwt/verse-text`. Strip ʹ and · and match case-sensitive whole names or aliases, preserving hyphens. A verse counts at most once per person. Prefer a full phrase to the first name of a qualified form such as Mary Magdalene. Parenthetical qualifiers are editorial.

Unique names count throughout the text. For a shared name prefer the narrowest covering personal reference. Otherwise use the chapter span bounded by ranges or multiple references in the same book. A lone verse gives no wider span. Skip unclaimed mentions and ambiguous ties, except when there are enough name occurrences for all equally specific direct claims.

For example, the references at Colossians 1:1 and 4:12 cover the intervening chapters for Jesus. The direct reference to Jesus called Justus at 4:11 takes priority there. The phrase “Simon Peter” takes precedence over a chapter span for Simon, the father of Judas. The letters of John credit their writer in the writings records. Their opening verses do not name John.

Group and place names and common ambiguous words require personal references. For the tribal ancestors with references in Genesis 29–48, include this family narrative but stop before the tribal pronouncements. The compiler lists collective uses of Israel and Jacob inside the Genesis references separately. These rules can undercount people with sparse references.

## Local research

The compiler uses each article's rendered English body, including headings, table cells and link labels. Count whitespace-separated tokens containing a letter or digit. Markdown syntax and link destinations add no words. Divide by the number of distinct people in the union of `about` and entry links in any translation. Resolve former IDs first. Places, events and repeated links do not dilute the shares. An article without an English body contributes zero. Recompiling picks up new articles and people automatically, including people known only through genealogies.

## English Insight snapshot

Run the following command at the repository root with Python 3.11 or newer.

```sh
python3 scripts/timeline/refresh_insight.py
```

The command refreshes the reviewed selections in `data/insight-people.json`. It reads each distinct English [Insight](https://wol.jw.org/en/wol/library/r1/lp-e/all-publications/insight) URL once, serially, with a one-second pause and longer waits on retries. It stores counts and provenance only. No credentials or additional packages are needed. A fetch or section error leaves the previous snapshot in place. The Rust compiler embeds this local file and never contacts the site.

Each row records the person ID, opened URL, numbered section (null for a single subject), optional paragraph boundaries, an identity check, words and fetch date. Count the article's paragraphs and subheadings, excluding the title. For numbered articles omit the shared introduction, section number and other sections. A joint number ends the previous section. A `start` prefix includes that paragraph, an `until` prefix excludes it. The identity check hashes the title and first 24 characters of the selected text so that changed openings require review.

The initial roster uses the main people files including `world/`, excluding the numbered `-bNN.toml` batches. To add a person, open the relevant entry from the alphabetical index and compare the section with the person's references and family. Only add an unambiguous selection. Supply `id`, `url`, `section` and any necessary boundaries, then refresh. Remove an existing `identity` only after checking a changed opening. Unmatched people receive zero Insight words.

## Rebuild and audit

```sh
cargo run -q -p bibliamap-timeline --offline -- check --strict
cargo run -q -p bibliamap-timeline --offline -- compile --out frontend/public/generated/timeline
cargo test -q -p bibliamap-timeline --offline --lib density_scores -- --nocapture
python3 scripts/timeline/test_refresh_insight.py
```

The audit prints the ID, named verses, local share, Insight words, score and grade in ID order.
