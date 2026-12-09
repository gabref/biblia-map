mod common;

use bibliamap_submissions::config::Config;
use bibliamap_submissions::crypto::{ReceiptKey, is_credit_id, sha256_hex};
use bibliamap_submissions::db::Db;
use bibliamap_submissions::model::{Actor, Basis, Kind, Lang, State};
use bibliamap_submissions::store::*;
use common::T0;
use rusqlite::Connection;

const NEW_YEAR_2027: i64 = 1_798_761_600;

fn db() -> Db {
   Db::open_in_memory().expect("in-memory db")
}

fn new(state: State, credit: Option<&str>) -> NewSubmission {
   NewSubmission {
      kind: Kind::Event,
      title: "Jerusalem falls".into(),
      existing_entry: Some("jerusalem-falls".into()),
      claim: "It fell in 607 BCE.".into(),
      sources: vec![SourceRow {
         basis: Basis::Scripture,
         citation: "Jer 52:12".into(),
         link: None,
      }],
      body: Some("long text".into()),
      credit_name: credit.map(str::to_owned),
      email: Some("a@example.org".into()),
      lang: Lang::It,
      ip_hash: Some("iphash".into()),
      body_hash: Some("bodyhash".into()),
      spam_score: 3,
      spam_reasons: vec!["unknown host example.org".into()],
      state,
      notice_version: "n1".into(),
      licence_version: "l1".into(),
   }
}

fn key() -> ReceiptKey {
   Config::for_tests().receipt_key()
}

fn count(conn: &Connection, sql: &str) -> i64 {
   conn.query_row(sql, [], |r| r.get(0)).unwrap()
}

fn opt_text(conn: &Connection, col: &str, id: i64) -> Option<String> {
   conn
      .query_row(
         &format!("SELECT {col} FROM submission WHERE id = ?1"),
         [id],
         |r| r.get(0),
      )
      .unwrap()
}

#[test]
fn references_count_per_year() {
   assert_eq!(reference(2026, 42), "RS-2026-0042");
   assert_eq!(reference(2026, 10000), "RS-2026-10000");
   db().with(|c| {
      let a = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      let b = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      let n = insert_submission(c, &key(), &new(State::Received, None), NEW_YEAR_2027).unwrap();
      assert_eq!(a.reference, "RS-2026-0001");
      assert_eq!(b.reference, "RS-2026-0002");
      assert_eq!(n.reference, "RS-2027-0001");
   });
}

#[test]
fn insert_stores_only_the_receipt_hash_and_one_credit() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, Some("Anna")), T0).unwrap();
      let s = load(c, created.id).unwrap().unwrap();
      assert_eq!(
         s.receipt_hash.as_deref(),
         Some(sha256_hex(created.token.as_bytes()).as_str())
      );
      assert_eq!(s.sources.len(), 1);
      assert_eq!(s.state, State::Received);
      assert_eq!(s.decided_at, None);
      assert_eq!(s.title.as_deref(), Some("Jerusalem falls"));
      let columns = [
         "title",
         "existing_entry",
         "claim",
         "sources",
         "body",
         "body_hash",
         "email",
         "ip_hash",
         "spam_reasons",
         "receipt_hash",
         "contributor_id",
         "reference",
      ];
      for col in columns {
         assert_ne!(
            opt_text(c, col, created.id).as_deref(),
            Some(created.token.as_str()),
            "{col}"
         );
      }
      let credit = credit_for(c, created.id).unwrap().unwrap();
      assert!(is_credit_id(&credit.id));
      assert_eq!(credit.name.as_deref(), Some("Anna"));
      assert_eq!(credit.proposed_name, None);
      assert!(credit.credited);
      assert_eq!(s.contributor_id.as_deref(), Some(credit.id.as_str()));
      assert_eq!(
         find_by_receipt(c, &created.token).unwrap(),
         Some(created.id)
      );
      assert_eq!(find_by_receipt(c, "nope").unwrap(), None);
      let (actor, action, from, to): (String, String, Option<String>, Option<String>) = c
         .query_row(
            "SELECT actor, action, from_state, to_state FROM event WHERE id = ?1",
            [created.event_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
         )
         .unwrap();
      assert_eq!(
         (actor.as_str(), action.as_str(), from, to.as_deref()),
         ("system", "move", None, Some("received"))
      );
      assert_eq!(count(c, "SELECT COUNT(*) FROM event"), 1);

      let spam = insert_submission(c, &key(), &new(State::Spam, None), T0).unwrap();
      assert_eq!(load(c, spam.id).unwrap().unwrap().decided_at, Some(T0));
      assert!(credit_for(c, spam.id).unwrap().is_some());
   });
}

