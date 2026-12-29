/** Allow one start per learner and nonce. Request and response bodies stay in memory. */
import { ID, NONCE, requestFingerprint, userScope, openLedger } from './session-ledger.mjs';

const UUID = /^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$/;
const START_FIELDS = new Set([
  'course_id',
  'kind',
  'lesson_id',
  'client_tz',
  'allow_listen',
  'allow_speak',
  'client_nonce',
  'abandon_attempt_id',
  'confirm_abandon',
]);
const REJECTION_CODES = Object.freeze({
  404: 'NOT_FOUND',
  409: 'NOTHING_TO_REVIEW',
  422: 'VALIDATION_FAILED',
});
const SESSION_FIELDS = new Set([
  'session_id',
  'kind',
  'course_id',
  'lesson_id',
  'status',
  'created_at',
  'expires_at',
  'exercises',
  'results',
]);
const decoder = new TextDecoder('utf-8', { fatal: true });
const reject = () => {
  throw Error('START_BAD_DTO');
};
/** Read one field at a time because JSON.parse silently accepts duplicate keys. */
function parseStartFields(buffer) {
  let text;
  try {
    text = decoder.decode(buffer);
  } catch {
    reject();
  }
  let offset = 0;
  const skipWhitespace = () => {
    while (offset < text.length && /[ \t\r\n]/.test(text[offset])) offset++;
  };
  const readString = () => {
    skipWhitespace();
    if (text[offset] !== '"') reject();
    const start = offset++;
    while (offset < text.length) {
      const char = text[offset++];
      if (char === '"') {
        try {
          return JSON.parse(text.slice(start, offset));
        } catch {
          reject();
        }
      }
      if (char === '\\') {
        if (offset >= text.length) reject();
        offset++;
      } else if (char.charCodeAt(0) < 32) reject();
    }
    reject();
  };
  const readValue = () => {
    skipWhitespace();
    if (text[offset] === '"') return readString();
    for (const [word, value] of [
      ['true', true],
      ['false', false],
      ['null', null],
    ])
      if (text.startsWith(word, offset)) {
        offset += word.length;
        return value;
      }
    reject();
  };
  skipWhitespace();
  if (text[offset++] !== '{') reject();
  skipWhitespace();
  const fields = Object.create(null);
  if (text[offset] !== '}')
    while (true) {
      const key = readString();
      if (!START_FIELDS.has(key) || Object.hasOwn(fields, key)) reject();
      skipWhitespace();
      if (text[offset++] !== ':') reject();
      fields[key] = readValue();
      skipWhitespace();
      if (text[offset] === '}') break;
      if (text[offset++] !== ',') reject();
    }
  if (text[offset++] !== '}') reject();
  skipWhitespace();
  if (offset !== text.length) reject();
  return fields;
}
const parseUuid = (v) => (typeof v === 'string' && UUID.test(v) ? v.toLowerCase() : null);
export function normalizedStart(buffer) {
  const fields = parseStartFields(buffer);
  const course = parseUuid(fields.course_id),
    kind = fields.kind,
    lesson = fields.lesson_id == null ? null : parseUuid(fields.lesson_id);
  if (
    !course ||
    !['lesson', 'review', 'practice'].includes(kind) ||
    !NONCE.test(fields.client_nonce || '')
  )
    reject();
  if (fields.lesson_id != null && !lesson) reject();
  if (kind === 'lesson' ? !lesson : lesson !== null) reject();
  const timeZone = fields.client_tz;
  if (typeof timeZone !== 'string' || timeZone.length > 100 || !/^[A-Za-z0-9_+/-]+$/.test(timeZone))
    reject();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timeZone });
  } catch {
    reject();
  }
  for (const field of ['allow_listen', 'allow_speak'])
    if (fields[field] != null && typeof fields[field] !== 'boolean') reject();
  const controlsPresent =
    Object.hasOwn(fields, 'abandon_attempt_id') || Object.hasOwn(fields, 'confirm_abandon');
  if (
    controlsPresent &&
    (!NONCE.test(fields.abandon_attempt_id || '') || fields.confirm_abandon !== true)
  )
    reject();
  const payload = {
    course_id: course,
    kind,
    lesson_id: lesson,
    client_tz: timeZone,
    allow_listen: fields.allow_listen ?? true,
    allow_speak: fields.allow_speak ?? true,
  };
  const abandonment = controlsPresent
    ? { abandon_attempt_id: fields.abandon_attempt_id, confirm_abandon: true }
    : null;
  const fingerprint = requestFingerprint(JSON.stringify({ payload, abandonment }));
  return {
    payload,
    body: Buffer.from(JSON.stringify(payload)),
    nonce: fields.client_nonce,
    fingerprint,
    abandonId: abandonment?.abandon_attempt_id ?? null,
    confirmAbandon: controlsPresent,
  };
}
function jsonBody(result) {
  try {
    return JSON.parse(decoder.decode(result.data));
  } catch {
    return null;
  }
}
function readSession(result, payload, expected = null) {
  const body = jsonBody(result);
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).some((field) => !SESSION_FIELDS.has(field)) ||
    [...SESSION_FIELDS]
      .filter((field) => field !== 'lesson_id')
      .some((field) => !Object.hasOwn(body, field))
  )
    return null;
  const id = parseUuid(body.session_id),
    course = parseUuid(body.course_id),
    lesson = body.lesson_id == null ? null : parseUuid(body.lesson_id);
  const start = Date.parse(body.created_at),
    end = Date.parse(body.expires_at);
  if (
    !id ||
    (expected && id !== expected) ||
    course !== payload.course_id ||
    body.kind !== payload.kind ||
    lesson !== payload.lesson_id ||
    (body.lesson_id != null && !lesson) ||
    typeof body.created_at !== 'string' ||
    typeof body.expires_at !== 'string' ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    end <= start ||
    !['active', 'completed'].includes(body.status) ||
    (!expected && body.status !== 'active') ||
    !Array.isArray(body.exercises) ||
    !Array.isArray(body.results)
  )
    return null;
  // The session service owns the full response. We only need its ID and expiry.
  return { id, expiry: end };
}
function rejectionCode(result) {
  const body = jsonBody(result),
    expectedCode = REJECTION_CODES[result.status];
  return expectedCode && body && body.status === result.status && body.code === expectedCode
    ? expectedCode
    : null;
}
function problem(send, res, status, code, state, message, extra = {}, retry = null) {
  const body = Buffer.from(JSON.stringify({ state, code, message, ...extra }));
  return send(res, status, body, {
    'content-type': 'application/json',
    'content-length': body.length,
    ...(retry ? { 'retry-after': String(retry) } : {}),
  });
}
const PENDING =
  'Phiên học đang được xác nhận. Hãy kiểm tra lại cùng yêu cầu; đừng tạo phiên mới tự động.';
