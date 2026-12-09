CREATE TABLE submission (
   id INTEGER PRIMARY KEY, ref_year INTEGER NOT NULL, ref_seq INTEGER NOT NULL, reference TEXT NOT NULL UNIQUE,
   created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, decided_at INTEGER, reminded_at INTEGER, content_purged_at INTEGER,
   state TEXT NOT NULL, kind TEXT NOT NULL, lang TEXT NOT NULL,
   title TEXT, existing_entry TEXT, claim TEXT, sources TEXT, body TEXT, body_hash TEXT,
   email TEXT, ip_hash TEXT, spam_score INTEGER NOT NULL DEFAULT 0, spam_reasons TEXT,
   notice_version TEXT NOT NULL, licence_version TEXT NOT NULL,
   receipt_hash TEXT UNIQUE, contributor_id TEXT, published_entries TEXT, reject_reason TEXT,
   UNIQUE (ref_year, ref_seq));
CREATE TABLE question (id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submission(id) ON DELETE CASCADE,
   at INTEGER NOT NULL, author TEXT NOT NULL CHECK (author IN ('owner', 'contributor')), text TEXT NOT NULL);
CREATE TABLE event (id INTEGER PRIMARY KEY, submission_id INTEGER NOT NULL REFERENCES submission(id),
   at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, from_state TEXT, to_state TEXT);
CREATE TABLE credit (id TEXT PRIMARY KEY, submission_id INTEGER NOT NULL UNIQUE REFERENCES submission(id),
   name TEXT, proposed_name TEXT, credited INTEGER NOT NULL);
CREATE TABLE admin (id INTEGER PRIMARY KEY CHECK (id = 1), email TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE session (id_hash TEXT PRIMARY KEY, created_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL);
CREATE TABLE reset_token (hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, used_at INTEGER);
CREATE TABLE email_outbox (id INTEGER PRIMARY KEY, idempotency_key TEXT NOT NULL UNIQUE, submission_id INTEGER,
   recipient TEXT NOT NULL CHECK (recipient IN ('owner', 'contributor', 'admin')), subject TEXT NOT NULL, text TEXT NOT NULL,
   created_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL,
   sent_at INTEGER, failed_at INTEGER, last_error TEXT);
CREATE TABLE ip_key (day TEXT PRIMARY KEY, key BLOB NOT NULL);
