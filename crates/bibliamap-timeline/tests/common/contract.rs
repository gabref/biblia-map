//! Read the row shapes from the same TypeScript contract the frontend consumes.
use serde_json::Value;
use std::{collections::BTreeMap, sync::LazyLock};

#[derive(Debug, Clone)]
pub struct Key {
   pub name: String,
   pub optional: bool,
   pub nullable: bool,
}

fn nullable(ty: &str) -> bool {
   let mut depth = 0;
   let mut start = 0;
   for (i, c) in ty.char_indices() {
      match c {
         '{' | '[' | '(' | '<' => depth += 1,
         '}' | ']' | ')' | '>' => depth -= 1,
         '|' if depth == 0 => {
            if ty[start..i].trim() == "null" {
               return true;
            }
            start = i + 1;
         }
         _ => {}
      }
   }
   ty[start..].trim() == "null"
}

pub fn interfaces() -> BTreeMap<String, Vec<Key>> {
   let source = include_str!(concat!(
      env!("CARGO_MANIFEST_DIR"),
      "/../../frontend/src/timeline/contract.ts"
   ));
   let mut lines = source.lines().map(str::trim);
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
            nullable: nullable(ty),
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
   static TYPES: LazyLock<BTreeMap<String, Vec<Key>>> = LazyLock::new(interfaces);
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
