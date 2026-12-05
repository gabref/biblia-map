//! Parse the article Markdown subset into the block tree shared by validation and export.
use crate::{
   compiled::{Align, Block, Inline, InlineNode},
   index::{Index, Lang, Resolved},
};
use std::collections::BTreeSet;

#[derive(Default)]
pub struct MdOutput {
   pub blocks: Vec<Block>,
   pub errors: Vec<(u64, String)>,
   pub warnings: Vec<(u64, String)>,
}

struct Parser<'a> {
   lang: Lang,
   index: &'a Index,
   anchors: BTreeSet<String>,
   errors: Vec<(u64, String)>,
   warnings: Vec<(u64, String)>,
}

// Stripping a container prefix never changes the source position of its line.
#[derive(Clone, Copy)]
struct Line<'a> {
   number: u64,
   text: &'a str,
}

pub fn parse(text: &str, lang: Lang, index: &Index) -> MdOutput {
   let text = text.strip_prefix('\u{feff}').unwrap_or(text);
   let mut parser = Parser {
      lang,
      index,
      anchors: BTreeSet::new(),
      errors: Vec::new(),
      warnings: Vec::new(),
   };
   let lines: Vec<_> = text
      .lines()
      .enumerate()
      .map(|(i, text)| Line {
         number: i as u64 + 1,
         text,
      })
      .collect();
   if text.trim().is_empty() {
      parser.error(1, "the body is empty");
   }
   let blocks = parser.blocks(&lines);
   MdOutput {
      blocks,
      errors: parser.errors,
      warnings: parser.warnings,
   }
}

struct Marker {
   start: Option<u32>,
   column: usize,
}

enum Start<'a> {
   Blank,
   Heading(u8, &'a str),
   Rule,
   List(Marker),
   Quote,
   Table(Vec<Option<Align>>),
   Paragraph,
   Invalid(&'static str),
}

// Delimiters after an odd number of backslashes are part of the cell.
fn cells(row: &str) -> Vec<&str> {
   let row = row.trim();
   let mut start = 0;
   let mut escaped = false;
   let mut cells = Vec::new();
   for (i, c) in row.char_indices() {
      if c == '|' && !escaped {
         if i != 0 {
            cells.push(row[start..i].trim());
         }
         start = i + 1;
      }
      escaped = c == '\\' && !escaped;
   }
   if start < row.len() {
      cells.push(row[start..].trim());
   }
   cells
}

fn alignment(delimiter: &str) -> Option<Vec<Option<Align>>> {
   let columns = cells(delimiter);
   if columns.is_empty() {
      return None;
   }
   columns
      .into_iter()
      .map(|cell| {
         let middle = cell.strip_prefix(':').unwrap_or(cell);
         let middle = middle.strip_suffix(':').unwrap_or(middle);
         if middle.is_empty() || !middle.bytes().all(|c| c == b'-') {
            return None;
         }
         Some(match (cell.starts_with(':'), cell.ends_with(':')) {
            (true, true) => Some(Align::Center),
            (true, false) => Some(Align::Left),
            (false, true) => Some(Align::Right),
            _ => None,
         })
      })
      .collect()
}

fn start<'a>(lines: &[Line<'a>]) -> Start<'a> {
   let raw = lines[0].text;
   let s = raw.trim_start_matches(' ');
   let indent = raw.len() - s.len();
   if s.starts_with('\t') {
      return Start::Invalid("use spaces, not tabs, to indent");
   }
   if s.trim().is_empty() {
      return Start::Blank;
   }
   let ticks = s.bytes().take_while(|&b| b == b'`').count();
   if indent >= 4 || s.starts_with("~~~") || (ticks >= 3 && code_end(s, ticks).is_none()) {
      return Start::Invalid("code blocks are not allowed");
   }
   let hashes = s.bytes().take_while(|&c| c == b'#').count();
   if (1..=6).contains(&hashes) && (s[hashes..].starts_with(' ') || s.len() == hashes) {
      if hashes == 1 {
         return Start::Invalid(
            "`#` is the article title, which comes from meta.toml: start at `##`",
         );
      }
      let title = s[hashes..].trim_end();
      let before_hashes = title.trim_end_matches('#');
      let title = if before_hashes.ends_with(' ') {
         before_hashes
      } else {
         title
      };
      return Start::Heading(hashes.min(4) as u8, title.trim());
   }
   if s.starts_with('>') {
      return Start::Quote;
   }
   let trimmed = s.trim_end();
   if trimmed.len() >= 3 && trimmed.bytes().all(|c| c == b'-') {
      return Start::Rule;
   }
   if b"*_="
      .iter()
      .any(|&marker| trimmed.len() >= 3 && trimmed.bytes().all(|c| c == marker))
   {
      return Start::Invalid("use `---` for a rule");
   }
   let digits = s.bytes().take_while(u8::is_ascii_digit).count();
   if s.starts_with("* ") || s.starts_with("+ ") || digits > 0 && s[digits..].starts_with(") ") {
      return Start::Invalid("use `-` or `1.` for lists");
   }
   let content_column = |marker_end: usize| {
      let spaces = s[marker_end..].bytes().take_while(|&b| b == b' ').count();
      indent + marker_end + if spaces <= 4 { spaces } else { 1 }
   };
   if s.starts_with("- ") {
      return Start::List(Marker {
         start: None,
         column: content_column(1),
      });
   }
   if digits > 0 && s[digits..].starts_with(". ") {
      return match s[..digits].parse() {
         Ok(n) => Start::List(Marker {
            start: Some(n),
            column: content_column(digits + 1),
         }),
         Err(_) => Start::Invalid("list start is too large"),
      };
   }
   if raw_html(s) {
      return Start::Invalid("raw HTML is not allowed");
   }
   if s.starts_with("[^") {
      return Start::Invalid("footnotes are not allowed");
   }
   if s.starts_with('[')
      && s
         .split_once(']')
         .is_some_and(|(_, rest)| rest.starts_with(':'))
   {
      return Start::Invalid("link reference definitions are not allowed");
   }
   if s.contains('|')
      && let Some(delimiter) = lines.get(1)
      && !delimiter.text.starts_with("    ")
      && !delimiter.text.trim_start_matches(' ').starts_with('\t')
      && let Some(align) = alignment(delimiter.text)
   {
      return Start::Table(align);
   }
   Start::Paragraph
}

