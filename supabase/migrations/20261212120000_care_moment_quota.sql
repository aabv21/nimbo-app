-- A quota kind for the moments a contact writes in a day. Alone in its migration: a new enum value cannot be used in the
-- transaction that adds it (docs/database.md#ai-quotas).
alter type public.quota_kind add value if not exists 'care_moment';
