//! The guide's small Markdown subset. All source text goes through HTML escaping.

use std::{fmt::Write as _, sync::LazyLock};

use reqwest::Url;

use super::{html::escape, research::valid_id};

static SOURCE: LazyLock<Url> = LazyLock::new(|| {
   Url::parse("https://github.com/gabref/biblia-map/blob/main/docs/timeline/chronology-guide.md")
      .expect("static guide source URL")
});

fn safe_href(href: &str) -> Option<String> {
   if href.is_empty()
      || href.starts_with("//")
      || href.contains('\\')
      // This subset does not decode Markdown character references in destinations.
      || href.contains("&#")
      || href.chars().any(|c| c.is_whitespace() || c.is_control())
   {
      return None;
   }
   if let Some((scheme, _)) = href.split(['/', '?', '#']).next()?.split_once(':') {
      return if scheme.eq_ignore_ascii_case("https") || scheme.eq_ignore_ascii_case("http") {
         Url::parse(href).ok().map(String::from)
      } else {
         None
      };
   }
   // Source-relative paths point at files in the repository, not the admin router.
   if href.starts_with(['/', '#', '?']) {
      Some(href.to_owned())
   } else {
      SOURCE.join(href).ok().map(String::from)
   }
}

fn link_target(target: &str) -> Option<(&str, &str)> {
   let mut depth = 0;
   for (i, byte) in target.bytes().enumerate() {
      match byte {
         b'(' => depth += 1,
         b')' if depth == 0 => return Some((&target[..i], &target[i + 1..])),
         b')' => depth -= 1,
         _ => {}
      }
   }
   None
}