fn setext_underline(line: &str) -> bool {
   let underline = line.trim_matches(' ');
   !line.starts_with("    ")
      && ((underline.starts_with('=') && underline.bytes().all(|b| b == b'='))
         || (underline.starts_with("--") && underline.bytes().all(|b| b == b'-')))
}

impl Parser<'_> {
   fn error(&mut self, line: u64, message: impl Into<String>) {
      self.errors.push((line, message.into()));
   }

   fn blocks(&mut self, mut lines: &[Line<'_>]) -> Vec<Block> {
      let mut blocks = Vec::new();
      let mut after_blank = true;
      while let Some((&line, rest)) = lines.split_first() {
         let mut used = 1;
         let block = match start(lines) {
            Start::Blank => {
               after_blank = true;
               lines = rest;
               continue;
            }
            Start::Invalid(message) => {
               self.error(line.number, message);
               lines = rest;
               continue;
            }
            Start::Heading(level, title) => {
               let children = self.inlines(title, line.number, false);
               let anchor = self.anchor(&children);
               Block::Heading {
                  level,
                  anchor,
                  children,
               }
            }
            Start::Rule => {
               if !after_blank {
                  self.error(
                     line.number,
                     "put a blank line before `---` (a line under text would make a heading)",
                  );
               }
               Block::Rule
            }
            Start::Quote => {
               let quoted: Vec<_> = lines
                  .iter()
                  .map_while(|line| {
                     let text = line.text.trim_start_matches(' ');
                     if line.text.len() - text.len() >= 4 {
                        return None;
                     }
                     let text = text.strip_prefix('>')?;
                     Some(Line {
                        text: text.strip_prefix(' ').unwrap_or(text),
                        ..*line
                     })
                  })
                  .collect();
               used = quoted.len();
               Block::Quote {
                  children: self.blocks(&quoted),
               }
            }
            Start::List(marker) => {
               let (list, count) = self.list(lines, marker);
               used = count;
               list
            }
            Start::Table(align) => {
               let width = cells(line.text).len();
               if width != align.len() {
                  self.error(
                     rest[0].number,
                     format!(
                        "table delimiter has {} cells, the header has {width}",
                        align.len()
                     ),
                  );
               }
               let head = self.row(line, width);
               used = 2;
               let mut rows = Vec::new();
               while used < lines.len() && matches!(start(&lines[used..]), Start::Paragraph) {
                  rows.push(self.row(lines[used], width));
                  used += 1;
               }
               Block::Table { align, head, rows }
            }
            Start::Paragraph => {
               let mut paragraph = line.text.trim_start_matches(' ').to_owned();
               while used < lines.len() {
                  if setext_underline(lines[used].text) {
                     self.error(
                        lines[used].number,
                        "setext headings are not allowed. Use `##` for a heading or put a blank line before `---` for a rule",
                     );
                     used += 1;
                     break;
                  }
                  if !matches!(start(&lines[used..]), Start::Paragraph) {
                     break;
                  }
                  paragraph.push('\n');
                  paragraph.push_str(lines[used].text.trim_start_matches(' '));
                  used += 1;
               }
               Block::Paragraph {
                  children: self.inlines(paragraph.trim_end(), line.number, false),
               }
            }
         };
         after_blank = lines[used - 1].text.trim().is_empty();
         blocks.push(block);
         lines = &lines[used..];
      }
      blocks
   }

   fn list(&mut self, lines: &[Line<'_>], first: Marker) -> (Block, usize) {
      let start_number = first.start;
      let ordered = start_number.is_some();
      let mut items = Vec::new();
      let mut used = 0;
      let mut marker = first;
      loop {
         let line = lines[used];
         let mut item = vec![Line {
            text: &line.text[marker.column..],
            ..line
         }];
         used += 1;
         while let Some(&next) = lines.get(used) {
            if next.text.trim_matches(' ').is_empty() {
               item.push(Line { text: "", ..next });
            } else if next.text.bytes().take_while(|&c| c == b' ').count() >= marker.column {
               item.push(Line {
                  text: &next.text[marker.column..],
                  ..next
               });
            } else {
               break;
            }
            used += 1;
         }
         items.push(self.blocks(&item));
         if used == lines.len() {
            break;
         }
         match start(&lines[used..]) {
            Start::List(next) if next.start.is_some() == ordered => marker = next,
            _ => break,
         }
      }
      (
         Block::List {
            ordered,
            start: start_number,
            items,
         },
         used,
      )
   }

   fn row(&mut self, line: Line<'_>, width: usize) -> Vec<Vec<Inline>> {
      let columns = cells(line.text);
      if columns.len() > width {
         self.error(
            line.number,
            format!(
               "table row has {} cells, the header has {width}",
               columns.len()
            ),
         );
      }
      let mut row: Vec<_> = columns
         .iter()
         .map(|cell| self.inlines(&cell.replace(r"\|", "|"), line.number, false))
         .collect();
      row.resize_with(width, Vec::new);
      row
   }

   fn anchor(&mut self, children: &[Inline]) -> String {
      let mut text = String::new();
      plain_text(children, &mut text);
      let mut base = String::new();
      let mut separator = false;
      for c in text.to_lowercase().chars() {
         let c = match c {
            'à' | 'á' | 'â' | 'ä' | 'ã' | 'å' => 'a',
            'è' | 'é' | 'ê' | 'ë' => 'e',
            'ì' | 'í' | 'î' | 'ï' => 'i',
            'ò' | 'ó' | 'ô' | 'ö' | 'õ' => 'o',
            'ù' | 'ú' | 'û' | 'ü' => 'u',
            'ç' => 'c',
            'ñ' => 'n',
            c if c.is_ascii_alphanumeric() => c,
            _ => {
               separator = true;
               continue;
            }
         };
         if separator && !base.is_empty() {
            base.push('-');
         }
         base.push(c);
         separator = false;
      }
      if base.is_empty() {
         base.push_str("section");
      }
      let mut anchor = base.clone();
      for n in 2.. {
         if self.anchors.insert(anchor.clone()) {
            break;
         }
         anchor = format!("{base}-{n}");
      }
      anchor
   }
}

fn plain_text(nodes: &[Inline], text: &mut String) {
   for node in nodes {
      match node {
         Inline::Text(s) | Inline::Node(InlineNode::Code { text: s }) => text.push_str(s),
         Inline::Node(InlineNode::Break) => text.push(' '),
         Inline::Node(
            InlineNode::Link { children, .. }
            | InlineNode::Entry { children, .. }
            | InlineNode::Verse { children, .. }
            | InlineNode::Emphasis { children }
            | InlineNode::Strong { children },
         ) => plain_text(children, text),
      }
   }
}

// A delimiter holds its position among the emitted nodes until a matching closer wraps them.
struct Opener {
   marker: u8,
   length: usize,
   position: usize,
}

pub(crate) fn merge_text(nodes: Vec<Inline>) -> Vec<Inline> {
   let mut merged = Vec::new();
   for node in nodes {
      match (merged.last_mut(), node) {
         (Some(Inline::Text(previous)), Inline::Text(s)) => previous.push_str(&s),
         (_, node) => merged.push(node),
      }
   }
   merged
}

fn emphasis(
   nodes: &mut Vec<Inline>,
   openers: &mut Vec<Opener>,
   run: &str,
   before: Option<char>,
   after: Option<char>,
) {
   let marker = run.as_bytes()[0];
   let mut remaining = run.len();
   let inside_word = marker == b'_'
      && before.is_some_and(char::is_alphanumeric)
      && after.is_some_and(char::is_alphanumeric);
   if !inside_word && before.is_some_and(|c| !c.is_whitespace()) {
      while remaining > 0 {
         let Some(i) = openers.iter().rposition(|o| o.marker == marker) else {
            break;
         };
         openers.truncate(i + 1);
         let opener = &mut openers[i];
         let count = remaining.min(opener.length).min(2);
         let children = merge_text(nodes.split_off(opener.position + 1));
         opener.length -= count;
         if opener.length == 0 {
            nodes.pop();
            openers.pop();
         } else {
            nodes[opener.position] = Inline::Text(run[..1].repeat(opener.length));
         }
         nodes.push(Inline::Node(if count == 2 {
            InlineNode::Strong { children }
         } else {
            InlineNode::Emphasis { children }
         }));
         remaining -= count;
      }
   }
   if remaining > 0 {
      if !inside_word && after.is_some_and(|c| !c.is_whitespace()) {
         openers.push(Opener {
            marker,
            length: remaining,
            position: nodes.len(),
         });
      }
      nodes.push(Inline::Text(run[..remaining].into()));
   }
}

fn raw_html(text: &str) -> bool {
   text.starts_with('<')
      && text
         .as_bytes()
         .get(1)
         .is_some_and(|c| c.is_ascii_alphabetic() || b"/!?".contains(c))
}

enum Delimiter {
   Label,
   Wiki,
   Destination,
}

// Split just after the closer. Brackets in code spans in a Markdown label are literal.
fn delimited(text: &str, delimiter: Delimiter) -> Option<(&str, &str)> {
   let (open, close, width) = match delimiter {
      Delimiter::Label => (b'[', b']', 1),
      Delimiter::Wiki => (b'[', b']', 2),
      Delimiter::Destination => (b'(', b')', 1),
   };
   let bytes = text.as_bytes();
   let mut i = 0;
   let mut depth = 0;
   while i < bytes.len() {
      let byte = bytes[i];
      if byte == b'\\' && bytes.get(i + 1).is_some_and(u8::is_ascii_punctuation) {
         i += 2;
         continue;
      }
      if byte == b'`' && matches!(delimiter, Delimiter::Label) {
         let run = bytes[i..].iter().take_while(|&&b| b == b'`').count();
         i += code_end(&text[i..], run).map_or(run, |end| end + run);
         continue;
      }
      if byte == open {
         depth += 1;
      } else if byte == close {
         if depth > 0 {
            depth -= 1;
         } else if width == 1 || bytes.get(i + 1) == Some(&close) {
            return Some((&text[..i], &text[i + width..]));
         }
      }
      i += 1;
   }
   None
}

fn code_end(rest: &str, width: usize) -> Option<usize> {
   let mut offset = width;
   while let Some(i) = rest[offset..].find('`') {
      let start = offset + i;
      let run = rest[start..].bytes().take_while(|&b| b == b'`').count();
      if run == width {
         return Some(start);
      }
      offset = start + run;
   }
   None
}

fn decode_destination(raw: &str) -> String {
   let mut href = String::with_capacity(raw.len());
   let mut chars = raw.chars().peekable();
   while let Some(c) = chars.next() {
      if c == '\\'
         && let Some(escaped) = chars.next_if(char::is_ascii_punctuation)
      {
         href.push(escaped);
      } else {
         href.push(c);
      }
   }
   href
}

fn link_host(url: &str) -> Result<String, String> {
   let rest = url
      .strip_prefix("https://")
      .ok_or("links must start with `https://`")?;
   let authority = rest.split(['/', '?', '#']).next().unwrap();
   let host = if authority.starts_with('[') {
      let end = authority
         .find(']')
         .ok_or_else(|| format!("link not allowed: {url}"))?;
      &authority[..=end]
   } else {
      authority.split(':').next().unwrap()
   };
   if host.is_empty()
      || authority.contains('@')
      || url.chars().any(|c| c.is_whitespace() || c.is_control())
   {
      return Err(format!("link not allowed: {url}"));
   }
   Ok(host.to_ascii_lowercase())
}

impl Parser<'_> {
   fn wiki_label(&mut self, label: &str, mut line: u64) -> String {
      let mut text = String::new();
      let mut chars = label.char_indices().peekable();
      while let Some((i, c)) = chars.next() {
         let rest = &label[i..];
         let message = if rest.starts_with("[[") {
            Some("an entry link cannot sit inside a link")
         } else if rest.starts_with("[^") {
            Some("footnotes are not allowed")
         } else if rest.starts_with("![") {
            Some("images are not allowed")
         } else if raw_html(rest) {
            Some("raw HTML is not allowed")
         } else {
            None
         };
         if let Some(message) = message {
            self.error(line, message);
         }
         if c == '\\'
            && let Some((_, escaped)) = chars.next_if(|(_, c)| c.is_ascii_punctuation())
         {
            text.push(escaped);
         } else if c == '\n' {
            text.push(' ');
            line += 1;
         } else {
            text.push(c);
         }
      }
      text
   }

   fn wiki(&mut self, value: &str, line: u64) -> Option<InlineNode> {
      let (target, label) = value
         .split_once('|')
         .map_or((value, None), |(id, text)| (id, Some(text)));
      let label = label.map(|s| {
         self.wiki_label(
            s,
            line + target.bytes().filter(|&b| b == b'\n').count() as u64,
         )
      });
      let target = target.trim();
      let children = |default: &str| vec![Inline::Text(label.unwrap_or_else(|| default.into()))];
      match self.index.resolve(target) {
         Resolved::Entry {
            id,
            kind,
            name,
            former,
         } => {
            if let Some(old) = former {
               self
                  .warnings
                  .push((line, format!("`{old}` was renamed: write `[[{id}]]`")));
            }
            Some(InlineNode::Entry {
               id,
               kind,
               children: children(name.get(self.lang)),
            })
         }
         Resolved::Verse(refs) => Some(InlineNode::Verse {
            refs,
            children: children(target),
         }),
         _ => {
            self.error(
               line,
               format!("`[[{target}]]` is neither an entry id, a chapter id nor a Bible reference"),
            );
            None
         }
      }
   }

   // Returns the consumed byte count, including the brackets and destination.
   fn bracket(&mut self, rest: &str, line: u64, in_link: bool, nodes: &mut Vec<Inline>) -> usize {
      if rest.starts_with("[^") {
         self.error(line, "footnotes are not allowed");
         return 2;
      }
      if let Some(value) = rest.strip_prefix("[[") {
         if let Some((value, after)) = delimited(value, Delimiter::Wiki) {
            if in_link {
               self.error(line, "an entry link cannot sit inside a link");
            } else if let Some(node) = self.wiki(value, line) {
               nodes.push(Inline::Node(node));
            }
            return rest.len() - after.len();
         }
         self.error(line, "unclosed entry link");
         return 2;
      }
      if let Some((label, after)) = delimited(&rest[1..], Delimiter::Label) {
         if let Some(dest) = after.strip_prefix('(') {
            let Some((href, tail)) = delimited(dest, Delimiter::Destination) else {
               self.error(line, "unclosed link destination");
               return rest.len() - dest.len();
            };
            let children = self.inlines(label, line, true);
            let href = decode_destination(href);
            match link_host(&href) {
               Ok(_) if in_link => self.error(line, "a link cannot sit inside a link"),
               Ok(host) => nodes.push(Inline::Node(InlineNode::Link {
                  href,
                  host,
                  children,
               })),
               Err(message) => {
                  let leading_whitespace = dest.chars().take_while(|c| c.is_whitespace());
                  let destination_line = line
                     + label
                        .chars()
                        .chain(leading_whitespace)
                        .filter(|&c| c == '\n')
                        .count() as u64;
                  self.error(destination_line, message);
               }
            }
            return rest.len() - tail.len();
         } else if after.starts_with('[') && !after.starts_with("[[") {
            self.error(line, "link references are not allowed");
         }
      }
      nodes.push(Inline::Text("[".into()));
      1
   }

   fn inlines(&mut self, text: &str, mut line: u64, in_link: bool) -> Vec<Inline> {
      let mut nodes = Vec::new();
      let mut openers = Vec::new();
      let mut offset = 0;
      while offset < text.len() {
         let rest = &text[offset..];
         let byte = rest.as_bytes()[0];
         let used = match byte {
            b'\\' if rest.starts_with("\\\n") => {
               nodes.push(Inline::Node(InlineNode::Break));
               2
            }
            b'\\' if rest.as_bytes().get(1).is_some_and(u8::is_ascii_punctuation) => {
               nodes.push(Inline::Text(rest[1..2].into()));
               2
            }
            b'`' => {
               let width = rest.bytes().take_while(|&c| c == b'`').count();
               if let Some(end) = code_end(rest, width) {
                  let text = rest[width..end].replace('\n', " ");
                  let padded = text.starts_with(' ')
                     && text.ends_with(' ')
                     && !text.trim_matches(' ').is_empty();
                  let text = if padded {
                     text[1..text.len() - 1].into()
                  } else {
                     text
                  };
                  nodes.push(Inline::Node(InlineNode::Code { text }));
                  end + width
               } else {
                  nodes.push(Inline::Text(rest[..width].into()));
                  width
               }
            }
            b'*' | b'_' => {
               let width = rest.bytes().take_while(|&c| c == byte).count();
               emphasis(
                  &mut nodes,
                  &mut openers,
                  &rest[..width],
                  text[..offset].chars().next_back(),
                  rest[width..].chars().next(),
               );
               width
            }
            b' ' => {
               let spaces = rest.bytes().take_while(|&c| c == b' ').count();
               if rest[spaces..].starts_with('\n') {
                  nodes.push(if spaces >= 2 {
                     Inline::Node(InlineNode::Break)
                  } else {
                     Inline::Text(" ".into())
                  });
                  spaces + 1
               } else {
                  nodes.push(Inline::Text(rest[..spaces].into()));
                  spaces
               }
            }
            b'\n' => {
               nodes.push(Inline::Text(" ".into()));
               1
            }
            b'[' => self.bracket(rest, line, in_link, &mut nodes),
            b'!' if rest.starts_with("![") => {
               self.error(line, "images are not allowed");
               1
            }
            b'<' if raw_html(rest) => {
               self.error(line, "raw HTML is not allowed");
               1
            }
            b'~' if rest.starts_with("~~") && rest[2..].contains("~~") => {
               self.error(line, "strikethrough is not allowed");
               2
            }
            _ => {
               let first = rest.chars().next().unwrap().len_utf8();
               let end = rest[first..]
                  .find(['\\', '`', '*', '_', ' ', '\n', '[', '!', '<', '~'])
                  .map_or(rest.len(), |i| i + first);
               nodes.push(Inline::Text(rest[..end].into()));
               end
            }
         };
         line += rest[..used].bytes().filter(|&c| c == b'\n').count() as u64;
         offset += used;
      }
      merge_text(nodes)
   }
}
#[cfg(test)]
mod tests {
   use super::*;
   use crate::{FileKind, Report, Source, validate::parse_sources};
   use serde_json::{Value, json};

