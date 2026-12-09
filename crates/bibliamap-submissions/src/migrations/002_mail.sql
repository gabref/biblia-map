-- Receipt tokens are derived from CHALLENGE_SECRET, the submission id and this generation; "New
-- receipt link" moves to the next one. Rows from before keep a random token (generation 0 does not
-- match their hash), so mail for them carries no link.
ALTER TABLE submission ADD COLUMN receipt_generation INTEGER NOT NULL DEFAULT 0;
-- The HTML part of a queued mail. Like `text`, it holds a placeholder instead of any receipt link.
ALTER TABLE email_outbox ADD COLUMN html TEXT;
