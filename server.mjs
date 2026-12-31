import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 5173;

/* 账号与进度数据目录：默认是项目下的 data/，可用 DATA_DIR 环境变量指定（例如容器挂载卷） */
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'accounts.json');

const SESSION_COOKIE = 'momo_sid';
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_ROUND_STARS = 8;
const MAX_BODY_BYTES = 32 * 1024;
const MAX_HISTORY = 30;
const MAX_STARS_KEYS = 200;
const RATE_LIMIT = { max: 60, windowMs: 10 * 60 * 1000 };

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

/* --------------------------------------------------------------------------
   账号数据存储（零依赖 JSON 文件，原子写入）
   -------------------------------------------------------------------------- */

function emptyDb() {
  return { version: 1, users: {}, sessions: {} };
}

function loadDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    const out = emptyDb();
    if (parsed && typeof parsed === 'object') {
      if (parsed.users && typeof parsed.users === 'object' && !Array.isArray(parsed.users)) out.users = parsed.users;
      if (parsed.sessions && typeof parsed.sessions === 'object' && !Array.isArray(parsed.sessions)) out.sessions = parsed.sessions;
    }
    return out;
  } catch (err) {
    if (err && err.code !== 'ENOENT') {
      console.error('[数据] 读取账号数据失败，将使用空数据启动：', err.message);
    }
    return emptyDb();
  }
}

function saveDb() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = DB_FILE + '.tmp';
    fs.writeFileSync(tmpFile, JSON.stringify(db), { encoding: 'utf8', mode: 0o600 });
    try {
      fs.renameSync(tmpFile, DB_FILE);
    } catch (renameErr) {
      fs.writeFileSync(DB_FILE, JSON.stringify(db), { encoding: 'utf8', mode: 0o600 });
      try { fs.unlinkSync(tmpFile); } catch (e) { /* noop */ }
    }
  } catch (err) {
    console.error('[数据] 保存账号数据失败：', err && err.message ? err.message : err);
  }
}

const db = loadDb();

/* --------------------------------------------------------------------------
   工具函数
   -------------------------------------------------------------------------- */

function httpError(status, message, code) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function sendJson(res, status, payload, headers) {
  const body = JSON.stringify(payload);
  const outHeaders = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  }, headers || {});
  res.writeHead(status, outHeaders);
  res.end(body);
}

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHex) {
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(String(expectedHex || ''), 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (err) {
    return false;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach(function (part) {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    const key = part.slice(0, idx).trim();
    if (!key) return;
    const rawVal = part.slice(idx + 1).trim();
    try { out[key] = decodeURIComponent(rawVal); } catch (err) { out[key] = rawVal; }
  });
  return out;
}

function isSecureRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  return proto === 'https' || !!req.socket.encrypted;
}

function sessionCookie(req, token) {
  let cookie = SESSION_COOKIE + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + Math.floor(SESSION_TTL_MS / 1000);
  if (isSecureRequest(req)) cookie += '; Secure';
  return cookie;
}

function clearSessionCookie(req) {
  let cookie = SESSION_COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0';
  if (isSecureRequest(req)) cookie += '; Secure';
  return cookie;
}

function clientIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || (req.socket && req.socket.remoteAddress) || 'unknown';
}

const rateBuckets = new Map();

function enforceRate(ip, key) {
  const now = Date.now();
  const bucketKey = key + '|' + ip;
  let rec = rateBuckets.get(bucketKey);
  if (!rec || rec.resetAt <= now) {
    rec = { count: 0, resetAt: now + RATE_LIMIT.windowMs };
    rateBuckets.set(bucketKey, rec);
  }
  rec.count += 1;
  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }
  if (rec.count > RATE_LIMIT.max) throw httpError(429, '尝试次数太多了，请过一会儿再试', 'RATE_LIMITED');
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', function (chunk) {
      if (tooLarge) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(httpError(413, '请求内容太大了', 'TOO_LARGE'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', function () {
      if (tooLarge) return;
      if (!chunks.length) { resolve({}); return; }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(httpError(400, '请求格式不对', 'BAD_REQUEST'));
          return;
        }
        resolve(parsed);
      } catch (err) {
        reject(httpError(400, '请求格式不对', 'BAD_REQUEST'));
      }
    });
    req.on('error', function () {
      if (!tooLarge) reject(httpError(400, '请求读取失败', 'BAD_REQUEST'));
    });
  });
}

