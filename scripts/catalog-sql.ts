// Prints public.catalog_keys() from the condition pack, so the SQL lists cannot drift from the TypeScript ones.
// Paste the output into a new migration whenever a catalog changes.

import { pathToFileURL } from 'node:url';

import { catalogKeys, packFor, requireModules } from '../supabase/functions/_shared/condition/index.ts';
import type { CatalogName, EpisodeSettings } from '../supabase/functions/_shared/condition/index.ts';

const CATALOGS: readonly CatalogName[] = ['painAreas', 'symptoms', 'triggers', 'reliefs'];

export function catalogKeysSql(settings: EpisodeSettings): string {
  const branches = CATALOGS.map((catalog) => {
    const keys = catalogKeys(settings, catalog)
      .map((key) => `'${key}'`)
      .join(', ');
    return `    when '${catalog}' then array[${keys}]::text[]`;
  });
  return [
    'create or replace function public.catalog_keys(p_catalog text)',
    'returns text[]',
    'language sql',
    'immutable',
    "set search_path = ''",
    'as $$',
    '  select case p_catalog',
    ...branches,
    '  end;',
    '$$;',
  ].join('\n');
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const migraine = requireModules(packFor('migraine'), 'episodes');
  console.log(catalogKeysSql(migraine.modules.episodes));
}
