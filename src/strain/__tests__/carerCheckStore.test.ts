import { act, renderHook } from '@testing-library/react-native';

import { forgetUserRows, localDb, purgeUser } from '../../lib/local/db';
import { listOutbox } from '../../lib/outbox/outbox';
import { clearLocalDb } from '../../test/localDbTest';
import { saveCarerCheck, useCarerCheck } from '../carerCheckStore';

jest.mock('expo-sqlite', () => require('../../test/sqliteNode'));

beforeEach(clearLocalDb);

// 2026-12-07 is a Monday.
const WEEK = '2026-12-07';

test('a check is one row for its week and one save_carer_check with the four answers under their column names', () => {
  saveCarerCheck('user-a', { weekStart: WEEK, sleep: 2, ownTime: 1, overwhelmed: 2, health: 0 });

  expect(localDb().getAllSync('SELECT user_id, local_date, sleep, own_time, overwhelmed, health, dirty FROM carer_checks;')).toEqual([
    { user_id: 'user-a', local_date: WEEK, sleep: 2, own_time: 1, overwhelmed: 2, health: 0, dirty: 1 },
  ]);
  const ops = listOutbox('user-a');
  expect(ops.map((op) => [op.kind, op.args, op.recordKey])).toEqual([
    ['save_carer_check', { p_local_date: WEEK, p_fields: { sleep: 2, own_time: 1, overwhelmed: 2, health: 0 } }, `carer:${WEEK}`],
  ]);
});

test('answering the same week again replaces the row and queues the new answers', () => {
  saveCarerCheck('user-a', { weekStart: WEEK, sleep: 2, ownTime: 1, overwhelmed: 2, health: 0 });
  saveCarerCheck('user-a', { weekStart: WEEK, sleep: 0, ownTime: 0, overwhelmed: 1, health: 0 });
  expect(localDb().getAllSync('SELECT sleep, own_time, overwhelmed, health FROM carer_checks;')).toEqual([{ sleep: 0, own_time: 0, overwhelmed: 1, health: 0 }]);
  expect(listOutbox('user-a')).toHaveLength(2);
});

test('a day that is not a Monday, or an answer the server would refuse, writes nothing and queues nothing', () => {
  expect(() => {
    saveCarerCheck('user-a', { weekStart: '2026-12-08', sleep: 1, ownTime: 1, overwhelmed: 1, health: 1 });
  }).toThrow(RangeError);
  expect(() => {
    saveCarerCheck('user-a', { weekStart: WEEK, sleep: 3 as 2, ownTime: 1, overwhelmed: 1, health: 1 });
  }).toThrow(RangeError);
  expect(localDb().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM carer_checks;')?.n).toBe(0);
  expect(listOutbox('user-a')).toEqual([]);
});

test("the hook reads the week's check for its own account and follows a save", async () => {
  saveCarerCheck('user-b', { weekStart: WEEK, sleep: 2, ownTime: 2, overwhelmed: 2, health: 2 });
  const { result } = await renderHook(() => useCarerCheck('user-a', WEEK));
  expect(result.current).toBeNull();
  await act(async () => {
    saveCarerCheck('user-a', { weekStart: WEEK, sleep: 1, ownTime: 0, overwhelmed: 2, health: 0 });
    await Promise.resolve();
  });
  expect(result.current).toEqual({ weekStart: WEEK, sleep: 1, ownTime: 0, overwhelmed: 2, health: 0 });
});

// The check rides the mirror's generic sign-out and deletion paths under its own record key.
test('a check still waiting to be sent survives a sign-out purge, and an account deletion removes it', () => {
  saveCarerCheck('user-a', { weekStart: WEEK, sleep: 1, ownTime: 1, overwhelmed: 1, health: 1 });
  expect(purgeUser('user-a')).toBe(false);
  expect(localDb().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM carer_checks;')?.n).toBe(1);
  forgetUserRows('user-a');
  expect(localDb().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM carer_checks;')?.n).toBe(0);
  expect(listOutbox('user-a')).toEqual([]);
});

test('a check already sent goes with a sign-out purge', () => {
  saveCarerCheck('user-a', { weekStart: WEEK, sleep: 1, ownTime: 1, overwhelmed: 1, health: 1 });
  localDb().execSync("DELETE FROM outbox; UPDATE carer_checks SET dirty = 0;");
  expect(purgeUser('user-a')).toBe(true);
  expect(localDb().getFirstSync<{ n: number }>('SELECT count(*) AS n FROM carer_checks;')?.n).toBe(0);
});
