-- A quota kind for wrong invitation codes. Alone in its migration: a new enum value cannot be used in the transaction
-- that adds it (docs/database.md#ai-quotas).
alter type public.quota_kind add value if not exists 'invite_code';