   fn read(body: &str) -> MdOutput {
      let person = Source {
         path: "people/kings.toml".into(),
         kind: FileKind::People,
         text: "[[people]]\nid='david'\nformerIds=['old-david']\nname={en='David',it='Davide'}\n"
            .into(),
      };
      let parsed = parse_sources(&[person], &mut Report::default());
      parse(body, Lang::It, &Index::build(&parsed))
   }

   fn blocks(body: &str) -> Value {
      let out = read(body);
      assert!(out.errors.is_empty(), "{:?}", out.errors);
      serde_json::to_value(out.blocks).unwrap()
   }

   #[test]
   fn headings_get_unique_anchors() {
      let result =
         blocks("\u{feff}## Perché 607 ##\r\n\r\n> ##### *Perché* 607\n## Perché 607-2\n## !!!");
      assert_eq!(result[0]["anchor"], "perche-607");
      assert_eq!(result[1]["children"][0]["anchor"], "perche-607-2");
      assert_eq!(result[1]["children"][0]["level"], 4);
      assert_eq!(result[2]["anchor"], "perche-607-2-2");
      assert_eq!(result[3]["anchor"], "section");
   }

   #[test]
   fn entry_and_verse_links() {
      assert_eq!(
         blocks("Vedi [[david]] e [[Ger 25:11-12]] e [[jeremiah-25|il capitolo]].")[0]["children"],
         json!([
            "Vedi ", {"type":"entry","id":"david","kind":"person","children":["Davide"]}, " e ",
            {"type":"verse","refs":[[24025011,24025012]],"children":["Ger 25:11-12"]}, " e ",
            {"type":"entry","id":"jeremiah-25","kind":"chapter","children":["il capitolo"]}, "."
         ])
      );
   }