fn inlines(out: &mut String, mut text: &str, entries: bool) {
   while !text.is_empty() {
      if text.starts_with('`') {
         let count = text.bytes().take_while(|&b| b == b'`').count();
         if count == 1
            && let Some((code, rest)) = text[1..].split_once('`')
            && !rest.starts_with('`')
         {
            let attr = if entries && valid_id(code) {
               " class=\"guide-entry\""
            } else {
               ""
            };
            write!(out, "<code{attr}>{}</code>", escape(code)).unwrap();
            text = rest;
            continue;
         }
         out.push_str(&text[..count]);
         text = &text[count..];
         continue;
      }

      if let Some(link) = text.strip_prefix('[').or_else(|| text.strip_prefix("!["))
         && let Some((label, target)) = link.split_once("](")
         && !label.contains(['[', ']'])
         && let Some((href, rest)) = link_target(target)
      {
         if !text.starts_with('!')
            && let Some(href) = safe_href(href)
         {
            let external = href.starts_with("https://") || href.starts_with("http://");
            let (attrs, suffix) = if external {
               (
                  " target=\"_blank\" rel=\"noopener noreferrer\"",
                  "<span aria-hidden=\"true\"> ↗</span><span class=\"visually-hidden\"> (si apre in una nuova scheda)</span>",
               )
            } else {
               ("", "")
            };
            write!(
               out,
               "<a href=\"{}\"{attrs}>{}{suffix}</a>",
               escape(&href),
               escape(label)
            )
            .unwrap();
         } else {
            out.push_str(&escape(&text[..text.len() - rest.len()]));
         }
         text = rest;
         continue;
      }

      if let Some(marker) = ["**", "*"]
         .into_iter()
         .find(|marker| text.starts_with(marker))
         && let Some((label, rest)) = text[marker.len()..].split_once(marker)
         && !label.is_empty()
      {
         let tag = if marker.len() == 2 { "strong" } else { "em" };
         write!(out, "<{tag}>{}</{tag}>", escape(label)).unwrap();
         text = rest;
         continue;
      }

      // Find the next ASCII delimiter after the first (possibly multibyte) character.
      let first = text.chars().next().unwrap().len_utf8();
      let end = text[first..]
         .find(['`', '[', '!', '*'])
         .map_or(text.len(), |i| first + i);
      out.push_str(&escape(&text[..end]));
      text = &text[end..];
   }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum List {
   Ordered,
   Unordered,
}

fn list_item(line: &str) -> Option<(List, u32, &str)> {
   if let Some(rest) = ["- ", "* ", "+ "]
      .into_iter()
      .find_map(|p| line.strip_prefix(p))
   {
      return Some((List::Unordered, 1, rest));
   }
   let (number, rest) = line.split_once(". ")?;
   if !number.is_empty() && number.bytes().all(|b| b.is_ascii_digit()) {
      Some((List::Ordered, number.parse().ok()?, rest))
   } else {
      None
   }
}

fn heading(line: &str) -> Option<(usize, &str)> {
   let level = line.bytes().take_while(|&b| b == b'#').count();
   (1..=6).contains(&level).then_some(())?;
   Some((level, line[level..].strip_prefix(' ')?))
}

fn section_key(level: usize, text: &str) -> Option<char> {
   let (key, _) = text.split_once(". ")?;
   match (level, key.as_bytes()) {
      (2, [key @ b'A'..=b'D']) => Some(char::from(*key)),
      _ => None,
   }
}

fn block_start(line: &str) -> bool {
   line.trim().is_empty()
      || heading(line).is_some()
      || list_item(line).is_some()
      || line.starts_with("> ")
}

pub(super) fn render(source: &str) -> String {
   let mut out = String::new();
   let mut lines = source.lines().peekable();
   let mut title = false;
   let mut jumps = source
      .lines()
      .filter_map(|line| {
         let (level, text) = heading(line)?;
         section_key(level, text)
      })
      .peekable();
   while let Some(line) = lines.next() {
      if line.trim().is_empty() {
         continue;
      }
      if let Some((level, text)) = heading(line) {
         if let Some(key) = section_key(level, text) {
            if jumps.peek().is_some() {
               out.push_str("<nav class=\"guide-jumps\" aria-label=\"Sezioni della guida\">");
               for key in jumps.by_ref() {
                  write!(out, "<a href=\"#guide-section-{key}\">Sezione {key}</a>").unwrap();
               }
               out.push_str("</nav>\n");
            }
            write!(out, "<h2 id=\"guide-section-{key}\" tabindex=\"-1\">").unwrap();
         } else if level == 1 && !title {
            title = true;
            out.push_str("<h1 id=\"guide-title\">");
         } else {
            write!(out, "<h{level}>").unwrap();
         }
         inlines(&mut out, text, false);
         writeln!(out, "</h{level}>").unwrap();
      } else if let Some((kind, start, mut item)) = list_item(line) {
         match kind {
            List::Ordered => writeln!(out, "<ol start=\"{start}\">").unwrap(),
            List::Unordered => out.push_str("<ul>\n"),
         }
         let mut indent = line.len() - item.len();
         loop {
            out.push_str("<li>\n<p>");
            // The lead includes the step title and its first bit of prose.
            inlines(&mut out, item, false);
            out.push_str("</p>\n");
            while let Some(text) = lines.peek().and_then(|next| {
               let text = next.trim_start_matches(' ');
               (next.len() - text.len() >= indent && !text.is_empty()).then_some(text)
            }) {
               lines.next();
               let entries = text.starts_with("Voci:");
               let class = if entries {
                  " class=\"guide-entries\""
               } else {
                  ""
               };
               write!(out, "<p{class}>").unwrap();
               inlines(&mut out, text, entries);
               out.push_str("</p>\n");
            }
            out.push_str("</li>\n");
            while lines.peek().is_some_and(|next| next.trim().is_empty()) {
               lines.next();
            }
            let Some((next_kind, _, next_item)) = lines.peek().and_then(|next| list_item(next))
            else {
               break;
            };
            if next_kind != kind {
               break;
            }
            item = next_item;
            indent = lines.next().unwrap().len() - item.len();
         }
         out.push_str(match kind {
            List::Ordered => "</ol>\n",
            List::Unordered => "</ul>\n",
         });
      } else {
         let (open, close, text) = match line.strip_prefix("> ") {
            Some(text) => ("<blockquote><p>", "</p></blockquote>\n", text),
            None => ("<p>", "</p>\n", line),
         };
         out.push_str(open);
         inlines(&mut out, text, false);
         while lines.peek().is_some_and(|next| !block_start(next)) {
            out.push(' ');
            inlines(&mut out, lines.next().unwrap(), false);
         }
         out.push_str(close);
      }
   }
   out
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn browser_fixture_matches_the_renderer() {
      let input = include_str!("../../../../frontend/e2e/fixtures/admin-guide.md");
      let expected = include_str!("../../../../frontend/e2e/fixtures/admin-guide.html");
      assert_eq!(render(input), expected);
   }

   #[test]
   fn renders_the_supported_subset_and_keeps_source_links_usable() {
      let html = render(
         "# Guida\n\nÈ un *test* e **forte**.\n\n- Prima\n- Seconda\n\n\
          10. Passo\n    Voci: `item`.\n\n11. Passo\n    Voci: `article:note`.\n\n\
          [rules](research-rules.md) [article](../../data/research/a/it.md) [admin](/api/admin/guide)",
      );
      for part in [
         "<h1 id=\"guide-title\">Guida</h1>",
         "<p>È un <em>test</em> e <strong>forte</strong>.</p>",
         "<ul>\n<li>\n<p>Prima</p>\n</li>\n<li>\n<p>Seconda</p>\n</li>\n</ul>",
         "<ol start=\"10\">",
         "<code class=\"guide-entry\">item</code>",
         "<code class=\"guide-entry\">article:note</code>",
         "href=\"https://github.com/gabref/biblia-map/blob/main/docs/timeline/research-rules.md\"",
         "href=\"https://github.com/gabref/biblia-map/blob/main/data/research/a/it.md\"",
         "href=\"/api/admin/guide\"",
      ] {
         assert!(html.contains(part), "{part}\n{html}");
      }
   }

   #[test]
   fn escapes_html_code_and_attributes_and_refuses_other_schemes() {
      let html = render(
         "<script>alert(1)</script> `<&>` [safe](https://example.test/?a=1&b=2)\n\
          [x](JaVaScRiPt:alert%281%29) [x](java&#x09;script:alert) [x](data:text/html,test)\n\
          [x](//example.test) [x](/\\example.test) ![image](https://example.test/x)",
      );
      assert_eq!(html.matches("<a ").count(), 1, "{html}");
      assert!(html.contains("href=\"https://example.test/?a=1&amp;b=2\""));
      assert!(html.contains("&lt;script&gt;alert(1)&lt;/script&gt;"));
      assert!(html.contains("<code>&lt;&amp;&gt;</code>"));
      assert!(html.contains("![image](https://example.test/x)"));
   }

   #[test]
   fn keeps_identifiers_literal_and_balances_link_destinations() {
      let html = render(
         "estimate_genealogy_py and snake_case_name (__literal__). \
          [Wiki](https://en.wikipedia.org/wiki/Foo_(bar_(baz))). [local](/guide#example)",
      );
      assert!(html.contains("estimate_genealogy_py and snake_case_name (__literal__)."));
      assert!(html.contains(
         "href=\"https://en.wikipedia.org/wiki/Foo_(bar_(baz))\" target=\"_blank\" rel=\"noopener noreferrer\""
      ));
      assert!(html.contains("</a>. <a href=\"/guide#example\">local</a>"));
   }

   #[test]
   fn odd_inputs_only_emit_supported_tags_and_safe_links() {
      let cases = [
         ("[x](https://example.test/with\ttab)", None),
         ("[x](https://example.test/with\rcarriage-return)", None),
         ("[x](https://example.test/with\u{7f}control)", None),
         ("[x](vbscript:msgbox(1))", None),
         (
            "[x](HTTPS://example.test/upper)",
            Some("https://example.test/upper"),
         ),
         ("[x](/local)", Some("/local")),
         ("[x](#local)", Some("#local")),
         ("[x](?local)", Some("?local")),
         ("unclosed `à<& [étape *å", None),
         (
            "####### Too many\n99999999999. x\n[x](https://example.test/(unfinished)",
            None,
         ),
      ];
      let allowed = [
         "p",
         "ol",
         "ul",
         "li",
         "h1",
         "h2",
         "h3",
         "h4",
         "h5",
         "h6",
         "blockquote",
         "a",
         "code",
         "em",
         "strong",
         "span",
         "nav",
      ];
      for (input, expected) in cases {
         let html = render(input);
         for tag in html.split('<').skip(1) {
            let name = tag
               .trim_start_matches('/')
               .split([' ', '>'])
               .next()
               .unwrap();
            assert!(allowed.contains(&name), "{input:?}: {html}");
         }
         let destinations: Vec<_> = html
            .match_indices("href=\"")
            .map(|(i, _)| html[i + 6..].split('"').next().unwrap())
            .collect();
         for href in &destinations {
            assert!(
               href.starts_with("https://")
                  || href.starts_with("http://")
                  || (href.starts_with('/') && !href.starts_with("//"))
                  || href.starts_with(['#', '?']),
               "{input:?}: {href}"
            );
         }
         assert!(destinations.into_iter().eq(expected), "{input:?}: {html}");
      }
   }
}
