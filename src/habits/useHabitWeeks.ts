// The habits weeks for Today: the phone's habit days, with the alcohol a check-in already recorded counted once.
import { useMemo } from 'react';

import { useCheckins } from '../checkin/checkinStore';
import type { HabitSettings } from '../condition';
import { useHabitDays } from './habitStore';
import { addDays, mondayOf, weekOf } from './week';
import type { HabitWeeks } from './week';

export function useHabitWeeks(userId: string, today: string, settings: HabitSettings): HabitWeeks {
  const from = addDays(mondayOf(today), -7 * settings.pastWeeks);
  const to = addDays(mondayOf(today), 6);
  const days = useHabitDays(userId, from, to);
  // Alcohol is one fact about the person: where the check-in asks it, its answer counts here too.
  const checkins = useCheckins(userId, from, to);
  return useMemo(() => {
    const alcohol = new Set(checkins.filter((checkin) => checkin.alcohol).map((checkin) => checkin.localDate));
    return weekOf(days, today, settings, alcohol);
  }, [days, checkins, today, settings]);
}