   #[test]
   fn a_former_id_link_is_redirected_with_a_warning() {
      let out = read("Intro\n> [[old-david]]");
      assert_eq!(
         out.warnings,
         [(2, "`old-david` was renamed: write `[[david]]`".into())]
      );
      assert_eq!(
         serde_json::to_value(out.blocks).unwrap()[1]["children"][0]["children"][0]["id"],
         "david"
      );
   }

   #[test]
   fn https_links_keep_their_host() {
      let href = "https://WOL.jw.org:443/it/wol/d/r6/lp-i/1200001";
      assert_eq!(
         blocks(&format!("[*leggi*]({href})"))[0]["children"],
         json!([
            {"type":"link","href":href,"host":"wol.jw.org","children":[{"type":"emphasis","children":["leggi"]}]}
         ])
      );
   }

   #[test]
   fn link_destinations_decode_escaped_punctuation() {
      let link = &blocks(r"[read](https://example.org/a\(b\))")[0]["children"][0];
      assert_eq!(link["href"], "https://example.org/a(b)");
      let link = &blocks(r"[read](https://example\.org/a\q)")[0]["children"][0];
      assert_eq!(link["host"], "example.org");
      assert_eq!(link["href"], r"https://example.org/a\q");
   }

   #[test]
   fn leading_backticks_allow_a_same_line_code_span() {
      for opener in ["```rust", "````word```"] {
         assert!(
            read(&format!("intro\n\n{opener}\ncode\n```"))
               .errors
               .contains(&(3, "code blocks are not allowed".into()))
         );
      }
      assert_eq!(
         blocks("```word```")[0]["children"],
         json!([{"type":"code","text":"word"}])
      );
   }