#[test]
fn an_owner_question_restarts_the_clock() {
   db().with(|c| {
      let id = insert_submission(c, &key(), &new(State::Received, None), T0)
         .unwrap()
         .id;
      move_state(c, id, State::InReview, Actor::Owner, T0).unwrap();
      move_state(c, id, State::NeedsInfo, Actor::Owner, T0 + 10).unwrap();
      add_question(c, id, Actor::Owner, "which year?", T0 + 20).unwrap();
      add_question(c, id, Actor::Owner, "and the source?", T0 + 100).unwrap();
      let s = load(c, id).unwrap().unwrap();
      assert_eq!(s.updated_at, T0 + 100);
      assert_eq!(s.state, State::NeedsInfo);
      let qs = questions(c, id).unwrap();
      assert_eq!(qs.len(), 2);
      assert_eq!(qs[0].text, "which year?");
      assert_eq!(qs[0].author, Actor::Owner);
   });
}

#[test]
fn a_bad_move_is_refused_and_logs_nothing() {
   db().with(|c| {
      let id = insert_submission(c, &key(), &new(State::Received, None), T0)
         .unwrap()
         .id;
      let before = count(c, "SELECT COUNT(*) FROM event");
      let err = move_state(c, id, State::Published, Actor::Owner, T0 + 1).unwrap_err();
      assert!(matches!(
         err,
         StoreError::BadMove {
            from: State::Received,
            to: State::Published
         }
      ));
      assert_eq!(count(c, "SELECT COUNT(*) FROM event"), before);
      assert_eq!(load(c, id).unwrap().unwrap().state, State::Received);
      assert!(matches!(
         move_state(c, 999, State::InReview, Actor::Owner, T0),
         Err(StoreError::NotFound)
      ));
   });
}

#[test]
fn a_move_sets_decided_at_and_clears_the_reminder() {
   db().with(|c| {
      let id = insert_submission(c, &key(), &new(State::Received, None), T0)
         .unwrap()
         .id;
      move_state(c, id, State::InReview, Actor::Owner, T0 + 1).unwrap();
      c.execute("UPDATE submission SET reminded_at = 5 WHERE id = ?1", [id])
         .unwrap();
      move_state(c, id, State::Rejected, Actor::Owner, T0 + 2).unwrap();
      let s = load(c, id).unwrap().unwrap();
      assert_eq!(s.decided_at, Some(T0 + 2));
      assert_eq!(s.updated_at, T0 + 2);
      assert_eq!(s.reminded_at, None);
   });
}

