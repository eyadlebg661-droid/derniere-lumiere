// Serveur de "La dernière lumière" : comptes (pseudo + mot de passe) et parties en ligne.
// Lancer :  npm install  puis  node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 3000;
const ADMIN_HASH = process.env.ADMIN_HASH || 'f69db04457cac3d99b4b78f24e122e4a7e23e4eb6a71d37164e47920645ce238';
const DB = process.env.USERS_FILE || path.join(__dirname, 'users.json');

let users = {};
try { users = JSON.parse(fs.readFileSync(DB, 'utf8')); } catch (e) {}
const save = () => fs.writeFileSync(DB, JSON.stringify(users));
const MIME = { '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };
const listDir = d => { try { return fs.readdirSync(path.join(__dirname, d)).filter(f => MIME[path.extname(f).toLowerCase()]); } catch (e) { return []; } };
const tokens = new Map(), tries = new Map();
const hash = (p, s) => crypto.scryptSync(p, s, 64).toString('hex');
const json = (res, c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
const body = req => new Promise(r => {
  let b = '';
  req.on('data', c => { b += c; if (b.length > 2000) req.destroy(); });
  req.on('end', () => { try { r(JSON.parse(b)); } catch (e) { r({}); } });
});

const srv = http.createServer(async (req, res) => {
  if (req.method === 'POST' && (req.url === '/api/register' || req.url === '/api/login')) {
    const ip = req.socket.remoteAddress, n = (tries.get(ip) || 0) + 1;
    tries.set(ip, n);
    if (n > 30) return json(res, 429, { error: 'Trop de tentatives, réessaie dans quelques minutes.' });
    const { user, pass } = await body(req);
    if (typeof user !== 'string' || typeof pass !== 'string') return json(res, 400, { error: 'Données invalides.' });
    const key = user.toLowerCase();
    if (req.url === '/api/register') {
      if (!/^[A-Za-z0-9_-]{3,16}$/.test(user)) return json(res, 400, { error: 'Pseudo : 3 à 16 lettres ou chiffres.' });
      if (pass.length < 6 || pass.length > 100) return json(res, 400, { error: 'Mot de passe : 6 caractères minimum.' });
      if (users[key]) return json(res, 409, { error: 'Ce pseudo est déjà pris.' });
      const salt = crypto.randomBytes(16).toString('hex');
      users[key] = { name: user, salt, hash: hash(pass, salt) };
      save();
    } else {
      const u = users[key];
      if (!u || !crypto.timingSafeEqual(Buffer.from(u.hash, 'hex'), Buffer.from(hash(pass, u.salt), 'hex')))
        return json(res, 401, { error: 'Pseudo ou mot de passe incorrect.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    tokens.set(token, users[key].name);
    return json(res, 200, { token, name: users[key].name });
  }
  if (req.method === 'POST' && req.url === '/api/admin') {
    const ip = req.socket.remoteAddress, n = (tries.get(ip) || 0) + 1;
    tries.set(ip, n);
    if (n > 30) return json(res, 429, { error: 'Trop de tentatives.' });
    const { code } = await body(req);
    const hh = crypto.createHash('sha256').update(String(code || '')).digest('hex');
    const ok = crypto.timingSafeEqual(Buffer.from(hh), Buffer.from(ADMIN_HASH));
    return json(res, ok ? 200 : 403, { ok });
  }
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
  }
  if (req.url === '/api/voix' || req.url === '/api/sons') {
    const d = req.url === '/api/voix' ? 'voix' : 'sons', o = {};
    listDir(d).forEach(f => { o[path.parse(f).name.toLowerCase()] = f; });
    return json(res, 200, o);
  }
  if (req.method === 'GET' && /^\/(voix|sons)\/[\w.-]+$/.test(req.url)) {
    const f = path.join(__dirname, req.url), ext = path.extname(f).toLowerCase();
    if (MIME[ext] && fs.existsSync(f)) {
      res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': 'public, max-age=3600' });
      return fs.createReadStream(f).pipe(res);
    }
  }
  res.writeHead(404); res.end();
});
setInterval(() => tries.clear(), 10 * 60 * 1000);

// ---- parties en ligne ----
const wss = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 4096 });
const rooms = new Map(), dirty = new Set();
const okName = s => /^[a-z0-9_.-]{1,48}$/.test(s);
function leave(c) {
  const r = rooms.get(c.room);
  if (r) { r.delete(c); if (!r.size) rooms.delete(c.room); dirty.add(c.room); }
}
function enter(c, n) {
  leave(c); c.room = n; c.pres = {};
  if (!rooms.has(n)) rooms.set(n, new Set());
  rooms.get(n).add(c); dirty.add(n);
}
wss.on('connection', ws => {
  if (wss.clients.size > 200) return ws.close();
  const c = { ws, id: crypto.randomBytes(6).toString('hex'), name: null, room: null, pres: {}, n: 0, t: Date.now(), lh: 0 };
  const send = o => ws.readyState === 1 && ws.send(JSON.stringify(o));
  ws.on('message', d => {
    let m; try { m = JSON.parse(d); } catch (e) { return; }
    if (Date.now() - c.t > 1000) { c.t = Date.now(); c.n = 0; }
    if (++c.n > 60) return;
    if (m.t === 'auth') {
      const nm = tokens.get(m.token);
      if (!nm) return ws.close();
      c.name = nm; enter(c, 'lobby');
      return send({ t: 'hello', id: c.id });
    }
    if (!c.name) return;
    if (m.t === 'join' && typeof m.room === 'string' && okName(m.room)) {
      enter(c, m.room); send({ t: 'joined', room: m.room });
    } else if (m.t === 'pres' && m.patch && typeof m.patch === 'object') {
      for (const k of ['x', 'y', 'z', 'yaw', 'b'])
        if (Number.isFinite(m.patch[k])) c.pres[k] = m.patch[k];
      dirty.add(c.room);
    } else if (m.t === 'emit' && ['shot', 'hit', 'chat', 'vote'].includes(m.topic)) {
      if (m.topic === 'hit') { if (Date.now() - c.lh < 200) return; c.lh = Date.now(); }
      let D = {};
      if (m.topic === 'vote') { D = { v: m.data && m.data.v === 'B' ? 'B' : 'A' }; } else if (m.topic === 'chat') { if (Date.now() - (c.lc || 0) < 800) return; c.lc = Date.now(); D = { m: String((m.data && m.data.m) || '').replace(/[\u0000-\u001f]/g, '').slice(0, 140) }; if (!D.m) return; } else
      for (const k of ['b', 'x', 'y', 'z', 'vx', 'vy', 'vz'])
        if (m.data && Number.isFinite(m.data[k])) D[k] = m.data[k];
      const o = JSON.stringify({ t: 'ev', topic: m.topic, data: D, peer: c.id, name: c.name });
      for (const x of rooms.get(c.room) || []) if (x !== c && x.ws.readyState === 1) x.ws.send(o);
    }
  });
  ws.on('close', () => leave(c));
});
// diffuse les positions toutes les 100 ms
setInterval(() => {
  for (const n of dirty) {
    const r = rooms.get(n); if (!r) continue;
    const peers = [...r].map(c => ({ peer: c.id, presence: { ...c.pres, name: c.name } }));
    const o = JSON.stringify({ t: 'peers', peers });
    for (const c of r) if (c.ws.readyState === 1) c.ws.send(o);
  }
  dirty.clear();
}, 100);

setInterval(() => wss.clients.forEach(w => { try { w.ping(); } catch (e) {} }), 25000);
srv.listen(PORT, () => console.log('La dernière lumière : http://localhost:' + PORT));