   #[test]
   fn setext_underlines_are_errors_in_paragraph_context() {
      for underline in ["=", "== ", "====", "--  ", "---", "---- "] {
         let out = read(&format!("Intro\nTitle\n{underline}"));
         assert!(
            matches!(out.errors.as_slice(), [(3, message)] if message.contains("heading")),
            "{underline:?}: {:?}",
            out.errors
         );
      }
      assert_eq!(blocks("Title\n-")[0]["children"], json!(["Title -"]));
      assert_eq!(blocks("Title\n\n---")[1]["type"], "rule");
      assert_eq!(blocks("| Title |\n---")[0]["type"], "table");
   }

   #[test]
   fn ipv6_link_hosts_keep_the_address_without_the_port() {
      for href in ["https://[::1]/", "https://[::1]:8080/x"] {
         let link = &blocks(&format!("[read]({href})"))[0]["children"][0];
         assert_eq!(link["host"], "[::1]");
         assert_eq!(link["href"], href);
      }
   }

   #[test]
   fn multiline_links_report_scheme_errors_on_the_destination_line() {
      let out = read("Intro\n\n[read\nmore\nhere](http://example.org)");
      assert_eq!(out.errors, [(5, "links must start with `https://`".into())]);

      let out = read("[read](\nhttp://example.org)");
      assert_eq!(out.errors, [(2, "links must start with `https://`".into())]);
   }