fn events(conn: &Connection, id: i64) -> Vec<(String, String, Option<String>, Option<String>)> {
   let mut st = conn
      .prepare(
         "SELECT actor, action, from_state, to_state FROM event WHERE submission_id = ?1 ORDER BY id",
      )
      .unwrap();
   st.query_map([id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
      .unwrap()
      .map(Result::unwrap)
      .collect()
}

#[test]
fn withdraw_wipes_personal_data_and_keeps_a_tombstone() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, Some("Anna")), T0).unwrap();
      let id = created.id;
      move_state(c, id, State::InReview, Actor::Owner, T0 + 1).unwrap();
      move_state(c, id, State::NeedsInfo, Actor::Owner, T0 + 2).unwrap();
      add_question(c, id, Actor::Owner, "which year?", T0 + 3).unwrap();
      c.execute(
         "INSERT INTO email_outbox (idempotency_key, submission_id, recipient, subject, text, created_at, next_attempt_at)
          VALUES ('k1', ?1, 'contributor', 's', 't', 1, 1), ('k2', ?1, 'owner', 's', 't', 1, 1),
                 ('k3', ?1, 'contributor', 's', 't', 1, 1)",
         [id],
      )
      .unwrap();
      c.execute(
         "UPDATE email_outbox SET sent_at = 9 WHERE idempotency_key = 'k3'",
         [],
      )
      .unwrap();
      let created_at = load(c, id).unwrap().unwrap().created_at;

      withdraw(c, id, Actor::Contributor, T0 + 50).unwrap();

      for col in [
         "title",
         "existing_entry",
         "claim",
         "sources",
         "body",
         "body_hash",
         "email",
         "ip_hash",
         "receipt_hash",
         "spam_reasons",
      ] {
         assert_eq!(opt_text(c, col, id), None, "{col}");
      }
      assert_eq!(
         count(c, "SELECT COUNT(*) FROM question"),
         0,
         "questions gone"
      );
      assert!(credit_for(c, id).unwrap().is_none());
      let s = load(c, id).unwrap().unwrap();
      assert_eq!(s.state, State::Withdrawn);
      assert_eq!(s.decided_at, Some(T0 + 50));
      assert_eq!(s.updated_at, T0 + 50);
      assert_eq!(s.content_purged_at, Some(T0 + 50));
      assert_eq!(s.reference, created.reference);
      assert_eq!(s.created_at, created_at);
      assert_eq!(s.kind, Kind::Event);
      assert_eq!(s.spam_score, 3);
      assert_eq!(find_by_receipt(c, &created.token).unwrap(), None);
      assert_eq!(
         count(
            c,
            "SELECT COUNT(*) FROM email_outbox WHERE recipient = 'contributor' AND sent_at IS NULL"
         ),
         0
      );
      assert_eq!(
         count(c, "SELECT COUNT(*) FROM email_outbox"),
         1,
         "only the sent row stays"
      );
      assert_eq!(
         count(
            c,
            "SELECT COUNT(*) FROM email_outbox WHERE subject = '' AND text = '' AND sent_at = 9"
         ),
         1,
         "and its text is blanked"
      );
      let ev = events(c, id);
      let tail = &ev[ev.len() - 2..];
      assert_eq!(
         tail[0],
         ("contributor".into(), "erase".into(), None, None)
      );
      assert_eq!(
         tail[1],
         (
            "contributor".into(),
            "move".into(),
            Some("needs_info".into()),
            Some("withdrawn".into())
         )
      );
   });
}

#[test]
fn the_owner_can_erase_from_any_state() {
   db().with(|c| {
      let received = insert_submission(c, &key(), &new(State::Received, None), T0)
         .unwrap()
         .id;
      let accepted = insert_submission(c, &key(), &new(State::Accepted, Some("Bo")), T0)
         .unwrap()
         .id;
      for id in [received, accepted] {
         withdraw(c, id, Actor::Owner, T0 + 5).unwrap();
         assert_eq!(load(c, id).unwrap().unwrap().state, State::Withdrawn);
         let ev = events(c, id);
         assert_eq!(ev[ev.len() - 2].1, "erase");
         assert_eq!(ev[ev.len() - 2].0, "owner");
         assert_eq!(ev[ev.len() - 1].1, "move");
         assert_eq!(ev[ev.len() - 1].0, "owner");
         assert_eq!(ev[ev.len() - 1].3.as_deref(), Some("withdrawn"));
      }
      assert!(matches!(
         withdraw(c, 999, Actor::Owner, T0),
         Err(StoreError::NotFound)
      ));
   });
}

#[test]
fn withdrawing_spam_wipes_it_but_keeps_spam() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Spam, None), T0).unwrap();
      withdraw(c, created.id, Actor::Owner, T0 + 9).unwrap();
      let s = load(c, created.id).unwrap().unwrap();
      assert_eq!(s.state, State::Spam);
      for col in ["title", "claim", "email", "receipt_hash", "spam_reasons"] {
         assert_eq!(opt_text(c, col, created.id), None, "{col}");
      }
      assert!(
         events(c, created.id)
            .iter()
            .all(|e| e.1 != "move" || e.3.as_deref() != Some("withdrawn"))
      );
      assert_eq!(events(c, created.id).last().unwrap().1, "erase");
   });
}

