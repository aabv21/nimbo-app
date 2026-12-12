import { clearLocalDb, insertEpisode } from '../../../test/localDbTest';
import { enqueue } from '../../outbox/outbox';
import { forgetUserRows, localDb, notifyChanged, purgeOtherUsers, purgeUser, subscribeTables } from '../db';

jest.mock('expo-sqlite', () => require('../../../test/sqliteNode'));

test('opens once, at schema version 5, with every mirror table, the outbox and the chat', () => {
  const db = localDb();
  expect(localDb()).toBe(db);
  expect(db.getFirstSync<{ user_version: number }>('PRAGMA user_version;')?.user_version).toBe(5);
  const tables = db
    .getAllSync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name;")
    .map((row) => row.name);
  expect(tables).toEqual(['carer_checks', 'chat_messages', 'checkins', 'doses', 'episodes', 'habit_days', 'medications', 'outbox']);
});

test('every mirror table has user_id and a 0/1 dirty flag', () => {
  for (const table of ['episodes', 'medications', 'doses', 'checkins', 'habit_days', 'carer_checks']) {
    // `table` comes from the fixed list above.
    const columns = localDb().getAllSync<{ name: string }>(`PRAGMA table_info(${table});`).map((column) => column.name);
    expect(columns).toEqual(expect.arrayContaining(['user_id', 'dirty']));
  }
  expect(() => localDb().runSync("INSERT INTO episodes (id, user_id, started_at, dirty) VALUES ('e', 'u', 't', 2);")).toThrow();
});

test('a change notifies only the listeners of that table', () => {
  const onEpisodes = jest.fn();
  const onDoses = jest.fn();
  const stopEpisodes = subscribeTables(['episodes'], onEpisodes);
  const stopDoses = subscribeTables(['doses', 'outbox'], onDoses);

  notifyChanged(['episodes']);
  expect(onEpisodes).toHaveBeenCalledTimes(1);
  expect(onDoses).not.toHaveBeenCalled();

  notifyChanged(['doses', 'outbox']);
  expect(onDoses).toHaveBeenCalledTimes(1);

  stopEpisodes();
  stopDoses();
  notifyChanged(['episodes', 'doses']);
  expect(onEpisodes).toHaveBeenCalledTimes(1);
  expect(onDoses).toHaveBeenCalledTimes(1);
});