   #[test]
   fn rejects_everything_outside_the_subset() {
      for (body, message) in [
         ("# T", "start at `##`"),
         ("A <b>x</b>", "raw HTML"),
         ("![a](https://x.org)", "images"),
         ("[a](http://x.org)", "`https://`"),
         ("[a](/x)", "`https://`"),
         ("~~~", "code blocks"),
         ("    code", "code blocks"),
         ("x[^1]", "footnotes"),
         ("[[nobody]]", "neither an entry id"),
         ("* a", "use `-` or `1.`"),
         ("+ a", "use `-` or `1.`"),
         ("2) a", "use `-` or `1.`"),
         ("text\n---", "blank line before `---`"),
         ("***", "use `---`"),
         ("___", "use `---`"),
         ("===", "use `---`"),
         (" \tindented", "use spaces, not tabs"),
         ("  \r\n ", "the body is empty"),
         ("[x]: https://x.org", "link reference definitions"),
         (
            "[a [[david]]](https://x.org)",
            "an entry link cannot sit inside a link",
         ),
         ("[a](https://joe@x.org)", "link not allowed"),
         ("[a](https://x.org \"title\")", "link not allowed"),
         (
            "a | b\n- | -\n1|2|3",
            "table row has 3 cells, the header has 2",
         ),
      ] {
         assert!(
            read(body).errors.iter().any(|(_, m)| m.contains(message)),
            "{body}"
         );
      }
   }

