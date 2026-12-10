// A pack with only the check-in, registered nowhere: what a condition without episodes or a cabinet looks like.
import { type ConditionPack, hasModules, packFor } from '../index.ts';

const migraine = packFor('migraine');
const weakness = migraine.redFlags.find((flag) => flag.key === 'weakness');
if (weakness === undefined || !hasModules(migraine, 'checkin')) throw new Error("the fixture copies migraine's weakness flag and sleep bands");

export const checkinOnly: ConditionPack = Object.freeze({
  id: 'fixture_checkin_only',
  dayStartHour: migraine.dayStartHour,
  redFlags: Object.freeze([weakness]),
  push: migraine.push,
  modules: Object.freeze({ checkin: Object.freeze({ sleepBandHours: migraine.modules.checkin.sleepBandHours }) }),
});