/* --------------------------------------------------------------------------
   账号 / 会话 / 进度
   -------------------------------------------------------------------------- */

const USERNAME_RE = /^[\u4e00-\u9fffA-Za-z0-9_]+$/;
const LEVEL_ID_RE = /^[a-z0-9][a-z0-9-]{0,23}$/;

function validateUsername(raw) {
  const username = String(raw == null ? '' : raw).trim();
  if (username.length < 2 || username.length > 16 || !USERNAME_RE.test(username)) {
    throw httpError(400, '用户名需要 2–16 位，可以用中文、字母、数字或下划线', 'BAD_USERNAME');
  }
  return username;
}

function validatePassword(raw) {
  const password = String(raw == null ? '' : raw);
  if (password.length < 6) throw httpError(400, '密码至少需要 6 位', 'BAD_PASSWORD');
  if (password.length > 64) throw httpError(400, '密码最多 64 位', 'BAD_PASSWORD');
  return password;
}

function findUserByNameKey(nameKey) {
  const users = db.users;
  for (const id of Object.keys(users)) {
    const u = users[id];
    if (u && typeof u.nameKey === 'string' && u.nameKey === nameKey) return u;
  }
  return null;
}

function ensureProgress(user) {
  if (!user.progress || typeof user.progress !== 'object') {
    user.progress = { bestStars: {}, history: [], updatedAt: null };
  }
  if (!user.progress.bestStars || typeof user.progress.bestStars !== 'object' || Array.isArray(user.progress.bestStars)) {
    user.progress.bestStars = {};
  }
  if (!Array.isArray(user.progress.history)) user.progress.history = [];
  return user.progress;
}

function sanitizeStars(input) {
  const out = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  let count = 0;
  for (const key of Object.keys(input)) {
    if (count >= MAX_STARS_KEYS) break;
    if (!LEVEL_ID_RE.test(key)) continue;
    const n = Number(input[key]);
    if (!Number.isFinite(n)) continue;
    const stars = Math.min(MAX_ROUND_STARS, Math.max(0, Math.floor(n)));
    if (stars <= 0) continue;
    out[key] = stars;
    count += 1;
  }
  return out;
}

function mergeStars(base, incoming) {
  const out = {};
  const a = base && typeof base === 'object' ? base : {};
  const b = incoming && typeof incoming === 'object' ? incoming : {};
  for (const key of Object.keys(a)) {
    const n = Math.min(MAX_ROUND_STARS, Math.max(0, Math.floor(Number(a[key]) || 0)));
    if (n > 0) out[key] = n;
  }
  for (const key of Object.keys(b)) {
    const n = Math.min(MAX_ROUND_STARS, Math.max(0, Math.floor(Number(b[key]) || 0)));
    if (n > (out[key] || 0)) out[key] = n;
  }
  return out;
}

function normalizeRecord(rec) {
  if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return null;
  const levelId = String(rec.levelId == null ? '' : rec.levelId);
  if (!LEVEL_ID_RE.test(levelId)) return null;
  const starsRaw = Number(rec.stars);
  if (!Number.isFinite(starsRaw)) return null;
  const totalRaw = Number(rec.total);
  const total = Number.isFinite(totalRaw) ? Math.min(MAX_ROUND_STARS, Math.max(1, Math.floor(totalRaw))) : MAX_ROUND_STARS;
  const stars = Math.min(total, Math.max(0, Math.floor(starsRaw)));
  return { levelId: levelId, stars: stars, total: total, at: new Date().toISOString() };
}

function publicUser(user) {
  return { id: user.id, username: user.username, createdAt: user.createdAt };
}

