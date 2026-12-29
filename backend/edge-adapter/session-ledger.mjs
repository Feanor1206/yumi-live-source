/** Use hashed keys. Keep account IDs, nonces, tokens and lesson data out of SQLite. */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';

export const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const NONCE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const HEX = /^[a-f0-9]{64}$/;
const APP_ID = 0x59554d49,
  VERSION = 1;
export const LIMITS = Object.freeze({
  maxRows: 250000,
  perUserHour: 30,
  retentionMs: 30 * 86400000,
  replayMs: 86400000,
  unresolvedFenceMs: 30 * 86400000,
  attemptDeadlineMs: 12000,
  maxPages: 32768,
});
const ENV = { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', LANG: 'C', LC_ALL: 'C', TZ: 'UTC' };
const fail = (reason) => {
  throw Error(reason);
};
const digest = (domain, value) =>
  createHash('sha256')
    .update('yumi.session-start.v1\0' + domain + '\0' + value)
    .digest('hex');
export const userScope = (id) => {
  if (typeof id !== 'string' || !ID.test(id)) fail('IDENTITY');
  return digest('user', id);
};
const nonceScope = (nonce) => {
  if (typeof nonce !== 'string' || !NONCE.test(nonce)) fail('NONCE');
  return digest('nonce', nonce);
};
export const requestFingerprint = (canonical) => digest('request', canonical);
function privateDir(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.normalize(file) !== file)
    fail('LEDGER_PATH');
  const dir = path.dirname(file),
    s = fs.lstatSync(dir);
  if (
    fs.realpathSync(dir) !== dir ||
    !s.isDirectory() ||
    s.isSymbolicLink() ||
    s.uid !== process.geteuid() ||
    (s.mode & 0o777) !== 0o700
  )
    fail('LEDGER_DIRECTORY');
  return dir;
}
function fileStat(file) {
  const stat = fs.lstatSync(file);
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    stat.nlink !== 1 ||
    stat.uid !== process.geteuid() ||
    (stat.mode & 0o777) !== 0o600 ||
    fs.realpathSync(file) !== file
  )
    fail('LEDGER_FILE');
  return stat;
}
function sidecars(file) {
  for (const suffix of ['-wal', '-shm', '-journal']) {
    try {
      fileStat(file + suffix);
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
}
function withPrivateUmask(fn) {
  const prior = process.umask(0o077);
  try {
    return fn();
  } finally {
    process.umask(prior);
  }
}
function openDb(file) {
  privateDir(file);
  fileStat(file);
  sidecars(file);
  return withPrivateUmask(() => new DatabaseSync(file, { allowExtension: false }));
}
function durability(db) {
  db.exec(
    'PRAGMA trusted_schema=OFF; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=500; PRAGMA temp_store=MEMORY',
  );
  const journalMode = db.prepare('PRAGMA journal_mode=WAL').get();
  if (journalMode.journal_mode !== 'wal') fail('LEDGER_WAL');
  db.exec(
    'PRAGMA synchronous=FULL; PRAGMA fullfsync=ON; PRAGMA checkpoint_fullfsync=ON; PRAGMA wal_autocheckpoint=128; PRAGMA journal_size_limit=4194304; PRAGMA max_page_count=32768',
  );
  if (
    db.prepare('PRAGMA synchronous').get().synchronous !== 2 ||
    db.prepare('PRAGMA fullfsync').get().fullfsync !== 1 ||
    db.prepare('PRAGMA checkpoint_fullfsync').get().checkpoint_fullfsync !== 1 ||
    db.prepare('PRAGMA page_size').get().page_size !== 4096 ||
    db.prepare('PRAGMA max_page_count').get().max_page_count > LIMITS.maxPages
  )
    fail('LEDGER_DURABILITY');
}
const SCHEMA = String.raw`
CREATE TABLE owner (
 id INTEGER PRIMARY KEY CHECK(id=1), generation TEXT NOT NULL CHECK(length(generation)=36),
 pid INTEGER NOT NULL CHECK(pid>1), boot TEXT NOT NULL, started TEXT NOT NULL
) STRICT;
CREATE TABLE starts (
 user_scope TEXT NOT NULL CHECK(length(user_scope)=64),
 nonce_scope TEXT NOT NULL CHECK(length(nonce_scope)=64),
 fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
 recovery_id TEXT NOT NULL UNIQUE CHECK(length(recovery_id)=36),
 state TEXT NOT NULL CHECK(state IN ('pending','uncertain','ready','rejected','expired','abandoned')),
 owner_generation TEXT NOT NULL CHECK(length(owner_generation)=36),
 created_ms INTEGER NOT NULL, deadline_ms INTEGER NOT NULL, updated_ms INTEGER NOT NULL,
 session_id TEXT CHECK(session_id IS NULL OR length(session_id)=36),
 http_status INTEGER CHECK(http_status IS NULL OR (http_status>=400 AND http_status<500)),
 reason_code TEXT CHECK(reason_code IS NULL OR length(reason_code)<=64),
 PRIMARY KEY(user_scope,nonce_scope),
 CHECK(state!='ready' OR session_id IS NOT NULL),
 CHECK(state!='rejected' OR http_status IS NOT NULL),
 CHECK(state!='pending' OR (session_id IS NULL AND http_status IS NULL))
) STRICT, WITHOUT ROWID;
CREATE UNIQUE INDEX one_unresolved_learner ON starts(user_scope) WHERE state IN ('pending','uncertain');
CREATE INDEX start_rate ON starts(user_scope,created_ms);
CREATE INDEX terminal_age ON starts(state,created_ms);
`;
/** Run once during setup. A missing ledger at startup should stop the adapter. */
export function initializeLedger(file, { fixtureOnly = false, approvedInitialize = false } = {}) {
  if (!fixtureOnly && !approvedInitialize) fail('LEDGER_INIT_REVIEW');
  privateDir(file);
  for (const suffix of ['-wal', '-shm', '-journal']) {
    try {
      fs.lstatSync(file + suffix);
      fail('LEDGER_INIT_EXISTING_STATE');
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
    }
  }
  const fd = fs.openSync(
    file,
    fs.constants.O_RDONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW,
    0o600,
  );
  fs.closeSync(fd);
  const db = openDb(file);
  try {
    db.exec('PRAGMA page_size=4096');
    durability(db);
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(SCHEMA);
      db.exec('PRAGMA application_id=' + APP_ID + '; PRAGMA user_version=' + VERSION);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
  fileStat(file);
  sidecars(file);
}
function processStamp(pid) {
  try {
    return execFileSync('/bin/ps', ['-p', String(pid), '-o', 'lstart='], {
      env: ENV,
      timeout: 3000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}
function actualOwner() {
  if (process.platform !== 'darwin' || typeof process.geteuid !== 'function' || process.geteuid() === 0)
    fail('LEDGER_PLATFORM');
  const boot = execFileSync('/usr/sbin/sysctl', ['-n', 'kern.boottime'], {
    env: ENV,
    timeout: 3000,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).match(/\bsec = (\d+)/)?.[1];
  const started = processStamp(process.pid);
  if (!boot || !started) fail('LEDGER_OWNER');
  return { generation: randomUUID(), pid: process.pid, boot, started };
}
function ownerStillAlive(old, current) {
  if (old.boot !== current.boot) return false;
  try {
    process.kill(old.pid, 0);
  } catch (e) {
    if (e.code === 'ESRCH') return false;
    return true;
  }
  // The OS can reuse a PID. Compare start times to tell the processes apart.
  const stamp = processStamp(old.pid);
  return stamp === null || stamp === old.started;
}
function validateOwner(owner) {
  if (
    !owner ||
    !NONCE.test(owner.generation || '') ||
    !Number.isSafeInteger(owner.pid) ||
    owner.pid <= 1 ||
    typeof owner.boot !== 'string' ||
    !owner.boot ||
    typeof owner.started !== 'string' ||
    !owner.started
  )
    fail('LEDGER_OWNER');
}
export function openLedger(
  file,
  { fixtureOnly = false, clock = Date.now, fixtureOwner, fixtureIsAlive } = {},
) {
  if ((fixtureOwner || fixtureIsAlive || clock !== Date.now) && !fixtureOnly)
    fail('LEDGER_FIXTURE_ONLY');
  const db = openDb(file);
  let closed = false;
  const owner = fixtureOwner || actualOwner();
  validateOwner(owner);
  const alive = fixtureIsAlive || ownerStillAlive;
  const now = () => {
    const n = clock();
    if (!Number.isSafeInteger(n) || n < 0) fail('CLOCK');
    return n;
  };
  let lastSweep = 0;
  const active = new Set();
  const query = (sql, ...params) => db.prepare(sql).get(...params);
  const exec = (sql, ...params) => db.prepare(sql).run(...params);
  function transaction(fn, requireOwner = true) {
    if (closed) fail('LEDGER_CLOSED');
    db.exec('BEGIN IMMEDIATE');
    try {
      if (requireOwner) {
        const o = query('SELECT * FROM owner WHERE id=1');
        if (
          !o ||
          o.generation !== owner.generation ||
          o.pid !== owner.pid ||
          o.boot !== owner.boot ||
          o.started !== owner.started
        )
          fail('LEDGER_OWNER_LOST');
      }
      const res = fn();
      db.exec('COMMIT');
      return res;
    } catch (e) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw e;
    }
  }
  try {
    // Check the database identity before changing its settings.
    if (
      db.prepare('PRAGMA application_id').get().application_id !== APP_ID ||
      db.prepare('PRAGMA user_version').get().user_version !== VERSION
    )
      fail('LEDGER_SCHEMA');
    durability(db);
    sidecars(file);
    if (typeof db.enableDefensive === 'function') db.enableDefensive(true);
    transaction(() => {
      const old = query('SELECT * FROM owner WHERE id=1');
      if (old) {
        validateOwner(old);
        if (alive(old, owner)) fail('LEDGER_ALREADY_OWNED');
      }
      exec(
        'INSERT INTO owner(id,generation,pid,boot,started) VALUES(1,?,?,?,?) ON CONFLICT(id) DO UPDATE SET generation=excluded.generation,pid=excluded.pid,boot=excluded.boot,started=excluded.started',
        owner.generation,
        owner.pid,
        owner.boot,
        owner.started,
      );
    }, false);
  } catch (e) {
    db.close();
    throw e;
  }
  function normalizeUser(user, nowMs) {
    const rows = db
      .prepare("SELECT * FROM starts WHERE user_scope=? AND state IN ('pending','uncertain')")
      .all(user);
    for (const r of rows) {
      // The previous adapter may have exited while the service was still handling its request.
      // Wait for that deadline before changing the attempt’s state.
      if (
        r.state === 'pending' &&
        r.deadline_ms <= nowMs &&
        (r.owner_generation !== owner.generation || !active.has(r.recovery_id))
      ) {
        exec(
          "UPDATE starts SET state='uncertain',updated_ms=? WHERE user_scope=? AND nonce_scope=? AND state='pending'",
          nowMs,
          user,
          r.nonce_scope,
        );
        r.state = 'uncertain';
      }
      if (r.state === 'uncertain' && r.created_ms + LIMITS.unresolvedFenceMs <= nowMs)
        exec(
          "UPDATE starts SET state='expired',updated_ms=? WHERE user_scope=? AND nonce_scope=? AND state='uncertain'",
          nowMs,
          user,
          r.nonce_scope,
        );
    }
  }
  function sweep(nowMs, force = false) {
    if (!force && nowMs - lastSweep < 60000) return;
    // Clean up old attempts in batches. Replaying one could start a second session.
    exec(
      "UPDATE starts SET state='uncertain',updated_ms=? WHERE (user_scope,nonce_scope) IN (SELECT user_scope,nonce_scope FROM starts WHERE state='pending' AND owner_generation<>? AND deadline_ms<=? LIMIT 256)",
      nowMs,
      owner.generation,
      nowMs,
    );
    exec(
      "UPDATE starts SET state='expired',updated_ms=? WHERE (user_scope,nonce_scope) IN (SELECT user_scope,nonce_scope FROM starts WHERE state='uncertain' AND created_ms<=? LIMIT 256)",
      nowMs,
      nowMs - LIMITS.unresolvedFenceMs,
    );
    exec(
      "DELETE FROM starts WHERE (user_scope,nonce_scope) IN (SELECT user_scope,nonce_scope FROM starts WHERE state IN ('ready','rejected','expired','abandoned') AND created_ms<=? LIMIT 256)",
      nowMs - LIMITS.retentionMs,
    );
    lastSweep = nowMs;
  }
  function decisionFor(row, nowMs) {
    if (row.state === 'ready') {
      if (nowMs - row.created_ms >= LIMITS.replayMs) {
        exec(
          "UPDATE starts SET state='expired',updated_ms=? WHERE user_scope=? AND nonce_scope=? AND state='ready'",
          nowMs,
          row.user_scope,
          row.nonce_scope,
        );
        return { kind: 'expired' };
      }
      return {
        kind: 'ready',
        sessionId: row.session_id,
        scope: row.user_scope,
        nonceScope: row.nonce_scope,
      };
    }
    if (row.state === 'pending') return { kind: 'pending' };
    if (row.state === 'uncertain') return { kind: 'uncertain', recoveryId: row.recovery_id };
    if (row.state === 'rejected')
      return { kind: 'rejected', status: row.http_status, reasonCode: row.reason_code };
    return { kind: 'expired' };
  }
  function reserve({
    userId,
    nonce,
    fingerprint,
    abandonId = null,
    confirmAbandon = false,
    canStart = true,
    legacyBusy = false,
  }) {
    const userKey = userScope(userId),
      nonceKey = nonceScope(nonce);
    if (
      !HEX.test(fingerprint || '') ||
      (abandonId !== null && !NONCE.test(abandonId)) ||
      (abandonId !== null) !== confirmAbandon
    )
      fail('RESERVATION_INPUT');
    const decision = transaction(() => {
      const nowMs = now();
      normalizeUser(userKey, nowMs);
      // Check expired attempts before cleanup so a retry cannot reuse the same nonce.
      const existing = query(
        'SELECT * FROM starts WHERE user_scope=? AND nonce_scope=?',
        userKey,
        nonceKey,
      );
      if (existing) {
        if (existing.fingerprint !== fingerprint) return { kind: 'conflict' };
        return decisionFor(existing, nowMs);
      }
      sweep(nowMs);
      const block = query(
        "SELECT * FROM starts WHERE user_scope=? AND state IN ('pending','uncertain')",
        userKey,
      );
      if (block) {
        if (block.state === 'pending') return { kind: 'busy' };
        if (!confirmAbandon) return { kind: 'uncertain', recoveryId: block.recovery_id };
        if (abandonId !== block.recovery_id) return { kind: 'abandon_denied' };
      } else if (confirmAbandon) return { kind: 'abandon_denied' };
      if (legacyBusy) return { kind: 'busy' };
      if (!canStart) return { kind: 'capacity' };
      if (
        query(
          'SELECT count(*) AS n FROM starts WHERE user_scope=? AND created_ms>=?',
          userKey,
          nowMs - 3600000,
        ).n >= LIMITS.perUserHour
      )
        return { kind: 'rate' };
      if (query('SELECT count(*) AS n FROM starts').n >= LIMITS.maxRows) {
        sweep(nowMs, true);
        if (query('SELECT count(*) AS n FROM starts').n >= LIMITS.maxRows) return { kind: 'capacity' };
      }
      if (block) {
        const changed = exec(
          "UPDATE starts SET state='abandoned',updated_ms=? WHERE user_scope=? AND recovery_id=? AND state='uncertain'",
          nowMs,
          userKey,
          abandonId,
        );
        if (Number(changed.changes) !== 1) fail('ABANDON_RACE');
      }
      const attempt = randomUUID();
      exec(
        "INSERT INTO starts(user_scope,nonce_scope,fingerprint,recovery_id,state,owner_generation,created_ms,deadline_ms,updated_ms) VALUES(?,?,?,?,'pending',?,?,?,?)",
        userKey,
        nonceKey,
        fingerprint,
        attempt,
        owner.generation,
        nowMs,
        nowMs + LIMITS.attemptDeadlineMs,
        nowMs,
      );
      return { kind: 'new', scope: userKey, nonceScope: nonceKey, attempt };
    });
    if (decision.kind === 'new') active.add(decision.attempt);
    return decision;
  }
  function finish(reservation, state, sessionId = null, status = null, reasonCode = null) {
    if (
      !reservation ||
      reservation.kind !== 'new' ||
      !HEX.test(reservation.scope) ||
      !HEX.test(reservation.nonceScope) ||
      !NONCE.test(reservation.attempt)
    )
      fail('RESERVATION_INVALID');
    if (state === 'ready' && !ID.test(sessionId || '')) fail('SESSION_ID');
    if (state === 'rejected' && (!Number.isInteger(status) || status < 400 || status >= 500))
      fail('REJECTED_STATUS');
    if (reasonCode !== null && !/^[A-Z][A-Z0-9_]{0,63}$/.test(reasonCode)) fail('REASON_CODE');
    try {
      return transaction(() => {
        const result = exec(
          "UPDATE starts SET state=?,session_id=?,http_status=?,reason_code=?,updated_ms=? WHERE user_scope=? AND nonce_scope=? AND recovery_id=? AND owner_generation=? AND state='pending'",
          state,
          sessionId,
          status,
          reasonCode,
          now(),
          reservation.scope,
          reservation.nonceScope,
          reservation.attempt,
          owner.generation,
        );
        if (Number(result.changes) !== 1) fail('RESERVATION_STATE');
        return state === 'uncertain'
          ? { kind: 'uncertain', recoveryId: reservation.attempt }
          : { kind: state };
      });
    } finally {
      active.delete(reservation.attempt);
    }
  }
  function expire(reservation) {
    return transaction(() => {
      exec(
        "UPDATE starts SET state='expired',updated_ms=? WHERE user_scope=? AND nonce_scope=? AND session_id=? AND state='ready'",
        now(),
        reservation.scope,
        reservation.nonceScope,
        reservation.sessionId,
      );
    });
  }
  function legacyFence(userId) {
    const userKey = userScope(userId);
    return transaction(() => {
      const nowMs = now();
      normalizeUser(userKey, nowMs);
      const row = query(
        "SELECT * FROM starts WHERE user_scope=? AND state IN ('pending','uncertain')",
        userKey,
      );
      return row
        ? row.state === 'pending'
          ? { kind: 'busy' }
          : { kind: 'uncertain', recoveryId: row.recovery_id }
        : { kind: 'legacy_allowed' };
    });
  }
  function stats() {
    return transaction(() =>
      Object.fromEntries(
        db
          .prepare('SELECT state,count(*) AS n FROM starts GROUP BY state')
          .all()
          .map((r) => [r.state, r.n]),
      ),
    );
  }
  function close() {
    if (closed) return;
    if (active.size) fail('LEDGER_ATTEMPT_ACTIVE');
    transaction(() => {
      exec('DELETE FROM owner WHERE id=1 AND generation=?', owner.generation);
    });
    closed = true;
    db.close();
  }
  return Object.freeze({ reserve, finish, expire, legacyFence, stats, close });
}
