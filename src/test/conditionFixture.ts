// Conditions for tests: the fixture packs for `<ConditionProvider pack={…}>`, never registered, and migraine typed with
// every module it declares, for the helpers and store calls that take a pack or a module's settings.
import { packFor, requireModules } from '../condition';
import type { EpisodeSettings, ModuleName, PackWith } from '../condition';

export { checkinOnly, episodesAndCabinet } from '../../supabase/functions/_shared/condition/__tests__/fixtureCondition.ts';

export const migraine: PackWith<ModuleName> = requireModules(packFor('migraine'), 'episodes', 'cabinet', 'overuse', 'checkin', 'insights', 'signals', 'companion');
export const migraineEpisodes: EpisodeSettings = migraine.modules.episodes;