function publicProgress(user) {
  const p = ensureProgress(user);
  const stars = {};
  for (const key of Object.keys(p.bestStars)) {
    const n = Math.min(MAX_ROUND_STARS, Math.max(0, Math.floor(Number(p.bestStars[key]) || 0)));
    if (n > 0) stars[key] = n;
  }
  const history = p.history.filter(function (item) {
    return item && typeof item === 'object' && LEVEL_ID_RE.test(String(item.levelId || ''));
  }).slice(0, MAX_HISTORY).map(function (item) {
    return {
      levelId: String(item.levelId),
      stars: Math.min(MAX_ROUND_STARS, Math.max(0, Math.floor(Number(item.stars) || 0))),
      total: Math.min(MAX_ROUND_STARS, Math.max(1, Math.floor(Number(item.total) || MAX_ROUND_STARS))),
      at: item.at || null,
    };
  });
  return { bestStars: stars, history: history, updatedAt: p.updatedAt || null };
}

function cleanupSessions(now) {
  let changed = false;
  const sessions = db.sessions;
  for (const key of Object.keys(sessions)) {
    const s = sessions[key];
    if (!s || !s.userId || s.expiresAt <= now || !db.users[s.userId]) {
      delete sessions[key];
      changed = true;
    }
  }
  return changed;
}

function createSession(userId, now) {
  cleanupSessions(now);
  let token = crypto.randomBytes(32).toString('hex');
  db.sessions[hashToken(token)] = {
    userId: userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  };
  return token;
}

function getAuth(req) {
  const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (!token) return null;
  const key = hashToken(token);
  const session = db.sessions[key];
  if (!session) return null;
  const now = Date.now();
  const user = db.users[session.userId];
  if (!user || session.expiresAt <= now) {
    delete db.sessions[key];
    saveDb();
    return null;
  }
  return { user: user, sessionKey: key, token: token };
}

/* --------------------------------------------------------------------------
   API 路由
   -------------------------------------------------------------------------- */

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;
  const ip = clientIp(req);

  if (pathname === '/api/health' && method === 'GET') {
    sendJson(res, 200, { ok: true, time: new Date().toISOString(), accounts: Object.keys(db.users).length });
    return;
  }

  if (pathname === '/api/me') {
    if (method !== 'GET') throw httpError(405, '请求方式不支持', 'METHOD_NOT_ALLOWED');
    const auth = getAuth(req);
    if (!auth) throw httpError(401, '还没有登录', 'UNAUTHENTICATED');
    sendJson(res, 200, {
      user: publicUser(auth.user),
      progress: publicProgress(auth.user),
      serverTime: new Date().toISOString(),
    });
    return;
  }

  if (pathname === '/api/register') {
    if (method !== 'POST') throw httpError(405, '请求方式不支持', 'METHOD_NOT_ALLOWED');
    enforceRate(ip, 'register');
    const body = await readJsonBody(req);
    const username = validateUsername(body.username);
    const password = validatePassword(body.password);
    const nameKey = username.toLowerCase();
    if (findUserByNameKey(nameKey)) {
      throw httpError(409, '这个用户名已经被注册啦，换一个试试，或者直接登录', 'USERNAME_TAKEN');
    }
    const now = Date.now();
    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: 'u_' + crypto.randomBytes(8).toString('hex'),
      username: username,
      nameKey: nameKey,
      salt: salt,
      passwordHash: hashPassword(password, salt),
      createdAt: new Date(now).toISOString(),
      progress: { bestStars: {}, history: [], updatedAt: null },
    };
    const guest = sanitizeStars(body.guestStars);
    if (Object.keys(guest).length) {
      user.progress.bestStars = guest;
      user.progress.updatedAt = new Date(now).toISOString();
    }
    db.users[user.id] = user;
    const token = createSession(user.id, now);
    saveDb();
    sendJson(res, 201, {
      user: publicUser(user),
      progress: publicProgress(user),
      serverTime: new Date(now).toISOString(),
    }, { 'Set-Cookie': sessionCookie(req, token) });
    return;
  }

  if (pathname === '/api/login') {
    if (method !== 'POST') throw httpError(405, '请求方式不支持', 'METHOD_NOT_ALLOWED');
    enforceRate(ip, 'login');
    const body = await readJsonBody(req);
    const rawName = String(body.username == null ? '' : body.username).trim();
    const password = String(body.password == null ? '' : body.password);
    const user = rawName ? findUserByNameKey(rawName.toLowerCase()) : null;
    const ok = !!user && verifyPassword(password, user.salt, user.passwordHash);
    if (!ok) throw httpError(401, '用户名或密码不对，再检查一下吧', 'BAD_CREDENTIALS');
    const now = Date.now();
    const progress = ensureProgress(user);
    const guest = sanitizeStars(body.guestStars);
    if (Object.keys(guest).length) {
      progress.bestStars = mergeStars(progress.bestStars, guest);
      progress.updatedAt = new Date(now).toISOString();
    }
    const token = createSession(user.id, now);
    saveDb();
    sendJson(res, 200, {
      user: publicUser(user),
      progress: publicProgress(user),
      serverTime: new Date(now).toISOString(),
    }, { 'Set-Cookie': sessionCookie(req, token) });
    return;
  }

  if (pathname === '/api/logout') {
    if (method !== 'POST') throw httpError(405, '请求方式不支持', 'METHOD_NOT_ALLOWED');
    const token = parseCookies(req.headers.cookie)[SESSION_COOKIE];
    if (token) {
      const key = hashToken(token);
      if (db.sessions[key]) {
        delete db.sessions[key];
        saveDb();
      }
    }
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookie(req) });
    return;
  }

  if (pathname === '/api/progress') {
    if (method !== 'PUT') throw httpError(405, '请求方式不支持', 'METHOD_NOT_ALLOWED');
    const auth = getAuth(req);
    if (!auth) throw httpError(401, '登录已过期，请重新登录', 'UNAUTHENTICATED');
    const body = await readJsonBody(req);
    const user = auth.user;
    const progress = ensureProgress(user);
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const incoming = sanitizeStars(body.bestStars);
    if (mode === 'replace') {
      progress.bestStars = incoming;
      progress.history = [];
    } else {
      progress.bestStars = mergeStars(progress.bestStars, incoming);
    }
    const record = mode === 'merge' ? normalizeRecord(body.record) : null;
    if (record) {
      progress.history.unshift(record);
      progress.history = progress.history.slice(0, MAX_HISTORY);
    }
    progress.updatedAt = new Date().toISOString();
    saveDb();
    sendJson(res, 200, {
      progress: publicProgress(user),
      serverTime: new Date().toISOString(),
    });
    return;
  }

  throw httpError(404, '接口不存在', 'NOT_FOUND');
}

