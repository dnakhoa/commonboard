-- The two label tables kept rights every other table gave up when it was made: emptying the table,
-- pointing a key at it and hanging a trigger on it. The Data API offers none of the three, so
-- nobody could use them; now they are gone, and what is left is reading, as everywhere else.

revoke truncate, references, trigger on table public.board_labels, public.card_labels from anon, authenticated;
