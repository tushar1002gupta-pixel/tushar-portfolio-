/**
 * Digiirada — full website backend (frontend + CMS + plugins)
 *
 * Public:  /  /blog  /blog/:slug  /sitemap.xml
 * Admin:   /admin  (login, block-editor blog, users & roles, leads,
 *                   subscribers, plugins & integrations)
 * API:     /api/leads  /api/newsletter  /api/posts  /api/public-config
 *          /api/auth/*  /api/admin/*  (session-cookie protected)
 *
 * Roles: admin (everything) · editor (publish any post, view leads)
 *        author (own drafts, submit for review — cannot publish)
 *
 * Storage: Neon PostgreSQL when DATABASE_URL is set (production).
 *          Local JSON file otherwise (development only).
 */
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const seedPosts = require('./seed-posts');
const logoData = require('./logo-data');
const { services } = require('./pages');

const app = express();
const PORT = process.env.PORT || 3000;
const DATABASE_URL = process.env.DATABASE_URL || '';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || ''; // setup key + legacy lead access
const SESSION_SECRET = process.env.SESSION_SECRET || ADMIN_TOKEN || 'dev-only-secret-change-me';
const SITE_URL = (process.env.SITE_URL || 'https://digiirada.onrender.com').replace(/\/$/, '');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));
app.use(express.urlencoded({ extended: false, limit: '64kb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

/* ================= helpers ================= */
const clean = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slugify = (v) => clean(v, 120).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'post';
const nowISO = () => new Date().toISOString();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  try {
    const [salt, hash] = String(stored).split(':');
    const candidate = crypto.scryptSync(password, salt, 64);
    return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
  } catch { return false; }
}
function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Date.now() + 7 * 24 * 3600 * 1000 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function readSession(req) {
  const cookie = (req.headers.cookie || '').split(';').map((s) => s.trim()).find((s) => s.startsWith('digi_session='));
  if (!cookie) return null;
  const [payload, sig] = cookie.slice('digi_session='.length).split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.exp > Date.now() ? data.uid : null;
  } catch { return null; }
}
function setSessionCookie(req, res, userId) {
  const secure = req.headers['x-forwarded-proto'] === 'https' || req.secure;
  res.setHeader('Set-Cookie', `digi_session=${signSession(userId)}; HttpOnly; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax${secure ? '; Secure' : ''}`);
}

/* ================= storage ================= */
const DEFAULT_SETTINGS = {
  plugins: {
    analytics: { enabled: false, measurementId: '' },
    metaPixel: { enabled: false, pixelId: '' },
    googleAds: { enabled: false, conversionId: '', conversionLabel: '' },
    adsense: { enabled: false, publisherId: '', slotId: '' },
    emailMarketing: { enabled: false, provider: '', webhookUrl: '' },
    whatsapp: { enabled: false, number: '', message: 'Hi Digiirada, I want a free website audit.' },
    cookieBanner: { enabled: true, text: 'We use cookies to understand visits and improve our marketing. By continuing, you accept.' },
    searchConsole: { enabled: false, verification: '' },
    customCode: { enabled: false, head: '', body: '' },
  },
};

let pool = null;
const dataDir = path.join(__dirname, 'data');
const dbFile = path.join(dataDir, 'db.json');
let localDb = null;

function emptyDb() {
  return { users: [], posts: [], leads: [], newsletter: [], settings: structuredClone(DEFAULT_SETTINGS) };
}
function loadLocal() {
  if (localDb) return localDb;
  try { localDb = { ...emptyDb(), ...JSON.parse(fs.readFileSync(dbFile, 'utf8')) }; }
  catch { localDb = emptyDb(); }
  if (!localDb.settings?.plugins) localDb.settings = structuredClone(DEFAULT_SETTINGS);
  return localDb;
}
function saveLocal() {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(dbFile, JSON.stringify(localDb, null, 2));
}

async function initDb() {
  if (DATABASE_URL) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes('sslmode=disable') ? false : { rejectUnauthorized: false },
    });
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'author',
        created_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
        excerpt TEXT DEFAULT '', category TEXT DEFAULT 'Digital Marketing',
        tags JSONB DEFAULT '[]', cover_image TEXT DEFAULT '', blocks JSONB DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'draft', author_id TEXT DEFAULT '',
        author_name TEXT DEFAULT '', seo_title TEXT DEFAULT '', seo_description TEXT DEFAULT '',
        published_at TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS leads (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT DEFAULT '',
        service TEXT DEFAULT '', budget TEXT DEFAULT '', message TEXT DEFAULT '',
        source TEXT DEFAULT 'website', created_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS newsletter (
        id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TIMESTAMPTZ DEFAULT now());
      CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value JSONB NOT NULL);
    `);
  } else {
    loadLocal();
  }
  // Starter articles were removed at the owner's request (18 Dec 2026).
  // Delete any remaining copies so they do not come back on redeploy.
  const removedStarterSlugs = [
    'geo-ai-search-indian-businesses',
    'rank-local-business-google-guide',
    'google-ads-vs-meta-ads-indian-businesses',
  ];
  const existing = await db.listPosts({ includeAll: true });
  for (const post of existing) {
    if (removedStarterSlugs.includes(post.slug)) {
      await db.deletePost(post.id);
      console.log(`Removed starter article: ${post.slug}`);
    }
  }

  // Article 1 fix (18 Dec 2026): cover image + short FAQ section.
  const art1 = await db.getPostBySlug('business-not-showing-on-google-maps');
  if (art1 && !art1.cover_image) {
    const faqs = [
      ['How long does Google Business Profile verification take in India?',
       'Review can take up to five business days, sometimes longer. Video is the method most Indian businesses get. Show the name board, the street outside, and proof you can enter the premises, in one continuous recording.'],
      ['My profile was verified, then disappeared. Why?',
       'Usually a suspension after an edit, a duplicate profile, or a keyword-stuffed name. Sign in as the manager and read the notice first. It tells you which one it is.'],
      ['Can I pay Google to rank first on Maps?',
       'No. Google says there is no way to pay for a better local ranking. Ads can appear above map results, labelled as ads, but they do not move the free ranking.'],
      ['Should I create a new profile if the old one is suspended?',
       'No. Google asks owners not to, and duplicates stop showing. Fix the violation and appeal with documents such as registration or a utility bill.'],
      ['Why do competitors with fewer reviews rank above me?',
       'Distance and category match often explain it. A closer business, or one whose primary category exactly matches the search, can outrank a better-reviewed one.'],
      ['Does my website affect Maps ranking?',
       'Yes. Google reads your site to understand what you do and where. Services and area in plain text help. A different phone number from the profile hurts.'],
    ];
    const blocks = (art1.blocks || []).filter((b) => b.type !== 'faq');
    const cut = blocks.findIndex((b) => b.type === 'heading' && /questions owners ask/i.test(b.text));
    const head = cut >= 0 ? blocks.slice(0, cut) : blocks;
    const tail = blocks.filter((b) => b.type === 'paragraph' && /^Sources checked/.test(b.text));
    const kept = head.filter((b) => !tail.includes(b));
    kept.push({ type: 'heading', text: 'FAQs' });
    for (const [q, a] of faqs) kept.push({ type: 'faq', text: q, caption: a });
    kept.push(...tail);
    await db.updatePost(art1.id, { cover_image: '/images/business-not-showing-on-google-maps.webp', blocks: kept });
    console.log('Article 1 cover + FAQs added');
  }
  // Optional first admin from environment
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    const users = await db.listUsers();
    if (!users.some((u) => u.email === process.env.ADMIN_EMAIL.toLowerCase())) {
      await db.createUser({
        name: process.env.ADMIN_NAME || 'Admin',
        email: process.env.ADMIN_EMAIL.toLowerCase(),
        password_hash: hashPassword(process.env.ADMIN_PASSWORD),
        role: 'admin',
      });
      console.log('Created first admin from ADMIN_EMAIL.');
    }
  }
}

const rowPost = (r) => r && ({
  id: r.id, slug: r.slug, title: r.title, excerpt: r.excerpt, category: r.category,
  tags: r.tags || [], cover_image: r.cover_image, blocks: r.blocks || [], status: r.status,
  author_id: r.author_id, author_name: r.author_name, seo_title: r.seo_title,
  seo_description: r.seo_description,
  published_at: r.published_at ? new Date(r.published_at).toISOString() : null,
  created_at: r.created_at ? new Date(r.created_at).toISOString() : null,
  updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null,
});

const db = {
  async listUsers() {
    if (pool) return (await pool.query('SELECT id,name,email,role,created_at FROM users ORDER BY created_at')).rows;
    return loadLocal().users.map(({ password_hash, ...u }) => u);
  },
  async getUserByEmail(email) {
    if (pool) return (await pool.query('SELECT * FROM users WHERE email=$1', [email])).rows[0] || null;
    return loadLocal().users.find((u) => u.email === email) || null;
  },
  async getUserById(id) {
    if (pool) return (await pool.query('SELECT * FROM users WHERE id=$1', [id])).rows[0] || null;
    return loadLocal().users.find((u) => u.id === id) || null;
  },
  async createUser({ name, email, password_hash, role }) {
    const user = { id: crypto.randomUUID(), name, email, password_hash, role, created_at: nowISO() };
    if (pool) {
      await pool.query('INSERT INTO users (id,name,email,password_hash,role) VALUES ($1,$2,$3,$4,$5)',
        [user.id, name, email, password_hash, role]);
    } else { loadLocal().users.push(user); saveLocal(); }
    return user;
  },
  async updateUser(id, fields) {
    if (pool) {
      const keys = Object.keys(fields);
      await pool.query(`UPDATE users SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')} WHERE id=$1`,
        [id, ...keys.map((k) => fields[k])]);
    } else {
      const u = loadLocal().users.find((x) => x.id === id);
      if (u) Object.assign(u, fields);
      saveLocal();
    }
  },
  async deleteUser(id) {
    if (pool) await pool.query('DELETE FROM users WHERE id=$1', [id]);
    else { const d = loadLocal(); d.users = d.users.filter((u) => u.id !== id); saveLocal(); }
  },
  async listPosts({ includeAll = false } = {}) {
    if (pool) {
      const q = includeAll
        ? 'SELECT * FROM posts ORDER BY created_at DESC'
        : "SELECT * FROM posts WHERE status='published' ORDER BY published_at DESC NULLS LAST, created_at DESC";
      return (await pool.query(q)).rows.map(rowPost);
    }
    const posts = [...loadLocal().posts].sort((a, b2) => String(b2.published_at || b2.created_at).localeCompare(String(a.published_at || a.created_at)));
    return includeAll ? posts : posts.filter((p) => p.status === 'published');
  },
  async getPostBySlug(slug) {
    if (pool) return rowPost((await pool.query('SELECT * FROM posts WHERE slug=$1', [slug])).rows[0]);
    return loadLocal().posts.find((p) => p.slug === slug) || null;
  },
  async getPostById(id) {
    if (pool) return rowPost((await pool.query('SELECT * FROM posts WHERE id=$1', [id])).rows[0]);
    return loadLocal().posts.find((p) => p.id === id) || null;
  },
  async createPost(post) {
    const full = { id: crypto.randomUUID(), created_at: nowISO(), updated_at: nowISO(), ...post };
    if (pool) {
      await pool.query(
        `INSERT INTO posts (id,slug,title,excerpt,category,tags,cover_image,blocks,status,author_id,author_name,seo_title,seo_description,published_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
        [full.id, full.slug, full.title, full.excerpt, full.category, JSON.stringify(full.tags || []),
         full.cover_image || '', JSON.stringify(full.blocks || []), full.status, full.author_id || '',
         full.author_name || '', full.seo_title || '', full.seo_description || '', full.published_at || null]);
    } else { loadLocal().posts.push(full); saveLocal(); }
    return full;
  },
  async updatePost(id, fields) {
    const cleanFields = { ...fields, updated_at: nowISO() };
    if (pool) {
      const cols = ['slug', 'title', 'excerpt', 'category', 'tags', 'cover_image', 'blocks', 'status',
        'author_name', 'seo_title', 'seo_description', 'published_at'];
      const keys = cols.filter((k) => k in cleanFields);
      if (keys.length) {
        await pool.query(
          `UPDATE posts SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')}, updated_at=now() WHERE id=$1`,
          [id, ...keys.map((k) => (k === 'tags' || k === 'blocks') ? JSON.stringify(cleanFields[k]) : cleanFields[k])]);
      }
    } else {
      const p = loadLocal().posts.find((x) => x.id === id);
      if (p) Object.assign(p, cleanFields);
      saveLocal();
    }
    return db.getPostById(id);
  },
  async deletePost(id) {
    if (pool) await pool.query('DELETE FROM posts WHERE id=$1', [id]);
    else { const d = loadLocal(); d.posts = d.posts.filter((p) => p.id !== id); saveLocal(); }
  },
  async saveLead(lead) {
    const full = { id: crypto.randomUUID(), created_at: nowISO(), ...lead };
    if (pool) {
      await pool.query('INSERT INTO leads (id,name,email,phone,service,budget,message,source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [full.id, lead.name, lead.email, lead.phone, lead.service, lead.budget, lead.message, lead.source]);
    } else { loadLocal().leads.push(full); saveLocal(); }
    return full;
  },
  async listLeads() {
    if (pool) return (await pool.query('SELECT * FROM leads ORDER BY created_at DESC LIMIT 500')).rows;
    return [...loadLocal().leads].reverse();
  },
  async saveNewsletter(email) {
    if (pool) {
      await pool.query('INSERT INTO newsletter (id,email) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING',
        [crypto.randomUUID(), email]);
    } else {
      const d = loadLocal();
      if (!d.newsletter.some((n) => n.email === email)) {
        d.newsletter.push({ id: crypto.randomUUID(), email, created_at: nowISO() });
        saveLocal();
      }
    }
  },
  async listNewsletter() {
    if (pool) return (await pool.query('SELECT * FROM newsletter ORDER BY created_at DESC LIMIT 2000')).rows;
    return [...loadLocal().newsletter].reverse();
  },
  async getSettings() {
    if (pool) {
      const row = (await pool.query("SELECT value FROM settings WHERE key='site'")).rows[0];
      return row ? row.value : structuredClone(DEFAULT_SETTINGS);
    }
    return loadLocal().settings;
  },
  async saveSettings(settings) {
    if (pool) {
      await pool.query(`INSERT INTO settings (key,value) VALUES ('site',$1)
        ON CONFLICT (key) DO UPDATE SET value=$1`, [JSON.stringify(settings)]);
    } else { loadLocal().settings = settings; saveLocal(); }
  },
};

