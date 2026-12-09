-- Sites the owner trusts on top of the built-in list (spam::KNOWN_HOSTS): links to them, and to
-- their subdomains, are clickable in the admin pages and the owner's email. Exactly the host, as
-- typed and normalised (lowercase ASCII).
CREATE TABLE trusted_site (host TEXT PRIMARY KEY, added_at INTEGER NOT NULL) WITHOUT ROWID;
-- Admin actions that belong to no submission (event needs one): what, when, and the value.
CREATE TABLE admin_event (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, action TEXT NOT NULL, detail TEXT);
