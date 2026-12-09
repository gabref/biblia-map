-- 16 random bytes per submission, mixed into its derived receipt token, so a restored or new
-- database that hands out the same ids again never matches an old link to a new row. NULL for
-- rows from before: they get a nonce when the owner makes a new receipt link.
ALTER TABLE submission ADD COLUMN receipt_nonce BLOB;