/* ================= auth & permissions ================= */
async function currentUser(req) {
  const uid = readSession(req);
  if (!uid) return null;
  const user = await db.getUserById(uid);
  if (!user) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
function requireRole(...roles) {
  return async (req, res, next) => {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ ok: false, error: 'Please log in.' });
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ ok: false, error: 'Your role does not allow this.' });
    }
    req.user = user;
    next();
  };
}
const canPublish = (user) => ['admin', 'editor'].includes(user.role);

// Rate limit for public form + login attempts
const hits = new Map();
function rateLimit(max = 10) {
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.path}:${req.ip || 'unknown'}`;
    const recent = (hits.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
    if (recent.length >= max) {
      return res.status(429).json({ ok: false, error: 'Too many attempts. Please try again in a few minutes.' });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

app.post('/api/auth/setup', rateLimit(5), async (req, res) => {
  try {
    const users = await db.listUsers();
    if (users.length > 0) return res.status(400).json({ ok: false, error: 'Setup is already done. Please log in.' });
    const { name, email, password, setupKey } = req.body || {};
    if (ADMIN_TOKEN && setupKey !== ADMIN_TOKEN) {
      return res.status(403).json({ ok: false, error: 'Wrong setup key. Use the ADMIN_TOKEN value from your hosting settings.' });
    }
    if (clean(name).length < 2 || !isEmail(clean(email).toLowerCase()) || String(password || '').length < 8) {
      return res.status(400).json({ ok: false, error: 'Enter your name, a valid email and a password of at least 8 characters.' });
    }
    const user = await db.createUser({
      name: clean(name, 120), email: clean(email, 160).toLowerCase(),
      password_hash: hashPassword(String(password)), role: 'admin',
    });
    setSessionCookie(req, res, user.id);
    res.status(201).json({ ok: true, user: { id: user.id, name: user.name, email: user.email, role: 'admin' } });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: 'Setup failed.' }); }
});

app.post('/api/auth/login', rateLimit(10), async (req, res) => {
  try {
    const email = clean((req.body || {}).email, 160).toLowerCase();
    const password = String((req.body || {}).password || '');
    const user = await db.getUserByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return res.status(401).json({ ok: false, error: 'Wrong email or password.' });
    }
    setSessionCookie(req, res, user.id);
    res.json({ ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  } catch (err) { console.error(err); res.status(500).json({ ok: false, error: 'Login failed.' }); }
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', 'digi_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
  res.json({ ok: true });
});

app.get('/api/auth/me', async (req, res) => {
  const user = await currentUser(req);
  const users = await db.listUsers();
  res.json({ ok: true, user, needsSetup: users.length === 0 });
});

app.post('/api/auth/change-password', requireRole(), async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (String(newPassword || '').length < 8) {
    return res.status(400).json({ ok: false, error: 'New password must be at least 8 characters.' });
  }
  const user = await db.getUserById(req.user.id);
  if (!verifyPassword(String(currentPassword || ''), user.password_hash)) {
    return res.status(401).json({ ok: false, error: 'Current password is wrong.' });
  }
  await db.updateUser(req.user.id, { password_hash: hashPassword(String(newPassword)) });
  res.json({ ok: true, message: 'Password changed.' });
});

/* ================= public API ================= */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'digiirada', storage: pool ? 'postgres' : 'local-file', time: nowISO() });
});

app.post('/api/leads', rateLimit(10), async (req, res) => {
  try {
    const body = req.body || {};
    if (clean(body.company)) return res.json({ ok: true }); // honeypot
    const lead = {
      name: clean(body.name, 120), email: clean(body.email, 160).toLowerCase(),
      phone: clean(body.phone, 30), service: clean(body.service, 80),
      budget: clean(body.budget, 80), message: clean(body.message, 2000),
      source: clean(body.source, 60) || 'website',
    };
    if (lead.name.length < 2) return res.status(400).json({ ok: false, error: 'Please enter your name.' });
    if (!isEmail(lead.email)) return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    if (lead.message.length < 5) return res.status(400).json({ ok: false, error: 'Tell us a little about your goal.' });
    const saved = await db.saveLead(lead);
    res.status(201).json({ ok: true, id: saved.id, message: 'Thanks! Digiirada will reply within 1 working day.' });
  } catch (err) {
    console.error('Lead error:', err.message);
    res.status(500).json({ ok: false, error: 'Something went wrong. Please DM us on Instagram @digiirada.' });
  }
});

app.post('/api/newsletter', rateLimit(10), async (req, res) => {
  try {
    const email = clean((req.body || {}).email, 160).toLowerCase();
    if (!isEmail(email)) return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
    await db.saveNewsletter(email);
    // Forward to the connected email-marketing tool, if configured
    try {
      const settings = await db.getSettings();
      const em = settings.plugins?.emailMarketing;
      if (em?.enabled && em.webhookUrl && /^https:\/\//.test(em.webhookUrl)) {
        fetch(em.webhookUrl, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, source: 'digiirada-website', subscribed_at: nowISO() }),
        }).catch(() => {});
      }
    } catch { /* subscriber is saved locally either way */ }
    res.status(201).json({ ok: true, message: 'You are in. One practical marketing tip, every week.' });
  } catch (err) {
    console.error('Newsletter error:', err.message);
    res.status(500).json({ ok: false, error: 'Something went wrong. Please try again.' });
  }
});

const publicPost = (p) => ({
  slug: p.slug, title: p.title, excerpt: p.excerpt, category: p.category, tags: p.tags,
  cover_image: p.cover_image, author_name: p.author_name, published_at: p.published_at,
});

app.get('/api/posts', async (req, res) => {
  const posts = await db.listPosts();
  res.json({ ok: true, posts: posts.map(publicPost) });
});

// Only safe, public integration IDs leave the server (never webhooks/secrets)
app.get('/api/public-config', async (req, res) => {
  const s = await db.getSettings();
  const p = s.plugins || {};
  res.json({
    ok: true,
    plugins: {
      analytics: { measurementId: (p.analytics?.enabled && p.analytics.measurementId) || 'G-YCXWQ1YY47' }, // Digiirada GA4 default; Admin Plugins can override
      metaPixel: p.metaPixel?.enabled ? { pixelId: p.metaPixel.pixelId } : null,
      googleAds: p.googleAds?.enabled ? { conversionId: p.googleAds.conversionId, conversionLabel: p.googleAds.conversionLabel } : null,
      adsense: p.adsense?.enabled ? { publisherId: p.adsense.publisherId, slotId: p.adsense.slotId } : null,
      whatsapp: p.whatsapp?.enabled ? { number: p.whatsapp.number, message: p.whatsapp.message } : null,
      cookieBanner: p.cookieBanner?.enabled ? { text: p.cookieBanner.text } : null,
    },
  });
});

/* ================= admin API: posts ================= */
function sanitizeBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  const allowed = ['heading', 'paragraph', 'image', 'list', 'quote', 'divider', 'button', 'table', 'faq'];
  return blocks.slice(0, 200)
    .filter((b) => b && allowed.includes(b.type))
    .map((b) => ({
      type: b.type,
      text: clean(b.text, 5000),
      url: /^https?:\/\//.test(clean(b.url, 500)) || clean(b.url, 500).startsWith('/') ? clean(b.url, 500) : '',
      caption: clean(b.caption, 300),
    }));
}
async function uniqueSlug(base, excludeId = null) {
  let slug = slugify(base);
  let n = 2;
  for (;;) {
    const found = await db.getPostBySlug(slug);
    if (!found || found.id === excludeId) return slug;
    slug = `${slugify(base)}-${n++}`;
  }
}
function postFields(body, user, existing = null) {
  let status = ['draft', 'pending', 'published'].includes(body.status) ? body.status : (existing?.status || 'draft');
  if (!canPublish(user) && status === 'published') status = 'pending'; // authors submit for review
  return {
    title: clean(body.title, 200),
    excerpt: clean(body.excerpt, 400),
    category: clean(body.category, 80) || 'Digital Marketing',
    tags: Array.isArray(body.tags) ? body.tags.map((t) => clean(t, 40)).filter(Boolean).slice(0, 10)
      : clean(body.tags, 200).split(',').map((t) => t.trim()).filter(Boolean).slice(0, 10),
    cover_image: /^https?:\/\//.test(clean(body.cover_image, 500)) ? clean(body.cover_image, 500) : '',
    blocks: sanitizeBlocks(body.blocks),
    status,
    seo_title: clean(body.seo_title, 200),
    seo_description: clean(body.seo_description, 300),
    published_at: status === 'published' ? (existing?.published_at || nowISO()) : (existing?.published_at || null),
  };
}

app.get('/api/admin/posts', requireRole(), async (req, res) => {
  let posts = await db.listPosts({ includeAll: true });
  if (req.user.role === 'author') posts = posts.filter((p) => p.author_id === req.user.id);
  res.json({ ok: true, posts });
});

app.post('/api/admin/posts', requireRole(), async (req, res) => {
  const fields = postFields(req.body || {}, req.user);
  if (fields.title.length < 3) return res.status(400).json({ ok: false, error: 'Give the post a title.' });
  const post = await db.createPost({
    ...fields,
    slug: await uniqueSlug(req.body.slug || fields.title),
    author_id: req.user.id, author_name: req.user.name,
  });
  res.status(201).json({ ok: true, post });
});

app.put('/api/admin/posts/:id', requireRole(), async (req, res) => {
  const existing = await db.getPostById(req.params.id);
  if (!existing) return res.status(404).json({ ok: false, error: 'Post not found.' });
  if (req.user.role === 'author' && existing.author_id !== req.user.id) {
    return res.status(403).json({ ok: false, error: 'You can only edit your own posts.' });
  }
  const fields = postFields(req.body || {}, req.user, existing);
  if (fields.title.length < 3) return res.status(400).json({ ok: false, error: 'Give the post a title.' });
  if (req.body.slug && slugify(req.body.slug) !== existing.slug) {
    fields.slug = await uniqueSlug(req.body.slug, existing.id);
  }
  const post = await db.updatePost(existing.id, fields);
  res.json({ ok: true, post });
});

app.delete('/api/admin/posts/:id', requireRole('admin', 'editor'), async (req, res) => {
  await db.deletePost(req.params.id);
  res.json({ ok: true });
});

/* ================= admin API: users ================= */
app.get('/api/admin/users', requireRole('admin'), async (req, res) => {
  res.json({ ok: true, users: await db.listUsers() });
});

app.post('/api/admin/users', requireRole('admin'), async (req, res) => {
  const { name, email, role } = req.body || {};
  const cleanEmail = clean(email, 160).toLowerCase();
  if (clean(name).length < 2 || !isEmail(cleanEmail)) {
    return res.status(400).json({ ok: false, error: 'Enter a name and valid email.' });
  }
  if (await db.getUserByEmail(cleanEmail)) {
    return res.status(400).json({ ok: false, error: 'That email already has an account.' });
  }
  const tempPassword = crypto.randomBytes(6).toString('base64url');
  const user = await db.createUser({
    name: clean(name, 120), email: cleanEmail,
    password_hash: hashPassword(tempPassword),
    role: ['admin', 'editor', 'author'].includes(role) ? role : 'author',
  });
  res.status(201).json({
    ok: true,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
    tempPassword,
    message: 'Share this temporary password with them privately. They can change it after logging in.',
  });
});

app.put('/api/admin/users/:id', requireRole('admin'), async (req, res) => {
  const role = ['admin', 'editor', 'author'].includes(req.body.role) ? req.body.role : null;
  if (!role) return res.status(400).json({ ok: false, error: 'Choose a valid role.' });
  if (req.params.id === req.user.id && role !== 'admin') {
    return res.status(400).json({ ok: false, error: 'You cannot remove your own admin role.' });
  }
  await db.updateUser(req.params.id, { role });
  res.json({ ok: true });
});

app.delete('/api/admin/users/:id', requireRole('admin'), async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ ok: false, error: 'You cannot delete yourself.' });
  await db.deleteUser(req.params.id);
  res.json({ ok: true });
});

/* ================= admin API: leads, subscribers, plugins ================= */
app.get('/api/admin/leads', requireRole('admin', 'editor'), async (req, res) => {
  res.json({ ok: true, leads: await db.listLeads() });
});
app.get('/api/admin/subscribers', requireRole('admin', 'editor'), async (req, res) => {
  res.json({ ok: true, subscribers: await db.listNewsletter() });
});
app.get('/api/admin/subscribers.csv', requireRole('admin', 'editor'), async (req, res) => {
  const rows = await db.listNewsletter();
  const csv = 'email,subscribed_at\n' + rows.map((r) =>
    `"${String(r.email).replace(/"/g, '""')}","${r.created_at ? new Date(r.created_at).toISOString() : ''}"`).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="digiirada-subscribers.csv"');
  res.send(csv);
});

