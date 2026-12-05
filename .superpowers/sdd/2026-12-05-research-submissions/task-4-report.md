# Task 4 report: input validation

Status: DONE. Branch worktree-agent-a5e72e749ecc7341c (merged feat/research-submissions 24ad97c first; the worktree started on main).

Implemented `src/validate.rs` as briefed: SubmissionForm/SourceForm/FieldError/CleanSubmission, validate_form (collects all errors), clean_text, check_name, check_email, has_html, links, check_answer, NOTICE_VERSION/LICENCE_VERSION. `unicode-normalization =0.1.25` pinned in root Cargo.toml (after tracing-subscriber) and used in the crate; `pub mod validate` added to lib.rs. SourceRow lives in store.rs (not model.rs); imported from there.

TDD: RED `cargo test -p bibliamap-submissions --offline --lib validate` with tests only: 47 compile errors (cannot find validate_form/check_name/... in scope), expected. GREEN same command after implementing: all pass (lib 21 passed incl. 14 validate tests; skeleton 4, store 8). fmt, clippy -D warnings (workspace, all targets, offline): exit 0.

Decisions (calls to overrule):
- Limits from plan: title 120, claim 600, citation 200, link 500, existing entry 300, sources 1-8, reasoning/answer 10,000, name 80, email 254. `too_long` carries `max`; `sources_count` carries max 8.
- When sources count is out of range, rows are not validated.
- A stale notice OR licence version gives `notice_changed` on `privacy` and replaces `must_accept` for privacy (never both).
- Blank optional link / existingEntry / email / reasoning -> None. Non-https -> `https_only`; whitespace inside -> `invalid`.
- Email: control chars map to `email`; extra rule: domain may not start/end with `.`; no whitespace in local part.
- Unclosed code fence does not hide HTML (conservative).
- `links()` extracts http:// and https:// URLs, trimming trailing punctuation.
- Structs also derive Debug/Clone and have pub fields.

Files: Cargo.toml, Cargo.lock, crates/bibliamap-submissions/Cargo.toml, src/lib.rs, src/validate.rs.
Concerns: none.
