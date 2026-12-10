// A day's habits on the phone: one mirror row per local date, written together with its outbox operation.
import { useCallback } from 'react';

import { checkedDate } from '../checkin/checkinStore';
import type { Json } from '../lib/database.types';
import { localDb } from '../lib/local/db';
import { useLocalQuery } from '../lib/local/useLocalQuery';
import { enqueue } from '../lib/outbox/outbox';

export interface HabitDay {
  localDate: string;
  /** Minutes of activity; the pack's last choice stands for "that or more". */
  activityMinutes: number;
  vigorous: boolean;
  social: boolean;
  mental: boolean;
  alcohol: boolean;
  smoked: boolean;
  /** An operation for this row is still unsent. */
  dirty: boolean;
}

export type HabitFields = Partial<Omit<HabitDay, 'localDate' | 'dirty'>>;

interface HabitRow {
  local_date: string;
  activity_minutes: number;
  vigorous: number;
  social: number;
  mental: number;
  alcohol: number;
  smoked: number;
  dirty: number;
}

const COLUMNS = 'local_date, activity_minutes, vigorous, social, mental, alcohol, smoked, dirty';

/** The column (and RPC key) of each field; the only names that ever reach the SQL text. */
const COLUMN_OF: Readonly<Record<keyof HabitFields, string>> = {
  activityMinutes: 'activity_minutes',
  vigorous: 'vigorous',
  social: 'social',
  mental: 'mental',
  alcohol: 'alcohol',
  smoked: 'smoked',
};

const FIELD_NAMES = Object.keys(COLUMN_OF) as (keyof HabitFields)[];
/** The server's bound (`habit_days.activity_minutes`): a day's length. */
const MAX_MINUTES = 1440;

function toHabitDay(row: HabitRow): HabitDay {
  return {
    localDate: row.local_date,
    activityMinutes: row.activity_minutes,
    vigorous: row.vigorous === 1,
    social: row.social === 1,
    mental: row.mental === 1,
    alcohol: row.alcohol === 1,
    smoked: row.smoked === 1,
    dirty: row.dirty === 1,
  };
}

/**
 * Merges the keys present into the day's row and queues one `save_habit_day` with those keys; with none, the day is
 * saved as answered with nothing done. A date or a number of minutes the server would refuse is a `RangeError` and
 * nothing is written. Synchronous: the mirror row and the operation are committed together before it returns.
 */
export function saveHabitDay(userId: string, localDate: string, fields: HabitFields): void {
  checkedDate(localDate);
  const minutes = fields.activityMinutes;
  if (minutes !== undefined && (!Number.isInteger(minutes) || minutes < 0 || minutes > MAX_MINUTES)) throw new RangeError('The minutes are out of range.');
  const values: [string, number][] = [];
  const rpcFields: Record<string, Json> = {};
  for (const name of FIELD_NAMES) {
    const value = fields[name];
    if (value === undefined) continue;
    const column = COLUMN_OF[name];
    values.push([column, typeof value === 'boolean' ? (value ? 1 : 0) : value]);
    rpcFields[column] = value;
  }
  const now = new Date().toISOString();
  const names = values.map(([column]) => column);
  const db = localDb();
  db.withTransactionSync(() => {
    // Every name comes from COLUMN_OF, never from input.
    db.runSync(
      `INSERT INTO habit_days (user_id, local_date, ${[...names, 'created_at', 'updated_at'].join(', ')})
       VALUES (?, ?, ${[...names, '', ''].map(() => '?').join(', ')})
       ON CONFLICT (user_id, local_date) DO UPDATE SET ${[...names, 'updated_at'].map((column) => `${column} = excluded.${column}`).join(', ')};`,
      [userId, localDate, ...values.map(([, stored]) => stored), now, now],
    );
    enqueue(userId, 'save_habit_day', { p_local_date: localDate, p_fields: rpcFields });
  });
}

/** The user's habit days from `fromDate` to `toDate` inclusive, oldest first. */
export function useHabitDays(userId: string, fromDate: string, toDate: string): readonly HabitDay[] {
  const read = useCallback(
    () =>
      localDb()
        .getAllSync<HabitRow>(`SELECT ${COLUMNS} FROM habit_days WHERE user_id = ? AND local_date >= ? AND local_date <= ? ORDER BY local_date;`, [
          userId,
          fromDate,
          toDate,
        ])
        .map(toHabitDay),
    [userId, fromDate, toDate],
  );
  return useLocalQuery(['habit_days'], read);
}