// Legacy token access to leads (kept from v1)
app.get('/api/leads', async (req, res) => {
  if (!ADMIN_TOKEN || req.get('x-admin-token') !== ADMIN_TOKEN) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }
  res.json({ ok: true, leads: await db.listLeads() });
});

app.get('/api/admin/settings', requireRole('admin'), async (req, res) => {
  res.json({ ok: true, settings: await db.getSettings() });
});

app.put('/api/admin/settings', requireRole('admin'), async (req, res) => {
  const incoming = (req.body || {}).plugins || {};
  const current = await db.getSettings();
  const p = current.plugins;
  const bool = (v) => v === true;
  const idOk = (v, re) => (re.test(clean(v, 80)) ? clean(v, 80) : '');
  p.analytics = { enabled: bool(incoming.analytics?.enabled), measurementId: idOk(incoming.analytics?.measurementId, /^G-[A-Z0-9]{4,20}$/i) };
  p.metaPixel = { enabled: bool(incoming.metaPixel?.enabled), pixelId: idOk(incoming.metaPixel?.pixelId, /^\d{5,20}$/) };
  p.googleAds = {
    enabled: bool(incoming.googleAds?.enabled),
    conversionId: idOk(incoming.googleAds?.conversionId, /^AW-\d{5,15}$/i),
    conversionLabel: idOk(incoming.googleAds?.conversionLabel, /^[A-Za-z0-9_-]{3,40}$/),
  };
  p.adsense = {
    enabled: bool(incoming.adsense?.enabled),
    publisherId: idOk(incoming.adsense?.publisherId, /^ca-pub-\d{10,20}$/i),
    slotId: idOk(incoming.adsense?.slotId, /^\d{5,20}$/),
  };
  p.emailMarketing = {
    enabled: bool(incoming.emailMarketing?.enabled),
    provider: clean(incoming.emailMarketing?.provider, 60),
    webhookUrl: /^https:\/\//.test(clean(incoming.emailMarketing?.webhookUrl, 500)) ? clean(incoming.emailMarketing.webhookUrl, 500) : '',
  };
  p.whatsapp = {
    enabled: bool(incoming.whatsapp?.enabled),
    number: clean(incoming.whatsapp?.number, 20).replace(/[^\d]/g, ''),
    message: clean(incoming.whatsapp?.message, 200),
  };
  p.cookieBanner = { enabled: bool(incoming.cookieBanner?.enabled), text: clean(incoming.cookieBanner?.text, 300) };
  p.searchConsole = { enabled: bool(incoming.searchConsole?.enabled), verification: idOk(incoming.searchConsole?.verification, /^[A-Za-z0-9_-]{10,80}$/) };
  p.customCode = {
    enabled: bool(incoming.customCode?.enabled),
    head: String(incoming.customCode?.head || '').slice(0, 5000),
    body: String(incoming.customCode?.body || '').slice(0, 5000),
  };
  await db.saveSettings(current);
  res.json({ ok: true, settings: current, message: 'Plugins & integrations saved. They are live on the website now.' });
});

