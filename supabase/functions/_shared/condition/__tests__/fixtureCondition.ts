// Test-only packs, registered nowhere: what a condition without some of migraine's modules looks like.
import { type ConditionPack, packFor, requireModules, type RedFlag } from '../index.ts';

const migraine = requireModules(packFor('migraine'), 'episodes', 'cabinet', 'checkin');

/** Migraine's `weakness` key with phrases no migraine flag matches, so only a check that reads the pack in view hits it. */
const fixtureRedFlag: RedFlag = Object.freeze({
  key: 'weakness',
  whyKey: 'redflag.why.weakness',
  question: 'Does `message` say a grip gave out?',
  keywords: Object.freeze({
    en: Object.freeze(['grip gave out']),
    es: Object.freeze(['perdí el agarre']),
    pt: Object.freeze(['perdi o aperto da mão']),
  }),
  allOf: Object.freeze([]),
});

export const checkinOnly: ConditionPack = Object.freeze({
  id: 'fixture_checkin_only',
  dayStartHour: migraine.dayStartHour,
  familyKey: null,
  redFlags: Object.freeze([fixtureRedFlag]),
  push: migraine.push,
  modules: Object.freeze({ checkin: Object.freeze({ sleepBandHours: migraine.modules.checkin.sleepBandHours }) }),
});

/** Attacks and a cabinet, with neither the overuse guard nor the companion: a pack `MODULE_NEEDS` allows. */
export const episodesAndCabinet: ConditionPack = Object.freeze({
  id: 'fixture_episodes_cabinet',
  dayStartHour: migraine.dayStartHour,
  familyKey: null,
  redFlags: Object.freeze([fixtureRedFlag]),
  push: migraine.push,
  modules: Object.freeze({ episodes: migraine.modules.episodes, cabinet: migraine.modules.cabinet }),
});
