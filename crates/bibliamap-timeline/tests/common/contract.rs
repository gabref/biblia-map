//! Read the row shapes from the same TypeScript contract the frontend consumes.
use serde_json::Value;
use std::{collections::BTreeMap, sync::LazyLock};

#[derive(Debug, Clone)]
pub struct Key {
   pub name: String,
   pub optional: bool,
   pub nullable: bool,
   ty: String,
}

const SOURCE: &str = include_str!(concat!(
   env!("CARGO_MANIFEST_DIR"),
   "/../../frontend/src/timeline/contract.ts"
));

static TYPES: LazyLock<BTreeMap<String, Vec<Key>>> = LazyLock::new(interfaces);

// The contract uses one member per line. Its nested object and tuple types
// can contain their own separators (e.g. the union inside a Record value).
fn split_type(ty: &str, separator: char) -> impl Iterator<Item = &str> + Clone {
   let mut depth = 0;
   ty.split(move |c| {
      match c {
         '{' | '[' | '(' | '<' => depth += 1,
         '}' | ']' | ')' | '>' => depth -= 1,
         _ => {}
      }
      c == separator && depth == 0
   })
   .map(str::trim)
   .filter(|s| !s.is_empty())
}

pub fn interfaces() -> BTreeMap<String, Vec<Key>> {
   let mut lines = SOURCE.lines().map(str::trim);
   let mut result = BTreeMap::<String, Vec<Key>>::new();
   while let Some(line) = lines.next() {
      let line = line.strip_prefix("export ").unwrap_or(line);
      let Some(header) = line
         .strip_prefix("interface ")
         .and_then(|line| line.strip_suffix(" {"))
      else {
         continue;
      };
      let (name, bases) = header.split_once(" extends ").unwrap_or((header, ""));
      let mut keys = Vec::new();
      let mut comment = false;
      for line in lines.by_ref() {
         if line.starts_with("/*") {
            comment = true;
         }
         if comment {
            if line.contains("*/") {
               comment = false;
            }
            continue;
         }
         if line == "}" {
            break;
         }
         if line.is_empty() || line.starts_with("//") {
            continue;
         }
         let (key, ty) = line
            .strip_suffix(';')
            .and_then(|line| line.split_once(':'))
            .expect("one interface member per line");
         keys.push(Key {
            name: key.trim_end_matches('?').into(),
            optional: key.ends_with('?'),
            nullable: split_type(ty, '|').any(|variant| variant == "null"),
            ty: ty.trim().into(),
         });
      }
      for base in bases
         .split(',')
         .map(str::trim)
         .filter(|base| !base.is_empty())
      {
         keys.extend_from_slice(&result[base]);
      }
      result.insert(name.to_owned(), keys);
   }
   result
}

pub fn assert_shape(value: &Value, interface: &str) {
   let keys = &TYPES[interface];
   let object = value
      .as_object()
      .unwrap_or_else(|| panic!("{interface} needs an object: {value}"));
   for key in keys {
      match object.get(&key.name) {
         Some(value) => assert!(
            key.nullable || !value.is_null(),
            "{interface}.{} cannot be null",
            key.name
         ),
         None => assert!(key.optional, "{interface}.{} is missing", key.name),
      }
   }
   for key in object.keys() {
      assert!(
         keys.iter().any(|k| &k.name == key),
         "undeclared {interface}.{key}"
      );
   }
}

/// Type aliases include the Block and Inline variants, which are anonymous
/// object types in contract.ts. Read them there just like the named interfaces.
static ALIASES: LazyLock<BTreeMap<&str, String>> = LazyLock::new(|| {
   let mut aliases = BTreeMap::new();
   let mut lines = SOURCE.lines().map(str::trim);
   while let Some(line) = lines.next() {
      if let Some(declaration) = line.strip_prefix("export type ") {
         let (name, first_line) = declaration.split_once('=').unwrap();
         let mut ty = first_line.trim().to_owned();
         while !ty.ends_with(';') {
            ty.push(' ');
            ty.push_str(lines.next().expect("unterminated type alias"));
         }
         ty.pop();
         aliases.insert(name.trim(), ty);
      }
   }
   aliases
});