/* ================= server-rendered blog (SEO-friendly) ================= */
function inline(text) {
  return esc(text).replace(/\[([^\]]+)\]\((\/[^\)\s]*|https:\/\/[^\s\)]+)\)/g, '<a href="$2">$1</a>');
}
function renderBlocks(blocks) {
  return (blocks || []).map((b) => {
    switch (b.type) {
      case 'heading': return `<h2>${esc(b.text)}</h2>`;
      case 'paragraph': return `<p>${inline(b.text).replace(/\n/g, '<br>')}</p>`;
      case 'quote': return `<blockquote>${esc(b.text)}</blockquote>`;
      case 'divider': return '<hr>';
      case 'faq': return `<details class="faq-item"><summary>${esc(b.text)}</summary><p>${inline(b.caption)}</p></details>`;
      case 'table': {
        const rows = String(b.text).split('\n').filter(Boolean)
          .map((r) => r.split('|').map((c) => c.trim()).filter(Boolean));
        if (!rows.length) return '';
        const head = `<tr>${rows[0].map((c) => `<th>${inline(c)}</th>`).join('')}</tr>`;
        const rest = rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('');
        return `<div class="table-wrap"><table><thead>${head}</thead><tbody>${rest}</tbody></table></div>`;
      }
      case 'list': return `<ul>${String(b.text).split('\n').filter(Boolean).map((i) => `<li>${inline(i)}</li>`).join('')}</ul>`;
      case 'image': return b.url ? `<figure><img src="${esc(b.url)}" alt="${esc(b.caption || b.text)}" loading="lazy">${b.caption ? `<figcaption>${esc(b.caption)}</figcaption>` : ''}</figure>` : '';
      case 'button': return b.url ? `<p><a class="btn" href="${esc(b.url)}">${esc(b.text || 'Learn more')}</a></p>` : '';
      default: return '';
    }
  }).join('\n');
}