describe('purging a user', () => {
  beforeEach(clearLocalDb);

  function rowsOf(userId: string): number {
    const tables = ['episodes', 'medications', 'doses', 'checkins'];
    // Each name comes from the fixed list above.
    return tables.reduce(
      (sum, table) =>
        sum + (localDb().getFirstSync<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?;`, [userId])?.n ?? 0),
      0,
    );
  }

  function seed(userId: string): void {
    insertEpisode(userId, `${userId}-episode`);
    localDb().runSync(
      "INSERT INTO medications (id, user_id, name, kind, class) VALUES (?, ?, 'Ibuprofen', 'acute', 'simple_analgesic');",
      [`${userId}-medication`, userId],
    );
    localDb().runSync("INSERT INTO doses (id, user_id, medication_id, taken_at) VALUES (?, ?, ?, '2026-11-27T10:00:00Z');", [
      `${userId}-dose`,
      userId,
      `${userId}-medication`,
    ]);
    localDb().runSync("INSERT INTO checkins (user_id, local_date) VALUES (?, '2026-11-27');", [userId]);
  }

  test('removes every mirror row of a user with an empty outbox, and only theirs', () => {
    seed('user-a');
    seed('user-b');
    const listener = jest.fn();
    const stop = subscribeTables(['episodes'], listener);

    expect(purgeUser('user-a')).toBe(true);

    expect(rowsOf('user-a')).toBe(0);
    expect(rowsOf('user-b')).toBe(4);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  test('with operations still queued, keeps only the rows they write and deletes the clean ones', () => {
    seed('user-a');
    insertEpisode('user-a', 'pending-episode');
    localDb().runSync("INSERT INTO checkins (user_id, local_date) VALUES ('user-a', '2026-11-26');");
    localDb().withTransactionSync(() => {
      enqueue('user-a', 'update_episode', { p_id: 'pending-episode', p_fields: { intensity: 5 } });
      enqueue('user-a', 'save_checkin', { p_local_date: '2026-11-26', p_fields: { alcohol: true } });
      enqueue('user-a', 'complete_onboarding', {});
    });
    // A failed operation still waits for this user: its row stays too.
    localDb().runSync("UPDATE outbox SET failed = 1 WHERE kind = 'save_checkin';");

    expect(purgeUser('user-a')).toBe(false);

    const left = (table: string): string[] =>
      // `table` is one of the literals below.
      localDb()
        .getAllSync<{ key: string }>(`SELECT ${table === 'checkins' ? 'local_date' : 'id'} AS key FROM ${table} WHERE user_id = 'user-a';`)
        .map((row) => row.key);
    expect(left('episodes')).toEqual(['pending-episode']);
    expect(left('checkins')).toEqual(['2026-11-26']);
    expect(left('medications')).toEqual([]);
    expect(left('doses')).toEqual([]);
    expect(localDb().getFirstSync<{ n: number }>("SELECT COUNT(*) AS n FROM outbox WHERE user_id = 'user-a';")?.n).toBe(3);
  });

  test('a row still marked dirty stays even without its operation', () => {
    seed('user-a');
    localDb().runSync("UPDATE episodes SET dirty = 1 WHERE id = 'user-a-episode';");
    expect(purgeUser('user-a')).toBe(true);
    expect(rowsOf('user-a')).toBe(1);
  });

  test('purgeOtherUsers keeps the signed-in user and anyone with queued operations', () => {
    seed('signed-in');
    seed('clean');
    seed('queued');
    localDb().withTransactionSync(() => {
      enqueue('queued', 'delete_episode', { p_id: 'queued-episode' });
    });

    purgeOtherUsers('signed-in');

    expect(rowsOf('signed-in')).toBe(4);
    expect(rowsOf('clean')).toBe(0);
    // Only the episode the queued delete is about is left until that user is back.
    expect(rowsOf('queued')).toBe(1);
  });

  test('signed out, every clean user is purged', () => {
    seed('clean');
    purgeOtherUsers(null);
    expect(rowsOf('clean')).toBe(0);
  });
});

test("forgetUserRows deletes every mirror, chat and outbox row of that user, dirty or queued, and notifies every table", () => {
  clearLocalDb();
  insertEpisode('gone', 'clean');
  insertEpisode('gone', 'queued');
  insertEpisode('kept', 'theirs');
  localDb().withTransactionSync(() => {
    enqueue('gone', 'delete_episode', { p_id: 'queued' });
  });
  localDb().runSync("INSERT INTO checkins (user_id, local_date, dirty) VALUES ('gone', '2026-11-27', 1);");
  localDb().runSync(
    "INSERT INTO chat_messages (user_id, role, text, created_at, status, mode) VALUES ('gone', 'user', 'hi', 1, 'sent', 'chat');",
  );
  const listener = jest.fn();
  const stop = subscribeTables(['episodes', 'medications', 'doses', 'checkins', 'chat_messages', 'outbox'], listener);

  forgetUserRows('gone');

  const count = (sql: string): number => localDb().getFirstSync<{ n: number }>(sql)?.n ?? -1;
  for (const table of ['episodes', 'medications', 'doses', 'checkins', 'chat_messages', 'outbox']) {
    // `table` comes from the fixed list above.
    expect(count(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = 'gone';`)).toBe(0);
  }
  expect(count("SELECT COUNT(*) AS n FROM episodes WHERE user_id = 'kept';")).toBe(1);
  expect(listener).toHaveBeenCalled();
  stop();
});