/* --------------------------------------------------------------------------
   HTTP 服务：API + 静态文件
   -------------------------------------------------------------------------- */

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://localhost:${PORT}`);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('400 Bad Request');
    return;
  }

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch(function (err) {
      const status = err && err.status ? err.status : 500;
      const message = err && err.status ? err.message : '服务器开小差了，请稍后再试';
      if (!err || !err.status) console.error('[api]', err);
      if (!res.headersSent) {
        sendJson(res, status, { error: message, code: err && err.code ? err.code : 'ERROR' });
      } else {
        try { res.end(); } catch (e) { /* noop */ }
      }
    });
    return;
  }

  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET, HEAD' });
      res.end('405 Method Not Allowed');
      return;
    }

    let urlPath;
    try {
      urlPath = decodeURIComponent(url.pathname);
    } catch (err) {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('400 Bad Request');
      return;
    }

    const relative = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const segments = relative.split(/[\\/]+/).filter(Boolean);
    if (!segments.length || segments.some(function (s) { return s === '..' || s.startsWith('.'); }) || segments[0] === 'data') {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const filePath = path.resolve(__dirname, relative);
    // 防止访问项目目录以外的文件
    if (filePath !== __dirname && !filePath.startsWith(__dirname + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(filePath).pipe(res);
    });
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('500 Server Error');
  }
});

server.listen(PORT, () => {
  const url = `http://localhost:${PORT}`;
  console.log(`\n  墨墨识字岛已启动：${url}\n  账号与闯关记录保存在：${DB_FILE}\n  按 Ctrl + C 可以停止服务。\n`);

  if (process.platform === 'win32' && process.env.NO_OPEN !== '1') {
    exec(`start "" "${url}"`, () => {});
  }
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`端口 ${PORT} 已被占用，请关闭占用该端口的程序，或设置 PORT 环境变量后重试。`);
  } else {
    console.error(err);
  }
  process.exit(1);
});