function pageShell({ title, description, canonical, body, extraHead = '' }) {
  return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/blog.css">
${extraHead}
</head><body>
<header class="nav">
  <a class="logo" href="/"><img class="logo-mark-img" src="/logo-mark.png" alt="Digiirada logo"><span class="logo-word">Digi irada</span></a>
  <nav class="blog-nav">
    <a href="/#services">Services</a><a href="/#industries">Industries</a>
    <a href="/blog">Blog</a><a href="/#about">About</a>
    <a class="btn btn-small" href="/#contact">Free Audit</a>
  </nav>
</header>
<main class="blog-main">${body}</main>
<footer>
  <a class="logo" href="/"><img class="logo-full" src="/logo.png" alt="Digiirada logo"></a>
  <p>Result-focused SEO, Google Ads and Meta Ads management for local businesses across Delhi NCR.</p>
  <p><a href="/#services">Services</a> · <a href="/blog">Blog</a> · <a href="/#contact">Free Audit</a> · <a href="https://www.instagram.com/digiirada/" target="_blank" rel="noopener">Instagram</a></p>
  <small>© ${new Date().getFullYear()} Digiirada. All rights reserved.</small>
</footer>
<script src="/plugins.js" defer></script>
</body></html>`;
}

const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

app.get('/blog', async (req, res) => {
  const posts = await db.listPosts();
  const cards = posts.map((p) => `
    <article class="post-card">
      ${p.cover_image ? `<img src="${esc(p.cover_image)}" alt="" loading="lazy">` : ''}
      <p class="post-meta">${esc(p.category)} · ${fmtDate(p.published_at)}${p.author_name ? ` · ${esc(p.author_name)}` : ''}</p>
      <h2><a href="/blog/${esc(p.slug)}">${esc(p.title)}</a></h2>
      <p>${esc(p.excerpt)}</p>
      <a class="read-more" href="/blog/${esc(p.slug)}">Read article →</a>
    </article>`).join('');
  res.send(pageShell({
    title: 'Digital Marketing Blog — Digiirada, Delhi NCR',
    description: 'Practical SEO, Google Ads, Meta Ads and local marketing guides for Indian businesses, from Digiirada.',
    canonical: `${SITE_URL}/blog`,
    body: `<p class="eyebrow">Digiirada Blog</p><h1 class="blog-h1">Learn marketing that brings customers.</h1>
      <p class="lead">Practical guides on SEO, Google Ads, Meta Ads and local growth — written for business owners, not marketers.</p>
      <div class="post-grid">${cards || '<p>No posts yet. Check back soon.</p>'}</div>`,
  }));
});

app.get('/blog/:slug', async (req, res) => {
  const post = await db.getPostBySlug(req.params.slug);
  if (!post || post.status !== 'published') {
    return res.status(404).send(pageShell({
      title: 'Post not found — Digiirada Blog', description: 'This article could not be found.',
      canonical: `${SITE_URL}/blog`,
      body: '<h1 class="blog-h1">Article not found</h1><p class="lead">It may have moved. <a href="/blog">Browse all articles →</a></p>',
    }));
  }
  const settings = await db.getSettings();
  const ads = settings.plugins?.adsense;
  const adSlot = ads?.enabled && ads.publisherId && ads.slotId
    ? `<div class="ad-slot"><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(ads.publisherId)}" data-ad-slot="${esc(ads.slotId)}" data-ad-format="auto" data-full-width-responsive="true"></ins></div>`
    : '';
  const schema = {
    '@context': 'https://schema.org', '@type': 'BlogPosting',
    headline: post.title, description: post.excerpt,
    author: { '@type': 'Person', name: post.author_name || 'Digiirada' },
    publisher: { '@type': 'Organization', name: 'Digiirada' },
    datePublished: post.published_at, mainEntityOfPage: `${SITE_URL}/blog/${post.slug}`,
  };
  const faqs = (post.blocks || []).filter((b) => b.type === 'faq');
  const faqSchema = faqs.length ? {
    '@context': 'https://schema.org', '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.text,
      acceptedAnswer: { '@type': 'Answer', text: f.caption } })),
  } : null;
  res.send(pageShell({
    title: post.seo_title || `${post.title} — Digiirada`,
    description: post.seo_description || post.excerpt,
    canonical: `${SITE_URL}/blog/${post.slug}`,
    extraHead: `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` + (faqSchema ? `<script type="application/ld+json">${JSON.stringify(faqSchema).replace(/</g, '\\u003c')}</script>` : ''),
    body: `
      <p class="post-meta"><a href="/blog">← All articles</a> · ${esc(post.category)} · ${fmtDate(post.published_at)}${post.author_name ? ` · By ${esc(post.author_name)}` : ''}</p>
      <h1 class="blog-h1">${esc(post.title)}</h1>
      <p class="lead">${esc(post.excerpt)}</p>
      ${post.cover_image ? `<img class="post-cover" src="${esc(post.cover_image)}" alt="">` : ''}
      ${adSlot}
      <article class="post-body">${renderBlocks(post.blocks)}</article>
      ${adSlot}
      ${post.tags?.length ? `<p class="post-tags">${post.tags.map((t) => `<span>#${esc(t)}</span>`).join(' ')}</p>` : ''}
      <div class="post-cta">
        <h2>Want this done for your business?</h2>
        <p>Get a free audit of your website, ads and Google presence — with honest next steps.</p>
        <a class="btn" href="/#contact">Get my free audit →</a>
      </div>`,
  }));
});

