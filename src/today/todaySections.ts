// The order of Today's sections: the onboarding priority sets the base, then what needs the user now goes first.
import type { ConditionPack, OveruseLevel } from '../condition';
import { sectionsFor } from '../condition/modules';
import type { Priority } from '../profile/profileRepository';

export type TodaySection = 'signals' | 'medication' | 'checkin' | 'habits' | 'week' | 'carelog' | 'strain' | 'accompany' | 'support';

// The habits entry, its week and the care log close every order: each belongs to something else the person follows, and
// shows under its own selection.
const HABITS: readonly TodaySection[] = ['habits', 'week', 'carelog', 'strain', 'accompany', 'support'];

function base(priority: Priority | null): readonly TodaySection[] {
  switch (priority) {
    case 'fewer':
    case 'triggers':
      return ['signals', 'checkin', 'medication', ...HABITS];
    case 'overuse':
      return ['medication', 'signals', 'checkin', ...HABITS];
    case 'logging':
    case null:
      return ['signals', 'medication', 'checkin', ...HABITS];
  }
}

function lift(order: readonly TodaySection[], section: TodaySection): readonly TodaySection[] {
  return [section, ...order.filter((item) => item !== section)];
}

/**
 * A pending check-in moves up first, then medication above its limits moves above everything. Only the sections of the
 * modules the condition declares are listed.
 */
export function todaySections(input: { priority: Priority | null; overuseLevel: OveruseLevel; checkinDone: boolean; pack: ConditionPack }): readonly TodaySection[] {
  let order = base(input.priority);
  if (!input.checkinDone) order = lift(order, 'checkin');
  if (input.overuseLevel !== 'ok') order = lift(order, 'medication');
  return sectionsFor(input.pack, order);
}
