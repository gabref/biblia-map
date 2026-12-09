//! Submission states, who may move between them, and the small closed vocabularies.

use std::fmt;
use std::str::FromStr;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum State {
   Received,
   InReview,
   NeedsInfo,
   Accepted,
   Published,
   Rejected,
   Withdrawn,
   Spam,
}

impl State {
   pub fn as_str(self) -> &'static str {
      match self {
         State::Received => "received",
         State::InReview => "in_review",
         State::NeedsInfo => "needs_info",
         State::Accepted => "accepted",
         State::Published => "published",
         State::Rejected => "rejected",
         State::Withdrawn => "withdrawn",
         State::Spam => "spam",
      }
   }

   /// The state a contributor is shown: spam looks like a plain receipt.
   pub fn public(self) -> State {
      match self {
         State::Spam => State::Received,
         other => other,
      }
   }

   pub fn is_decision(self) -> bool {
      matches!(
         self,
         State::Published | State::Rejected | State::Spam | State::Withdrawn
      )
   }
}

impl fmt::Display for State {
   fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
      f.write_str(self.as_str())
   }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParseError(pub String);

impl fmt::Display for ParseError {
   fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
      write!(f, "unknown value `{}`", self.0)
   }
}

impl std::error::Error for ParseError {}

impl FromStr for State {
   type Err = ParseError;

   fn from_str(s: &str) -> Result<State, ParseError> {
      Ok(match s {
         "received" => State::Received,
         "in_review" => State::InReview,
         "needs_info" => State::NeedsInfo,
         "accepted" => State::Accepted,
         "published" => State::Published,
         "rejected" => State::Rejected,
         "withdrawn" => State::Withdrawn,
         "spam" => State::Spam,
         other => return Err(ParseError(other.to_owned())),
      })
   }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Actor {
   Owner,
   Contributor,
   System,
}

impl Actor {
   pub fn as_str(self) -> &'static str {
      match self {
         Actor::Owner => "owner",
         Actor::Contributor => "contributor",
         Actor::System => "system",
      }
   }
}

impl FromStr for Actor {
   type Err = ParseError;

   fn from_str(s: &str) -> Result<Actor, ParseError> {
      Ok(match s {
         "owner" => Actor::Owner,
         "contributor" => Actor::Contributor,
         "system" => Actor::System,
         other => return Err(ParseError(other.to_owned())),
      })
   }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Kind {
   Person,
   Event,
   Place,
   Prophecy,
   Writing,
   Other,
}

impl Kind {
   pub fn as_str(self) -> &'static str {
      match self {
         Kind::Person => "person",
         Kind::Event => "event",
         Kind::Place => "place",
         Kind::Prophecy => "prophecy",
         Kind::Writing => "writing",
         Kind::Other => "other",
      }
   }
}

impl FromStr for Kind {
   type Err = ParseError;

   fn from_str(s: &str) -> Result<Kind, ParseError> {
      Ok(match s {
         "person" => Kind::Person,
         "event" => Kind::Event,
         "place" => Kind::Place,
         "prophecy" => Kind::Prophecy,
         "writing" => Kind::Writing,
         "other" => Kind::Other,
         other => return Err(ParseError(other.to_owned())),
      })
   }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Basis {
   Scripture,
   Publication,
   Historical,
}

impl Basis {
   pub fn as_str(self) -> &'static str {
      match self {
         Basis::Scripture => "scripture",
         Basis::Publication => "publication",
         Basis::Historical => "historical",
      }
   }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Lang {
   En,
   It,
}

impl Lang {
   pub fn as_str(self) -> &'static str {
      match self {
         Lang::En => "en",
         Lang::It => "it",
      }
   }
}

impl FromStr for Lang {
   type Err = ParseError;

   fn from_str(s: &str) -> Result<Lang, ParseError> {
      Ok(match s {
         "en" => Lang::En,
         "it" => Lang::It,
         other => return Err(ParseError(other.to_owned())),
      })
   }
}

/// Which stage moves each actor may make (spec §5.2, plus §5.8's automatic moves).
pub fn can_move(from: State, to: State, actor: Actor) -> bool {
   use State::*;
   match actor {
      Actor::Owner => matches!(
         (from, to),
         (Received, InReview)
            | (InReview, NeedsInfo | Accepted | Rejected | Spam)
            | (NeedsInfo, InReview | Rejected)
            | (Accepted, Published | InReview)
            | (Spam, InReview)
      ),
      Actor::Contributor => {
         (from == NeedsInfo && to == InReview)
            || (to == Withdrawn && !matches!(from, Spam | Withdrawn))
      }
      Actor::System => matches!(
         (from, to),
         (NeedsInfo | Received | InReview | Accepted, Rejected)
      ),
   }
}

#[cfg(test)]
mod tests {
   use super::*;

   #[test]
   fn moves_follow_the_spec_table() {
      use State::*;
      assert!(can_move(Received, InReview, Actor::Owner));
      assert!(!can_move(Received, Accepted, Actor::Owner));
      assert!(can_move(NeedsInfo, InReview, Actor::Contributor));
      assert!(can_move(Published, Withdrawn, Actor::Contributor));
      assert!(!can_move(Spam, Withdrawn, Actor::Contributor));
      assert!(!can_move(Accepted, Rejected, Actor::Owner));
      assert!(can_move(Accepted, Rejected, Actor::System));
      assert_eq!(Spam.public(), Received);
   }

   #[test]
   fn states_round_trip_and_decisions_are_marked() {
      for s in [
         State::Received,
         State::InReview,
         State::NeedsInfo,
         State::Accepted,
         State::Published,
         State::Rejected,
         State::Withdrawn,
         State::Spam,
      ] {
         assert_eq!(s.as_str().parse::<State>(), Ok(s));
         assert_eq!(
            serde_json::to_string(&s).unwrap(),
            format!("\"{}\"", s.as_str())
         );
      }
      assert!("nope".parse::<State>().is_err());
      assert!(State::Spam.is_decision() && State::Published.is_decision());
      assert!(!State::Accepted.is_decision() && !State::NeedsInfo.is_decision());
   }
}