const UNCERTAIN =
  'Chưa xác nhận được phiên cũ; phiên đó có thể đã được tạo. Chỉ bắt đầu phiên mới nếu bạn xác nhận.';
const UNAVAILABLE = 'Tạm thời không xác nhận được phiên học. Kiểm tra lại cùng yêu cầu sau.';
function respondDecision(decision, send, res) {
  switch (decision.kind) {
    case 'pending':
      return problem(send, res, 202, 'SESSION_START_PENDING', 'pending', PENDING, {}, 2);
    case 'uncertain':
      return problem(send, res, 409, 'SESSION_START_UNCERTAIN', 'uncertain', UNCERTAIN, {
        recovery_id: decision.recoveryId,
      });
    case 'busy':
      return problem(send, res, 409, 'SESSION_START_ALREADY_PENDING', 'pending', PENDING, {}, 2);
    case 'conflict':
      return problem(
        send,
        res,
        409,
        'SESSION_START_KEY_CONFLICT',
        'conflict',
        'Yêu cầu này không khớp phiên học đã ghi nhận.',
      );
    case 'abandon_denied':
      return problem(
        send,
        res,
        409,
        'SESSION_START_ABANDON_NOT_ALLOWED',
        'conflict',
        'Chưa thể bỏ yêu cầu phiên cũ. Vui lòng kiểm tra lại.',
      );
    case 'expired':
      return problem(
        send,
        res,
        410,
        'SESSION_START_EXPIRED',
        'expired',
        'Yêu cầu phiên học cũ đã hết hạn. Bạn có thể chủ động bắt đầu phiên mới.',
      );
    case 'rate':
      return problem(
        send,
        res,
        429,
        'SESSION_START_RATE_LIMIT',
        'rejected',
        'Bạn đã bắt đầu nhiều phiên học. Thử lại sau.',
        {},
        60,
      );
    case 'capacity':
      return problem(send, res, 503, 'SESSION_START_CAPACITY', 'unavailable', UNAVAILABLE, {}, 2);
    case 'rejected':
      return problem(
        send,
        res,
        decision.status,
        'SESSION_START_REJECTED',
        'rejected',
        'Không thể bắt đầu phiên học theo yêu cầu này.',
        decision.reasonCode ? { reason_code: decision.reasonCode } : {},
      );
    default:
      throw Error('START_DECISION');
  }
}
function route(service, target) {
  return { service, route: '/api/' + service + target, requestTarget: target, access: 'bearer' };
}
function headersForGet(headers) {
  const copy = { ...headers };
  delete copy['content-type'];
  return copy;
}
export function createSessionStartGate({
  ledgerPath,
  fixtureOnly = false,
  clock = Date.now,
  fixtureOwner,
  fixtureIsAlive,
  attemptTimeoutMs = 10000,
  maxDetached = 4,
} = {}) {
  if (
    (clock !== Date.now ||
      fixtureOwner ||
      fixtureIsAlive ||
      attemptTimeoutMs !== 10000 ||
      maxDetached !== 4) &&
    !fixtureOnly
  )
    throw Error('START_FIXTURE_ONLY');
  const ledger = openLedger(ledgerPath, { fixtureOnly, clock, fixtureOwner, fixtureIsAlive });
  const legacy = new Map(),
    ipActive = new Map();
  let active = 0,
    legacyTotal = 0,
    closing = false,
    closed = false;
  const ipBusy = (ip) => (ipActive.get(ip) || 0) >= 12;
  const addIp = (ip) => ipActive.set(ip, (ipActive.get(ip) || 0) + 1);
  const dropIp = (ip) => {
    const n = (ipActive.get(ip) || 1) - 1;
    if (n <= 0) ipActive.delete(ip);
    else ipActive.set(ip, n);
  };
  const decLegacy = (u) => {
    const n = (legacy.get(u) || 1) - 1;
    if (n <= 0) legacy.delete(u);
    else legacy.set(u, n);
  };
  function closeWhenIdle() {
    if (closing && !closed && active === 0 && legacy.size === 0) {
      ledger.close();
      closed = true;
    }
  }
  async function authenticate(relay, headers, signal) {
    // Identity checks the signature, expiry, issuer and account status.
    // Use its account ID for the ledger. Discard the token and profile after this request.
    const response = await relay(
      { method: 'GET' },
      route('identity', '/v1/me'),
      headersForGet(headers),
      Buffer.alloc(0),
      signal,
    );
    if (response.status === 401 || response.status === 403) return { denied: response.status };
    if (response.status !== 200) return { denied: 503 };
    const profile = jsonBody(response),
      id = parseUuid(profile?.id);
    if (
      !id ||
      !Array.isArray(profile?.roles) ||
      !profile.roles.includes('learner') ||
      profile.roles.some((role) => typeof role !== 'string')
    )
      return { denied: 403 };
    return { id };
  }
  async function keyed({ req, res, headers, body, signal, relay, send, ip }) {
    let startRequest;
    try {
      startRequest = normalizedStart(body);
    } catch {
      return problem(
        send,
        res,
        400,
        'SESSION_START_INVALID',
        'rejected',
        'Thông tin tạo phiên học hoặc mã yêu cầu không hợp lệ.',
      );
    }
    let auth;
    try {
      auth = await authenticate(relay, headers, signal);
    } catch {
      return problem(
        send,
        res,
        503,
        'SESSION_START_IDENTITY_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
        {},
        2,
      );
    }
    if (signal.aborted || res.destroyed) return;
    if (auth.denied)
      return problem(
        send,
        res,
        auth.denied,
        'SESSION_START_IDENTITY_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
      );
    let reservation;
    try {
      reservation = ledger.reserve({
        userId: auth.id,
        nonce: startRequest.nonce,
        fingerprint: startRequest.fingerprint,
        abandonId: startRequest.abandonId,
        confirmAbandon: startRequest.confirmAbandon,
        canStart: !closing && active < maxDetached && active + legacyTotal < 32 && !ipBusy(ip),
        legacyBusy: (legacy.get(userScope(auth.id)) || 0) > 0,
      });
    } catch {
      return problem(
        send,
        res,
        503,
        'SESSION_START_LEDGER_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
        {},
        2,
      );
    }
    if (reservation.kind === 'ready') {
      try {
        const existing = await relay(
          { method: 'GET' },
          route('session', '/v1/sessions/' + reservation.sessionId),
          headersForGet(headers),
          Buffer.alloc(0),
          signal,
        );
        if (existing.status === 404 || existing.status === 410) {
          ledger.expire(reservation);
          return respondDecision({ kind: 'expired' }, send, res);
        }
        if (existing.status === 401 || existing.status === 403)
          return problem(
            send,
            res,
            existing.status,
            'SESSION_START_REPLAY_DENIED',
            'unavailable',
            UNAVAILABLE,
          );
        if (existing.status !== 200 || !readSession(existing, startRequest.payload, reservation.sessionId))
          return problem(
            send,
            res,
            503,
            'SESSION_START_REPLAY_UNAVAILABLE',
            'unavailable',
            UNAVAILABLE,
            {},
            2,
          );
        const parsed = readSession(existing, startRequest.payload, reservation.sessionId);
        if (parsed.expiry <= clock()) {
          ledger.expire(reservation);
          return respondDecision({ kind: 'expired' }, send, res);
        }
        return send(res, 200, existing.data, existing.headersOut);
      } catch {
        return problem(
          send,
          res,
          503,
          'SESSION_START_REPLAY_UNAVAILABLE',
          'unavailable',
          UNAVAILABLE,
          {},
          2,
        );
      }
    }
    if (reservation.kind !== 'new') return respondDecision(reservation, send, res);
    // Commit the reservation before sending the POST.
    // The service may have created a session when the browser disconnects. Use our own timeout.
    ++active;
    addIp(ip);
    const attempt = new AbortController(),
      deadline = setTimeout(() => attempt.abort(), attemptTimeoutMs).unref();
    let result;
    try {
      result = await relay(
        { method: 'POST' },
        route('session', '/v1/sessions'),
        { ...headers, 'content-type': 'application/json' },
        startRequest.body,
        attempt.signal,
      );
      const validatedPrecommit = rejectionCode(result);
      if (validatedPrecommit) {
        ledger.finish(reservation, 'rejected', null, result.status, validatedPrecommit);
        return respondDecision(
          { kind: 'rejected', status: result.status, reasonCode: validatedPrecommit },
          send,
          res,
        );
      }
      const parsed = result.status === 201 ? readSession(result, startRequest.payload) : null;
      if (!parsed || parsed.expiry <= clock()) throw Error('INVALID_START_RESPONSE');
      ledger.finish(reservation, 'ready', parsed.id);
      return send(res, 201, result.data, result.headersOut);
    } catch {
      try {
        const uncertain = ledger.finish(reservation, 'uncertain');
        return respondDecision(uncertain, send, res);
      } catch {
        return problem(
          send,
          res,
          503,
          'SESSION_START_LEDGER_UNAVAILABLE',
          'unavailable',
          UNAVAILABLE,
          {},
          2,
        );
      }
    } finally {
      clearTimeout(deadline);
      --active;
      dropIp(ip);
      closeWhenIdle();
    }
  }
  async function legacyStart({ req, res, route: rt, headers, body, signal, relay, send, ip }) {
    // Legacy requests lack a nonce. We can block overlapping starts but cannot identify retries.
    let auth;
    try {
      auth = await authenticate(relay, headers, signal);
    } catch {
      return problem(
        send,
        res,
        503,
        'SESSION_START_IDENTITY_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
        {},
        2,
      );
    }
    if (signal.aborted || res.destroyed) return;
    if (auth.denied)
      return problem(
        send,
        res,
        auth.denied,
        'SESSION_START_IDENTITY_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
      );
    // Recovery fields belong to the nonce-based route.
    let legacyBody;
    try {
      legacyBody = JSON.parse(decoder.decode(body));
    } catch {}
    if (
      legacyBody &&
      typeof legacyBody === 'object' &&
      ['client_nonce', 'abandon_attempt_id', 'confirm_abandon'].some((k) => Object.hasOwn(legacyBody, k))
    )
      return problem(
        send,
        res,
        400,
        'SESSION_START_USE_IDEMPOTENT',
        'rejected',
        'Dùng đường dẫn tạo phiên học mới để kiểm tra lại yêu cầu.',
      );
    const u = userScope(auth.id);
    let fence;
    try {
      fence = ledger.legacyFence(auth.id);
    } catch {
      return problem(
        send,
        res,
        503,
        'SESSION_START_LEDGER_UNAVAILABLE',
        'unavailable',
        UNAVAILABLE,
        {},
        2,
      );
    }
    if (fence.kind !== 'legacy_allowed') return respondDecision(fence, send, res);
    // Keep the check and increment synchronous so another start cannot slip between them.
    if (closing || active + legacyTotal >= 32 || ipBusy(ip))
      return problem(send, res, 503, 'SESSION_START_CAPACITY', 'unavailable', UNAVAILABLE, {}, 2);
    legacy.set(u, (legacy.get(u) || 0) + 1);
    ++legacyTotal;
    addIp(ip);
    const attempt = new AbortController(),
      deadline = setTimeout(() => attempt.abort(), attemptTimeoutMs).unref();
    try {
      const r = await relay(req, rt, headers, body, attempt.signal);
      return send(res, r.status, r.data, r.headersOut);
    } finally {
      clearTimeout(deadline);
      --legacyTotal;
      dropIp(ip);
      decLegacy(u);
      closeWhenIdle();
    }
  }
  return Object.freeze({
    keyed,
    legacyStart,
    stats: () => ledger.stats(),
    close: () => {
      closing = true;
      closeWhenIdle();
    },
  });
}
