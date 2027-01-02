-- A new quota kind is a migration of its own: Postgres cannot use an enum value in the transaction that adds it.
alter type public.quota_kind add value if not exists 'care_entry';
