// Conditions for tests: the check-in-only fixture for `<ConditionProvider pack={checkinOnly}>`, never registered, and
// migraine's episode catalogs for the store calls and helpers that take a condition's settings.
import { hasModules, packFor } from '../condition';
import type { EpisodeSettings } from '../condition';

export { checkinOnly } from '../../supabase/functions/_shared/condition/__tests__/fixtureCondition.ts';

const migraine = packFor('migraine');
if (!hasModules(migraine, 'episodes')) throw new Error('migraine declares the episodes module');
export const migraineEpisodes: EpisodeSettings = migraine.modules.episodes;
