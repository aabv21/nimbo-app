-- export-data spends one `export` unit a day per user, so the full read of every table cannot be run in a loop.
-- Alone in its migration: a new enum value is unusable in the transaction that adds it.

alter type public.quota_kind add value if not exists 'export';