fn check_type(path: &str, value: &Value, ty: &str) -> Result<(), String> {
   let mismatch = || format!("{path}: expected {ty}");
   if let Some(fields) = TYPES.get(ty) {
      assert_shape(value, ty);
      for field in fields {
         if let Some(child) = value.get(&field.name) {
            check_type(&format!("{path}.{}", field.name), child, &field.ty)?;
         }
      }
      return Ok(());
   }
   // Select named interface variants before checking their required fields.
   let selected = match ty {
      "When" if value.get("from").is_some() => "Span",
      "When" => "Instant",
      "AltDate" if value.get("from").is_some() => "AltSpan",
      "AltDate" => "AltInstant",
      "RefersTo" => match value["target"].as_str() {
         Some("event") => "RefersToEvent",
         Some("person") => "RefersToPerson",
         Some("period") => "RefersToPeriod",
         Some("future") => "RefersToFuture",
         _ => return Err(mismatch()),
      },
      _ => ty,
   };
   if selected != ty {
      return check_type(path, value, selected);
   }
   if let Some(definition) = ALIASES.get(ty) {
      return check_type(path, value, definition);
   }
   if let Some(non_null) = ty.strip_suffix(" | null") {
      return if value.is_null() {
         Ok(())
      } else {
         check_type(path, value, non_null)
      };
   }
   let mut variants = split_type(ty, '|');
   let first = variants.next().unwrap();
   if first != ty {
      return if std::iter::once(first)
         .chain(variants)
         .any(|variant| check_type(path, value, variant).is_ok())
      {
         Ok(())
      } else {
         Err(mismatch())
      };
   }
   if let Some(item) = ty.strip_suffix("[]") {
      for (i, element) in value.as_array().ok_or_else(mismatch)?.iter().enumerate() {
         check_type(&format!("{path}[{i}]"), element, item)?;
      }
   } else if let Some(tuple) = ty.strip_prefix('[').and_then(|s| s.strip_suffix(']')) {
      let items = value.as_array().ok_or_else(mismatch)?;
      let fields = split_type(tuple, ',');
      if fields.clone().count() != items.len() {
         return Err(mismatch());
      }
      for (field, element) in fields.zip(items) {
         let (name, field_ty) = field.split_once(':').unwrap();
         check_type(&format!("{path}.{name}"), element, field_ty.trim())?;
      }
   } else if let Some(record) = ty.strip_prefix("Record<").and_then(|s| s.strip_suffix('>')) {
      let (key, item) = record.split_once(',').unwrap();
      let object = value.as_object().ok_or_else(mismatch)?;
      if key != "string" {
         let mut keys = split_type(&ALIASES[key], '|').map(|s| s.trim_matches('\''));
         if object.len() != keys.clone().count() || !keys.all(|key| object.contains_key(key)) {
            return Err(mismatch());
         }
      }
      for (key, child) in object {
         check_type(&format!("{path}.{key}"), child, item.trim())?;
      }
   } else if let Some(members) = ty.strip_prefix('{').and_then(|s| s.strip_suffix('}')) {
      let object = value.as_object().ok_or_else(mismatch)?;
      let mut present = 0;
      for member in split_type(members, ';') {
         let (field, member_ty) = member.split_once(':').unwrap();
         let key = field.trim_end_matches('?');
         if let Some(child) = object.get(key) {
            check_type(&format!("{path}.{key}"), child, member_ty.trim())?;
            present += 1;
         } else if !field.ends_with('?') {
            return Err(format!("{path}.{key} is missing"));
         }
      }
      if present != object.len() {
         return Err(mismatch());
      }
   } else {
      let valid = match ty {
         "string" => value.is_string(),
         "number" => value.is_number(),
         "boolean" => value.is_boolean(),
         "null" => value.is_null(),
         literal if literal.starts_with('\'') => value.as_str() == Some(literal.trim_matches('\'')),
         literal => value
            .as_i64()
            .is_some_and(|n| Some(n) == literal.parse().ok()),
      };
      if !valid {
         return Err(mismatch());
      }
   }
   Ok(())
}

pub fn assert_file_shape(path: &str, value: &Value) {
   let interface = match path {
      "manifest.json" => "TimelineManifest",
      "checklists.json" => "ChecklistsFile",
      _ => {
         let (set, file) = path.split_once('/').unwrap();
         assert!(matches!(set, "all" | "checked"), "{path}");
         match file {
            "core.json" => "TimelineCore",
            "events.json" | "events-minor.json" => "TimelineEventsFile",
            "people.json" | "people-minor.json" => "TimelinePeopleFile",
            "chapters.json" => "TimelineChaptersFile",
            "prophecies.json" => "TimelinePropheciesFile",
            "territories.json" => "TimelineTerritoriesFile",
            "journeys.json" => "TimelineJourneysFile",
            "research/index.json" => "ResearchIndex",
            file if file.starts_with("research/") && file.ends_with(".json") => "ArticleBody",
            file if file.starts_with("passages/") && file.ends_with(".json") => {
               "TimelinePassagesFile"
            }
            _ => panic!("unknown contract file {path}"),
         }
      }
   };
   check_type(path, value, interface).unwrap_or_else(|error| panic!("{error}"));
}

/// Both the synthetic golden tree and the published seed must match exactly.
pub fn assert_output_matches(root: &std::path::Path, output: &bibliamap_timeline::compile::Output) {
   use std::{fs, path::PathBuf};
   let mut dirs = vec![PathBuf::new()];
   let mut seen = 0;
   while let Some(relative) = dirs.pop() {
      let dir = root.join(&relative);
      let entries = fs::read_dir(&dir).unwrap_or_else(|e| panic!("{}: {e}", dir.display()));
      for entry in entries {
         let entry = entry.unwrap();
         let relative = relative.join(entry.file_name());
         let path = relative
            .to_str()
            .unwrap()
            .replace(std::path::MAIN_SEPARATOR, "/");
         let kind = entry.file_type().unwrap();
         if kind.is_dir() {
            assert!(
               output
                  .keys()
                  .any(|key| key.starts_with(&format!("{path}/"))),
               "unexpected directory {path}"
            );
            dirs.push(relative);
            continue;
         }
         assert!(kind.is_file(), "unexpected file type at {path}");
         let actual = output
            .get(&path)
            .unwrap_or_else(|| panic!("unexpected file {path}"));
         let expected = fs::read(entry.path()).unwrap();
         if expected.as_slice() != actual.as_slice() {
            let at = expected
               .iter()
               .zip(actual.iter())
               .take_while(|(a, b)| a == b)
               .count();
            let show = |bytes: &[u8]| {
               String::from_utf8_lossy(&bytes[at..bytes.len().min(at + 200)]).into_owned()
            };
            panic!(
               "{path} differs at byte {at}\nexpected: {}\ncompiled: {}",
               show(&expected),
               show(actual)
            );
         }
         seen += 1;
      }
   }
   if seen != output.len() {
      let missing: Vec<_> = output
         .keys()
         .filter(|path| !root.join(path).is_file())
         .collect();
      panic!("missing files in {}: {missing:?}", root.display());
   }
}
