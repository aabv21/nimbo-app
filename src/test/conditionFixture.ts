// Conditions for tests: the fixture packs for `<ConditionProvider pack={…}>`, never registered, and migraine typed with
// every module it declares (and brain health with its one), for the helpers and store calls that take a pack or a module's settings.
import { packFor, requireModules } from '../condition';
import type { EpisodeSettings, ModuleName, PackWith } from '../condition';

export { checkinOnly, episodesAndCabinet } from '../../supabase/functions/_shared/condition/__tests__/fixtureCondition.ts';

export const migraine: PackWith<Exclude<ModuleName, 'habits' | 'carelog' | 'strain'>> = requireModules(packFor('migraine'), 'episodes', 'cabinet', 'overuse', 'checkin', 'insights', 'signals', 'companion');
export const migraineEpisodes: EpisodeSettings = migraine.modules.episodes;
export const brainHealth: PackWith<'habits'> = requireModules(packFor('brain_health'), 'habits');
export const careRecord: PackWith<'carelog'> = requireModules(packFor('care_record'), 'carelog');
export const caregiving: PackWith<'strain'> = requireModules(packFor('caregiving'), 'strain');
