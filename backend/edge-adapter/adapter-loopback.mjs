// This Ubuntu/WSL adapter differs from the Xiaomi version.
import http from 'node:http';
import fs from 'node:fs';
import { isIP } from 'node:net';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { host, origin, listen, ports, select, browserOrigin, maxBody, maxResult } from './contract.mjs';
import { createSessionStartGate } from './session-start-gate.mjs';
export { initializeLedger } from './session-ledger.mjs';

const json = /^application\/(?:problem\+)?json(?:\s*;\s*charset=utf-8)?$/i;
const allowedToken = /^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const hex64 = /^[a-f0-9]{64}$/;
const GET = 'GET';
const common = {
  'cache-control': 'private, no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow, noarchive',
  'x-frame-options': 'DENY',
  'content-security-policy':
    "default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  'strict-transport-security': 'max-age=3600',
  'cross-origin-resource-policy': 'same-origin',
};

function singleHeader(req, headerName) {
  const values = req.headersDistinct[headerName];
  if (!values) return undefined;
  if (values.length !== 1) throw Error('HEADER');
  return values[0];
}
function onlyRefreshCookie(cookieHeader) {
  if (typeof cookieHeader !== 'string' || cookieHeader.length > 12288) return null;
  const matches = cookieHeader
    .split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith('bl_refresh='));
  return matches.length === 1 && /^bl_refresh=[A-Za-z0-9_-]{43}$/.test(matches[0]) ? matches[0] : null;
}
export function validateRefreshSetCookie(setCookie) {
  if (typeof setCookie !== 'string' || setCookie.length > 1024 || /[\r\n\u0000]/u.test(setCookie))
    return false;
  const values = setCookie.split(';').map((x) => x.trim());
  if (!/^bl_refresh=(?:[A-Za-z0-9_-]{43})?$/.test(values.shift())) return false;
  const fields = new Map();
  for (const a of values) {
    const i = a.indexOf('='),
      k = (i < 0 ? a : a.slice(0, i)).toLowerCase(),
      v = i < 0 ? '' : a.slice(i + 1);
    if (fields.has(k) || !['path', 'secure', 'httponly', 'samesite', 'max-age', 'expires'].includes(k))
      return false;
    fields.set(k, v);
  }
  if (
    fields.get('path') !== '/api/identity/v1/auth' ||
    fields.get('secure') !== '' ||
    fields.get('httponly') !== '' ||
    fields.get('samesite')?.toLowerCase() !== 'strict'
  )
    return false;
  const max = fields.get('max-age');
  if (max !== undefined && (!/^\d{1,8}$/.test(max) || Number(max) > 30 * 24 * 60 * 60)) return false;
  if (setCookie.startsWith('bl_refresh=;') && max !== '0') return false;
  return true;
}
function parseGuard(req, key) {
  const guard = singleHeader(req, 'x-yumi-origin-guard');
  // Workers VPC sends the loopback host from http://127.0.0.1:18480.
  // The services behind this adapter expect the public Host header.
  const wireHost = singleHeader(req, 'host');
  if (
    req.socket.remoteAddress !== '127.0.0.1' ||
    (wireHost !== '127.0.0.1' && wireHost !== '127.0.0.1:' + listen) ||
    singleHeader(req, 'x-yumi-public-scheme') !== 'https' ||
    !hex64.test(guard || '') ||
    !timingSafeEqual(Buffer.from(guard, 'hex'), key)
  )
    return null;
  const ip = singleHeader(req, 'x-yumi-client-ip');
  const kind = isIP(ip || '');
  if (kind === 4 && !ip.startsWith('127.') && ip !== '0.0.0.0') return ip;
  if (kind === 6) {
    const canonical = new URL('http://[' + ip + ']/').hostname;
    if (!['[::]', '[::1]'].includes(canonical) && !canonical.startsWith('[::ffff:')) return canonical;
  }
  return null;
}
function budget() {
  const members = new Map(),
    auth = new Map();
  const take = (index, id, rate, burst, now) => {
    if (!index.has(id) && index.size >= 2048) {
      for (const [k, v] of index) if (now - v.t > 60000 && v.active === 0) index.delete(k);
      if (index.size >= 2048) return null;
    }
    const m = index.get(id) ?? { t: now, left: burst, active: 0 };
    m.left = Math.min(burst, m.left + ((now - m.t) * rate) / 1000);
    m.t = now;
    index.set(id, m);
    if (m.left < 1 || m.active >= 12) return null;
    --m.left;
    return m;
  };
  let total = 0;
  return (ip, login) => {
    if (total >= 32) return null;
    const now = performance.now();
    const m = take(members, ip, 5, 100, now);
    if (!m) return null;
    const a = login ? take(auth, ip, 1 / 6, 10, now) : null;
    if (login && !a) return null;
    ++total;
    ++m.active;
    if (a) ++a.active;
    let done = false;
    return () => {
      if (!done) {
        done = true;
        --total;
        --m.active;
        if (a) --a.active;
      }
    };
  };
}
async function bytes(stream, max, length) {
  const rows = [];
  let n = 0;
  for await (const row of stream) {
    n += row.length;
    if (n > max) throw Error('SIZE');
    rows.push(row);
  }
  if (length !== undefined && n !== length) throw Error('SIZE');
  return Buffer.concat(rows, n);
}
function send(res, status, body = '', extra = {}) {
  if (res.destroyed || res.headersSent) return;
  res.writeHead(status, { ...common, ...extra });
  res.end(body);
}
async function relay(client, route, headers, body, signal) {
  const upstream = await new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: ports[route.service],
        method: client.method,
        path: route.requestTarget,
        headers: {
          ...headers,
          'content-length': body.length,
          accept: 'application/json, application/problem+json',
          'accept-encoding': 'identity',
          connection: 'close',
        },
        signal,
        agent: false,
      },
      resolve,
    );
    req.once('error', reject);
    req.end(body);
  });
  const status = upstream.statusCode;
  if (!((status >= 200 && status < 300) || (status >= 400 && status < 500))) {
    upstream.destroy();
    throw Error('UPSTREAM');
  }
  const headersOut = {};
  const size = upstream.headersDistinct['content-length'] || [];
  if (
    size.length > 1 ||
    (size.length === 1 && (!/^\d{1,7}$/.test(size[0]) || Number(size[0]) > maxResult)) ||
    (upstream.headers['content-encoding'] || 'identity') !== 'identity'
  ) {
    upstream.destroy();
    throw Error('UPSTREAM');
  }
  if (upstream.headers['retry-after'] && /^\d{1,4}$/.test(upstream.headers['retry-after']))
    headersOut['retry-after'] = upstream.headers['retry-after'];
  const type = upstream.headersDistinct['content-type'] || [];
  if (status !== 204 && (type.length !== 1 || !json.test(type[0]))) {
    upstream.destroy();
    throw Error('UPSTREAM');
  }
  const cookies = upstream.headersDistinct['set-cookie'] || [];
  const credentialWrite =
    route.service === 'identity' &&
    (['login', 'cookie'].includes(route.access) || route.route.endsWith('/me/password'));
  const needsCookie = credentialWrite && status >= 200 && status < 300;
  if (needsCookie) {
    if (cookies.length !== 1 || !validateRefreshSetCookie(cookies[0])) {
      upstream.destroy();
      throw Error('COOKIE');
    }
    headersOut['set-cookie'] = cookies;
  } else if (cookies.length) {
    upstream.destroy();
    throw Error('COOKIE');
  }
  const data = await bytes(
    upstream,
    maxResult,
    size.length && status !== 204 ? Number(size[0]) : undefined,
  );
  if (status !== 204) {
    try {
      JSON.parse(data.toString('utf8'));
    } catch {
      throw Error('UPSTREAM');
    }
    headersOut['content-type'] = type[0];
    headersOut['content-length'] = data.length;
  }
  return { status, data, headersOut };
}
export function createAdapter(key, options = {}) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw Error('GUARD');
  const acquire = budget();
  const gate = options.ledgerPath ? createSessionStartGate(options) : null;
  const server = http.createServer(
    {
      maxHeaderSize: 24576,
      headersTimeout: 5000,
      requestTimeout: 10000,
      keepAliveTimeout: 5000,
      connectionsCheckingInterval: 1000,
    },
    async (req, res) => {
      const caller = new AbortController();
      const deadline = setTimeout(() => caller.abort(), 10000).unref();
      const finish = () => {
        clearTimeout(deadline);
        caller.abort();
      };
      res.once('close', finish);
      res.once('finish', finish);
      try {
        const ip = parseGuard(req, key);
        if (!ip) return send(res, 403);
        const route = select(req.method, req.url);
        if (!route) return send(res, 404);
        const from = singleHeader(req, 'origin'),
          site = singleHeader(req, 'sec-fetch-site');
        if (!browserOrigin(req.method, from, site)) return send(res, 403);
        const release = acquire(ip, ['login', 'cookie'].includes(route.access));
        if (!release) return send(res, 429, '', { 'retry-after': '1' });
        res.once('close', release);
        res.once('finish', release);
        const declared = singleHeader(req, 'content-length');
        if (declared !== undefined && (!/^\d{1,5}$/.test(declared) || Number(declared) > maxBody))
          return send(res, 413, '', { connection: 'close' });
        const headers = {
          host,
          'x-forwarded-host': host,
          'x-forwarded-proto': 'https',
          'x-forwarded-port': '443',
        };
        // Only public signup needs the Cloudflare client IP for its rate limit.
        // parseGuard has already checked the origin secret, socket, host, scheme and IP.
        if (
          route.method === 'POST' &&
          route.service === 'identity' &&
          route.requestTarget === '/v1/auth/register-public'
        ) {
          headers['x-forwarded-for'] = ip.startsWith('[') && ip.endsWith(']') ? ip.slice(1, -1) : ip;
        }
        if (from !== undefined) headers.origin = from;
        if (site !== undefined) headers['sec-fetch-site'] = site;
        if (route.access === 'cookie') {
          const c = onlyRefreshCookie(singleHeader(req, 'cookie'));
          if (!c) return send(res, 401);
          headers.cookie = c;
        } else if (route.access === 'bearer') {
          const a = singleHeader(req, 'authorization');
          if (typeof a !== 'string' || a.length > 8192 || !allowedToken.test(a)) return send(res, 401);
          headers.authorization = a;
        }
        const body = await bytes(req, maxBody, declared === undefined ? undefined : Number(declared));
        if (caller.signal.aborted) return send(res, 504);
        if (body.length) {
          if (
            req.method === GET ||
            route.access === 'cookie' ||
            !json.test(singleHeader(req, 'content-type') || '')
          )
            return send(res, 415);
          try {
            const o = JSON.parse(body.toString('utf8'));
            if (!o || typeof o !== 'object' || Array.isArray(o)) return send(res, 400);
          } catch {
            return send(res, 400);
          }
          headers['content-type'] = 'application/json';
        }
        if (
          route.method === 'POST' &&
          route.service === 'session' &&
          route.requestTarget === '/v1/sessions/idempotent'
        ) {
          if (!gate) {
            const d = Buffer.from(
              JSON.stringify({
                state: 'unavailable',
                code: 'SESSION_START_UNAVAILABLE',
                message: 'Phiên học chưa sẵn sàng; hãy thử lại.',
              }),
            );
            return send(res, 503, d, { 'content-type': 'application/json', 'content-length': d.length });
          }
          return await gate.keyed({ req, res, headers, body, signal: caller.signal, relay, send, ip });
        }
        if (
          gate &&
          route.method === 'POST' &&
          route.service === 'session' &&
          route.requestTarget === '/v1/sessions'
        )
          return await gate.legacyStart({
            req,
            res,
            route,
            headers,
            body,
            signal: caller.signal,
            relay,
            send,
            ip,
          });
        const { status, data, headersOut } = await relay(req, route, headers, body, caller.signal);
        return send(res, status, data, headersOut);
      } catch (e) {
        return send(
          res,
          e.message === 'HEADER' ? 400 : e.message === 'SIZE' ? 413 : caller.signal.aborted ? 504 : 502,
        );
      }
    },
  );
  if (gate) {
    server.on('close', () => gate.close());
    server.sessionLedgerStats = () => gate.stats();
    server.closeSessionLedger = () => gate.close();
  }
  server.maxConnections = 64;
  server.maxRequestsPerSocket = 100;
  server.setTimeout(15000, (s) => s.destroy());
  server.on('checkContinue', (_req, res) => send(res, 417, '', { connection: 'close' }));
  server.on('checkExpectation', (_req, res) => send(res, 417, '', { connection: 'close' }));
  server.on('upgrade', (_req, s) => s.destroy());
  server.on('connect', (_req, s) => s.destroy());
  server.on('clientError', (_e, s) => s.destroy());
  return server;
}
function readGuard(filePath) {
  // Check ownership and permissions on the WSL filesystem.
  // Keep the guard file off Windows mounts such as /mnt/d.
  if (
    typeof filePath !== 'string' ||
    !filePath.startsWith('/') ||
    filePath === '/mnt' ||
    filePath.startsWith('/mnt/') ||
    process.platform !== 'darwin' ||
    typeof process.geteuid !== 'function'
  )
    throw Error('GUARD');
  const fd = fs.openSync(
    filePath,
    fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK,
  );
  try {
    const stats = fs.fstatSync(fd),
      mode = stats.mode & 0o777;
    if (
      !stats.isFile() ||
      stats.nlink !== 1 ||
      stats.uid !== process.geteuid() ||
      stats.size !== 64 ||
      (mode !== 0o400 && mode !== 0o600)
    )
      throw Error('GUARD');
    const data = Buffer.alloc(65);
    if (fs.readSync(fd, data, 0, data.length, 0) !== 64) throw Error('GUARD');
    const raw = data.subarray(0, 64).toString('utf8');
    if (!hex64.test(raw)) throw Error('GUARD');
    return Buffer.from(raw, 'hex');
  } finally {
    fs.closeSync(fd);
  }
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const argv = parseArgs({
      strict: true,
      options: { 'guard-file': { type: 'string' }, 'session-ledger': { type: 'string' } },
      allowPositionals: false,
    }).values;
    const server = createAdapter(
      readGuard(argv['guard-file']),
      argv['session-ledger'] ? { ledgerPath: argv['session-ledger'] } : {},
    );
    server.on('error', () => {
      console.error('BLOCKED: ADAPTER_LISTEN');
      process.exitCode = 2;
    });
    server.listen(listen, '127.0.0.1', () =>
      console.log(
        JSON.stringify({ status: 'LISTENING_PRIVATE_API', port: listen, releaseReady: false }),
      ),
    );
    for (const sig of ['SIGINT', 'SIGTERM'])
      process.once(sig, () => {
        server.close();
        server.closeIdleConnections();
        setTimeout(() => server.closeAllConnections(), 5000).unref();
      });
  } catch {
    console.error('BLOCKED: ADAPTER_CONFIG');
    process.exitCode = 2;
  }
}