   #[test]
   fn inline_delimiters_escapes_and_line_breaks() {
      assert_eq!(
         blocks("**a _b_** a_b_c \\*x\\* ``a`b``  \ny\\\nz\nw *open")[0]["children"],
         json!([
            {"type":"strong","children":["a ",{"type":"emphasis","children":["b"]}]},
            " a_b_c *x* ", {"type":"code","text":"a`b"}, {"type":"break"}, "y", {"type":"break"}, "z w *open"
         ])
      );
   }

   #[test]
   fn lists_quotes_tables_and_rules() {
      let p = |s| json!({"type":"paragraph","children":[s]});
      let body = "3. three\n   continued\n   - child\n\n   > quoted\n4. four\n- other\n\n---\n\n| A | B | C | D |\n| :- | :-: | -: | - |\n| x\\|y | z |\n";
      assert_eq!(
         blocks(body),
         json!([
            {"type":"list","ordered":true,"start":3,"items":[[p("three continued"),
               {"type":"list","ordered":false,"start":null,"items":[[p("child")]]},
               {"type":"quote","children":[p("quoted")]}],[p("four")]]},
            {"type":"list","ordered":false,"start":null,"items":[[p("other")]]},{"type":"rule"},
            {"type":"table","align":["left","center","right",null],"head":[["A"],["B"],["C"],["D"]],"rows":[[["x|y"],["z"],[],[]]]}
         ])
      );
   }

