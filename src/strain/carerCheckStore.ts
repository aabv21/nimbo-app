// The weekly check of someone who accompanies another person, on the phone: one mirror row per week, under its Monday,
// written together with its outbox operation. It is the caregiver's own; nothing here is shared with anyone.
import { useCallback } from 'react';

import { mondayOf } from '../habits/week';
import { localDb } from '../lib/local/db';
import { useLocalQuery } from '../lib/local/useLocalQuery';
import { enqueue } from '../lib/outbox/outbox';

/** An answer is its place in the pack's list: 0 no, 1 sometimes, 2 often. */
export type Answer = 0 | 1 | 2;

export interface CarerCheck {
  /** The Monday of the week, on the caregiver's calendar. */
  weekStart: string;
  sleep: Answer;
  ownTime: Answer;
  overwhelmed: Answer;
  health: Answer;
}

interface CheckRow {
  local_date: string;
  sleep: Answer;
  own_time: Answer;
  overwhelmed: Answer;
  health: Answer;
}

const isAnswer = (value: number): value is Answer => value === 0 || value === 1 || value === 2;

/**
 * Saves the whole check for its week and queues one `save_carer_check`. A day that is not a Monday, or an answer the
 * server would refuse, is a `RangeError` and nothing is written. Synchronous: the row and the operation commit together.
 */
export function saveCarerCheck(userId: string, check: CarerCheck): void {
  const answers = [check.sleep, check.ownTime, check.overwhelmed, check.health];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(check.weekStart) || mondayOf(check.weekStart) !== check.weekStart) throw new RangeError('A check belongs to the Monday of its week.');
  if (!answers.every(isAnswer)) throw new RangeError('An answer is out of range.');
  const now = new Date().toISOString();
  const db = localDb();
  db.withTransactionSync(() => {
    db.runSync(
      `INSERT INTO carer_checks (user_id, local_date, sleep, own_time, overwhelmed, health, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id, local_date) DO UPDATE SET sleep = excluded.sleep, own_time = excluded.own_time,
         overwhelmed = excluded.overwhelmed, health = excluded.health, updated_at = excluded.updated_at;`,
      [userId, check.weekStart, ...answers, now, now],
    );
    enqueue(userId, 'save_carer_check', {
      p_local_date: check.weekStart,
      p_fields: { sleep: check.sleep, own_time: check.ownTime, overwhelmed: check.overwhelmed, health: check.health },
    });
  });
}

/** The user's check for the week that starts on `weekStart`; null when that week is not answered. */
export function useCarerCheck(userId: string, weekStart: string): CarerCheck | null {
  const read = useCallback((): CarerCheck | null => {
    const row = localDb().getFirstSync<CheckRow>('SELECT local_date, sleep, own_time, overwhelmed, health FROM carer_checks WHERE user_id = ? AND local_date = ?;', [userId, weekStart]);
    return row === null ? null : { weekStart: row.local_date, sleep: row.sleep, ownTime: row.own_time, overwhelmed: row.overwhelmed, health: row.health };
  }, [userId, weekStart]);
  return useLocalQuery(['carer_checks'], read);
}