app.get('/services/:slug', (req, res) => {
  const page = services[req.params.slug];
  if (!page) return res.status(404).send(pageShell({
    title: 'Service not found — Digiirada', description: 'This service page could not be found.',
    canonical: `${SITE_URL}/`, body: '<h1 class="blog-h1">Page not found</h1><p class="lead"><a href="/">Back to homepage</a></p>',
  }));
  const schema = {
    '@context': 'https://schema.org', '@type': 'Service',
    name: page.h1, description: page.description,
    provider: { '@type': 'Organization', name: 'Digiirada', url: SITE_URL },
    areaServed: 'Delhi NCR, India',
  };
  res.send(pageShell({
    title: page.title, description: page.description,
    canonical: `${SITE_URL}/services/${req.params.slug}`,
    extraHead: `<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>` + (faqSchema ? `<script type="application/ld+json">${JSON.stringify(faqSchema).replace(/</g, '\\u003c')}</script>` : ''),
    body: `<p class="eyebrow">Digiirada Services</p><h1 class="blog-h1">${esc(page.h1)}</h1><article class="post-body">${page.body}</article>`,
  }));
});


app.get('/about/*', (req, res) => res.status(404).send(pageShell({
  title: 'Page not found — Digiirada', description: 'This page could not be found.',
  canonical: `${SITE_URL}/`, body: '<h1 class="blog-h1">Page not found</h1><p class="lead"><a href="/">Back to homepage</a></p>',
})));