   #[test]
   fn link_labels_respect_escapes_code_and_forbidden_markup() {
      assert_eq!(
         blocks(r"[`]`](https://example.org) [[david|D\]\] e D\*]]")[0]["children"],
         json!([
            {"type":"link","href":"https://example.org","host":"example.org","children":[{"type":"code","text":"]"}]}, " ",
            {"type":"entry","id":"david","kind":"person","children":["D]] e D*"]}
         ])
      );
      for (body, message) in [
         (
            "[[david|[[jeremiah-25]]]]",
            "an entry link cannot sit inside a link",
         ),
         ("[[david|text [^1]]]", "footnotes are not allowed"),
         ("[[david|un <b>nome</b>]]", "raw HTML is not allowed"),
         ("[[david|![image]]]", "images are not allowed"),
         (
            "A `span\n<div>\nwith a closing tick`",
            "raw HTML is not allowed",
         ),
      ] {
         assert!(
            read(body).errors.iter().any(|(_, m)| m.contains(message)),
            "{body}"
         );
      }
   }

   #[test]
   fn table_escapes_apply_to_code_and_entry_labels() {
      let table = blocks(
         r"code | entry
- | -
`a\|b` | [[david\|D]]",
      );
      assert_eq!(
         table[0]["rows"][0],
         json!([
            [{"type":"code","text":"a|b"}], [{"type":"entry","id":"david","kind":"person","children":["D"]}]
         ])
      );
   }

   #[test]
   fn list_continuations_respect_the_first_content_column() {
      assert_eq!(
         blocks("-   item\n    continued\n  outside")[1]["children"],
         json!(["outside"])
      );
   }

   #[test]
   fn a_rule_requires_a_blank_line_after_other_blocks() {
      assert_eq!(read("## Heading\n---").errors[0].0, 2);
   }

   #[test]
   fn errors_carry_the_line() {
      let out = read("ok\n\nok\n\n<div>\n\n> - intro\n>   text [[bad-id]]\n");
      assert_eq!(out.errors.iter().map(|e| e.0).collect::<Vec<_>>(), [5, 8]);
   }
}