#[test]
fn free_text_reasons_go_with_the_content_but_fixed_ones_stay() {
   let db = db();
   db.with(|c| {
      let a = insert_submission(c, &key(), &new(State::Received, Some("Anna")), 1_000).unwrap();
      let b = insert_submission(c, &key(), &new(State::Received, Some("Bo")), 1_000).unwrap();
      let d = insert_submission(c, &key(), &new(State::Received, Some("Cy")), 1_000).unwrap();
      for (id, reason) in [
         (a.id, "Anna Rossi wrote from anna@x.test"),
         (b.id, "no answer"),
         (d.id, "expired"),
      ] {
         c.execute(
            "UPDATE submission SET reject_reason = ?2 WHERE id = ?1",
            rusqlite::params![id, reason],
         )
         .unwrap();
      }
      purge_content(c, a.id, 2_000).unwrap();
      purge_content(c, b.id, 2_000).unwrap();
      assert_eq!(opt_text(c, "reject_reason", a.id), None);
      assert_eq!(
         opt_text(c, "reject_reason", b.id).as_deref(),
         Some("no answer")
      );
      // Erasure takes the same path.
      c.execute(
         "UPDATE submission SET reject_reason = 'Mr Red, Rome' WHERE id = ?1",
         [d.id],
      )
      .unwrap();
      withdraw(c, d.id, Actor::Owner, 3_000).unwrap();
      assert_eq!(opt_text(c, "reject_reason", d.id), None);
   });
}

#[test]
fn the_receipt_token_is_derived_and_only_its_hash_is_stored() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      let s = load(c, created.id).unwrap().unwrap();
      let nonce = s.receipt_nonce.clone().expect("a nonce");
      assert_eq!(nonce.len(), 16);
      assert_eq!(created.token, key().token(created.id, 0, &nonce));
      assert_eq!(s.receipt_generation, 0);
      assert_eq!(
         s.receipt_hash.as_deref(),
         Some(sha256_hex(created.token.as_bytes()).as_str())
      );
      // rebuilt from the key alone, as after a restart
      assert_eq!(
         receipt_token(c, &key(), created.id).unwrap().as_deref(),
         Some(created.token.as_str())
      );
      let other = ReceiptKey::from_secret(b"a-rotated-challenge-secret-xxxxxxxxxx");
      assert_eq!(receipt_token(c, &other, created.id).unwrap(), None);
   });
}

#[test]
fn a_new_receipt_link_moves_to_the_next_generation() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      let token = reissue_receipt(c, &key(), created.id, T0).unwrap().unwrap();
      let nonce = load(c, created.id).unwrap().unwrap().receipt_nonce.unwrap();
      assert_eq!(token, key().token(created.id, 1, &nonce));
      assert_eq!(load(c, created.id).unwrap().unwrap().receipt_generation, 1);
      assert_eq!(find_by_receipt(c, &token).unwrap(), Some(created.id));
      assert_eq!(find_by_receipt(c, &created.token).unwrap(), None);
      assert_eq!(
         receipt_token(c, &key(), created.id).unwrap().as_deref(),
         Some(token.as_str())
      );
   });
}

#[test]
fn a_row_with_an_old_random_token_has_no_rebuildable_link_until_it_is_reissued() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      let random = bibliamap_submissions::crypto::random_token();
      c.execute(
         "UPDATE submission SET receipt_hash = ?2, receipt_nonce = NULL WHERE id = ?1",
         rusqlite::params![created.id, sha256_hex(random.as_bytes())],
      )
      .unwrap();
      assert_eq!(receipt_token(c, &key(), created.id).unwrap(), None);
      assert_eq!(find_by_receipt(c, &random).unwrap(), Some(created.id));
      let token = reissue_receipt(c, &key(), created.id, T0).unwrap().unwrap();
      assert_eq!(
         receipt_token(c, &key(), created.id).unwrap().as_deref(),
         Some(token.as_str())
      );
   });
}

#[test]
fn an_erased_submission_has_no_receipt_link() {
   db().with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      withdraw(c, created.id, Actor::Owner, T0).unwrap();
      assert_eq!(receipt_token(c, &key(), created.id).unwrap(), None);
      assert_eq!(reissue_receipt(c, &key(), created.id, T0).unwrap(), None);
      assert_eq!(receipt_token(c, &key(), 999).unwrap(), None);
   });
}

#[test]
fn a_recreated_database_never_maps_an_old_link_to_a_new_row() {
   // a restore or a new database hands out the same id again, with the same key
   let old = db().with(|c| insert_submission(c, &key(), &new(State::Received, None), T0).unwrap());
   let fresh = db();
   fresh.with(|c| {
      let created = insert_submission(c, &key(), &new(State::Received, None), T0).unwrap();
      assert_eq!(created.id, old.id);
      assert_ne!(created.token, old.token);
      assert_eq!(find_by_receipt(c, &old.token).unwrap(), None);
   });
}