app.get('/images/:name', (req, res) => {
  const data = require('./image-data')[req.params.name];
  if (!data) return res.status(404).send('Not found');
  res.type('image/webp').set('Cache-Control', 'public, max-age=31536000, immutable')
    .send(Buffer.from(data, 'base64'));
});

app.get('/sitemap.xml', async (req, res) => {
  const posts = await db.listPosts();
  const urls = [`${SITE_URL}/`, `${SITE_URL}/blog`, ...Object.keys(services).map((slug) => `${SITE_URL}/services/${slug}`),
    ...posts.map((p) => `${SITE_URL}/blog/${p.slug}`)];
  res.setHeader('Content-Type', 'application/xml');
  res.send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${
    urls.map((u) => `  <url><loc>${esc(u)}</loc><changefreq>weekly</changefreq></url>`).join('\n')}\n</urlset>`);
});

/* ================= logo assets (owner-supplied) ================= */
app.get('/logo.png', (req, res) => { res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=604800'); res.send(logoData.logo); });
app.get('/logo-mark.png', (req, res) => { res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=604800'); res.send(logoData.mark); });
app.get('/favicon.png', (req, res) => { res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'public, max-age=604800'); res.send(logoData.favicon); });
app.get('/favicon.ico', (req, res) => { res.setHeader('Content-Type', 'image/png'); res.send(logoData.favicon); });

/* ================= static frontend + admin ================= */
// Homepage is served with Search Console verification + custom code injected
// server-side, so Google can verify ownership from the raw HTML.
app.get('/', async (req, res) => {
  try {
    let html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
    const settings = await db.getSettings();
    const plugins = settings.plugins || {};
    let headExtra = '';
    if (plugins.searchConsole?.enabled && plugins.searchConsole.verification) {
      headExtra += `<meta name="google-site-verification" content="${esc(plugins.searchConsole.verification)}">\n`;
    }
    if (plugins.customCode?.enabled && plugins.customCode.head) headExtra += plugins.customCode.head + '\n';
    if (headExtra) html = html.replace('</head>', headExtra + '</head>');
    if (plugins.customCode?.enabled && plugins.customCode.body) {
      html = html.replace('</body>', plugins.customCode.body + '\n</body>');
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.send(html);
  } catch (err) {
    console.error('Homepage error:', err.message);
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
});
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '7d' : 0,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
  },
}));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ ok: false, error: 'Not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

initDb()
  .then(() => app.listen(PORT, () => {
    console.log(`Digiirada website running on http://localhost:${PORT} (storage: ${pool ? 'postgres' : 'local-file'})`);
    console.log(`Admin panel: http://localhost:${PORT}/admin`);
  }))
  .catch((err) => { console.error('Failed to start:', err); process.exit(1); });
