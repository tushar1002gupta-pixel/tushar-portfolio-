// Digiirada Admin — dashboard, block editor, users, plugins
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let me = null;
let needsSetup = false;

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ok === false) throw new Error(data.error || 'Something went wrong.');
  return data;
}
function setMsg(form, text, ok = true) {
  const msg = $('.form-msg', form);
  if (msg) { msg.className = 'form-msg ' + (ok ? 'ok' : 'err'); msg.textContent = text; }
}

/* ---------- auth ---------- */
async function init() {
  const data = await api('/api/auth/me');
  me = data.user; needsSetup = data.needsSetup;
  if (me) showApp(); else showAuth();
}
function showAuth() {
  $('#authView').hidden = false; $('#appView').hidden = true; $('#userBar').hidden = true;
  $('#authTitle').textContent = needsSetup ? 'Create your admin account' : 'Log in';
  $('#authHint').textContent = needsSetup
    ? 'First-time setup: this account becomes the website owner (Admin).'
    : 'Log in to write posts, see leads and manage the website.';
  $('#nameField').hidden = !needsSetup;
  $('#setupKeyField').hidden = !needsSetup;
  $('#authSubmit').textContent = needsSetup ? 'Create admin account' : 'Log in';
}
$('#authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  try {
    const result = await api(needsSetup ? '/api/auth/setup' : '/api/auth/login', { method: 'POST', body: data });
    me = result.user; needsSetup = false; showApp();
  } catch (err) { setMsg(e.target, err.message, false); }
});
$('#logoutBtn').addEventListener('click', async () => {
  await api('/api/auth/logout', { method: 'POST' });
  me = null; showAuth();
});

/* ---------- app shell ---------- */
function showApp() {
  $('#authView').hidden = true; $('#appView').hidden = false; $('#userBar').hidden = false;
  $('#userInfo').textContent = `${me.name} · ${me.role}`;
  $$('#adminTabs button').forEach((btn) => {
    const roles = btn.dataset.roles;
    btn.hidden = roles ? !roles.split(',').includes(me.role) : false;
  });
  if (me.role === 'author') {
    const pub = $('#statusSelect option[value="published"]');
    if (pub) pub.remove();
    $('#roleHint').textContent = 'You are an Author: write posts and submit them for review. An editor or admin will publish.';
  } else if (me.role === 'editor') {
    $('#roleHint').textContent = 'You are an Editor: you can write and publish any post, and view leads & subscribers.';
  } else {
    $('#roleHint').textContent = 'You are the Admin: full control — posts, users, leads, subscribers, plugins & integrations.';
  }
  switchTab('dashboard');
  loadDashboard();
}
function switchTab(name) {
  $$('#adminTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
  if (name === 'posts') loadPosts();
  if (name === 'leads') loadLeads();
  if (name === 'subscribers') loadSubscribers();
  if (name === 'users') loadUsers();
  if (name === 'plugins') loadPlugins();
  if (name === 'dashboard') loadDashboard();
}
$('#adminTabs').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (btn) switchTab(btn.dataset.tab);
});

async function loadDashboard() {
  try {
    const { posts } = await api('/api/admin/posts');
    const stats = [
      [posts.filter((p) => p.status === 'published').length, 'Published posts'],
      [posts.filter((p) => p.status === 'pending').length, 'Waiting for review'],
      [posts.filter((p) => p.status === 'draft').length, 'Drafts'],
    ];
    if (['admin', 'editor'].includes(me.role)) {
      const { leads } = await api('/api/admin/leads');
      stats.push([leads.length, 'Total leads']);
    }
    $('#statGrid').innerHTML = stats.map(([n, label]) =>
      `<div class="stat"><strong>${n}</strong><span>${label}</span></div>`).join('');
  } catch (err) { $('#statGrid').innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

/* ---------- posts list ---------- */
async function loadPosts() {
  const box = $('#postList');
  box.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const { posts } = await api('/api/admin/posts');
    box.innerHTML = posts.length ? posts.map((p) => `
      <div class="list-item">
        <div>
          <h3>${esc(p.title)} <span class="badge ${esc(p.status)}">${esc(p.status)}</span></h3>
          <p>${esc(p.category)} · by ${esc(p.author_name || '—')} · /blog/${esc(p.slug)}</p>
        </div>
        <div class="row-actions">
          ${p.status === 'published' ? `<a href="/blog/${esc(p.slug)}" target="_blank" rel="noopener">View</a>` : ''}
          <button data-edit="${p.id}">Edit</button>
          ${['admin', 'editor'].includes(me.role) ? `<button class="danger" data-delete="${p.id}">Delete</button>` : ''}
        </div>
      </div>`).join('') : '<p class="muted">No posts yet. Click “New post”.</p>';
    box._posts = posts;
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
$('#postList').addEventListener('click', async (e) => {
  const editId = e.target.dataset?.edit;
  const deleteId = e.target.dataset?.delete;
  if (editId) {
    const post = ($('#postList')._posts || []).find((p) => p.id === editId);
    if (post) openEditor(post);
  }
  if (deleteId && confirm('Delete this post permanently?')) {
    await api(`/api/admin/posts/${deleteId}`, { method: 'DELETE' });
    loadPosts();
  }
});
$('#newPostBtn').addEventListener('click', () => openEditor(null));

/* ---------- block editor ---------- */
const BLOCK_LABELS = { heading: 'Heading', paragraph: 'Paragraph', list: 'List (one item per line)', image: 'Image', quote: 'Quote', button: 'Button', divider: 'Divider' };
function blockEl(block = { type: 'paragraph', text: '' }) {
  const div = document.createElement('div');
  div.className = 'block'; div.dataset.type = block.type;
  let fields = '';
  if (block.type === 'divider') fields = '<p class="muted">— line —</p>';
  else if (block.type === 'image') fields = `
    <label>Image URL<input data-field="url" value="${esc(block.url || '')}" placeholder="https://…"></label>
    <label>Caption<input data-field="caption" value="${esc(block.caption || '')}"></label>`;
  else if (block.type === 'button') fields = `
    <label>Button text<input data-field="text" value="${esc(block.text || '')}" placeholder="Get a free audit"></label>
    <label>Link URL<input data-field="url" value="${esc(block.url || '')}" placeholder="/#contact or https://…"></label>`;
  else if (block.type === 'heading' || block.type === 'quote') fields =
    `<input data-field="text" value="${esc(block.text || '')}" placeholder="${BLOCK_LABELS[block.type]}…">`;
  else fields = `<textarea data-field="text" rows="${block.type === 'list' ? 5 : 4}" placeholder="${block.type === 'list' ? 'One item per line' : 'Write here…'}">${esc(block.text || '')}</textarea>`;
  div.innerHTML = `
    <div class="block-head"><strong>${BLOCK_LABELS[block.type]}</strong>
      <div><button type="button" data-move="-1">↑</button><button type="button" data-move="1">↓</button>
      <button type="button" data-remove>✕</button></div></div>${fields}`;
  div.addEventListener('click', (e) => {
    if (e.target.dataset.remove !== undefined && e.target.hasAttribute('data-remove')) div.remove();
    const move = e.target.dataset?.move;
    if (move === '-1' && div.previousElementSibling) div.parentNode.insertBefore(div, div.previousElementSibling);
    if (move === '1' && div.nextElementSibling) div.parentNode.insertBefore(div.nextElementSibling, div);
  });
  return div;
}
function collectBlocks() {
  return $$('#blocks .block').map((div) => {
    const get = (f) => div.querySelector(`[data-field="${f}"]`)?.value || '';
    return { type: div.dataset.type, text: get('text'), url: get('url'), caption: get('caption') };
  });
}
$$('.add-blocks button').forEach((btn) => btn.addEventListener('click', () => {
  $('#blocks').appendChild(blockEl({ type: btn.dataset.add, text: '' }));
}));

function openEditor(post) {
  switchTab('editor');
  const form = $('#postForm');
  form.reset();
  $('#previewBox').hidden = true;
  setMsg(form, '');
  $('#editorTitle').textContent = post ? 'Edit post' : 'Write a post';
  form.id.value = post?.id || '';
  form.title.value = post?.title || '';
  form.category.value = post?.category || '';
  form.tags.value = (post?.tags || []).join(', ');
  form.excerpt.value = post?.excerpt || '';
  form.cover_image.value = post?.cover_image || '';
  form.seo_title.value = post?.seo_title || '';
  form.seo_description.value = post?.seo_description || '';
  form.slug.value = post?.slug || '';
  form.status.value = post?.status || 'draft';
  const blocksBox = $('#blocks');
  blocksBox.innerHTML = '';
  (post?.blocks?.length ? post.blocks : [{ type: 'paragraph', text: '' }])
    .forEach((b) => blocksBox.appendChild(blockEl(b)));
}

$('#previewBtn').addEventListener('click', () => {
  const form = $('#postForm');
  const html = collectBlocks().map((b) => {
    if (b.type === 'heading') return `<h2>${esc(b.text)}</h2>`;
    if (b.type === 'paragraph') return `<p>${esc(b.text).replace(/\n/g, '<br>')}</p>`;
    if (b.type === 'quote') return `<blockquote>${esc(b.text)}</blockquote>`;
    if (b.type === 'list') return `<ul>${b.text.split('\n').filter(Boolean).map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
    if (b.type === 'image' && b.url) return `<img src="${esc(b.url)}" alt="${esc(b.caption)}">`;
    if (b.type === 'button' && b.url) return `<p><a class="btn" href="${esc(b.url)}">${esc(b.text)}</a></p>`;
    if (b.type === 'divider') return '<hr>';
    return '';
  }).join('');
  const box = $('#previewBox');
  box.innerHTML = `<h2>${esc(form.title.value)}</h2>${html}`;
  box.hidden = false;
  box.scrollIntoView({ behavior: 'smooth' });
});

$('#postForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const data = Object.fromEntries(new FormData(form).entries());
  data.blocks = collectBlocks();
  try {
    const result = data.id
      ? await api(`/api/admin/posts/${data.id}`, { method: 'PUT', body: data })
      : await api('/api/admin/posts', { method: 'POST', body: data });
    form.id.value = result.post.id;
    form.slug.value = result.post.slug;
    const statusText = result.post.status === 'published' ? 'Published! It is live on /blog now.'
      : result.post.status === 'pending' ? 'Submitted for review.'
      : 'Draft saved.';
    setMsg(form, '✓ ' + statusText);
  } catch (err) { setMsg(form, err.message, false); }
});

/* ---------- leads & subscribers ---------- */
async function loadLeads() {
  const box = $('#leadList');
  try {
    const { leads } = await api('/api/admin/leads');
    box.innerHTML = leads.length ? leads.map((l) => `
      <div class="list-item"><div>
        <h3>${esc(l.name)} <span class="badge role">${esc(l.service || 'Enquiry')}</span></h3>
        <p>${esc(l.email)}${l.phone ? ' · ' + esc(l.phone) : ''}${l.budget ? ' · Budget: ' + esc(l.budget) : ''}</p>
        <p>${esc(l.message)}</p>
        <p>${l.created_at ? new Date(l.created_at).toLocaleString('en-IN') : ''}</p>
      </div>
      <div class="row-actions"><a href="mailto:${esc(l.email)}">Reply by email</a></div></div>`).join('')
      : '<p class="muted">No leads yet. Share your free-audit link!</p>';
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
async function loadSubscribers() {
  const box = $('#subscriberList');
  try {
    const { subscribers } = await api('/api/admin/subscribers');
    box.innerHTML = subscribers.length ? subscribers.map((s) => `
      <div class="list-item"><div><h3>${esc(s.email)}</h3>
      <p>${s.created_at ? new Date(s.created_at).toLocaleString('en-IN') : ''}</p></div></div>`).join('')
      : '<p class="muted">No subscribers yet.</p>';
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}

/* ---------- users ---------- */
async function loadUsers() {
  const box = $('#userList');
  try {
    const { users } = await api('/api/admin/users');
    box.innerHTML = users.map((u) => `
      <div class="list-item"><div>
        <h3>${esc(u.name)} <span class="badge role">${esc(u.role)}</span></h3><p>${esc(u.email)}</p></div>
        <div class="row-actions">
          <select data-role-for="${u.id}">
            ${['author', 'editor', 'admin'].map((r) => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}
          </select>
          ${u.id !== me.id ? `<button class="danger" data-delete-user="${u.id}">Remove</button>` : ''}
        </div></div>`).join('');
  } catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
$('#userList').addEventListener('change', async (e) => {
  const id = e.target.dataset?.roleFor;
  if (!id) return;
  try { await api(`/api/admin/users/${id}`, { method: 'PUT', body: { role: e.target.value } }); loadUsers(); }
  catch (err) { alert(err.message); loadUsers(); }
});
$('#userList').addEventListener('click', async (e) => {
  const id = e.target.dataset?.deleteUser;
  if (id && confirm('Remove this user’s access?')) {
    await api(`/api/admin/users/${id}`, { method: 'DELETE' });
    loadUsers();
  }
});
$('#userForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  try {
    const result = await api('/api/admin/users', { method: 'POST', body: data });
    setMsg(e.target, `✓ Access given to ${result.user.email} (${result.user.role}). Temporary password: ${result.tempPassword} — share it privately, they can change it after login at /admin.`);
    e.target.reset();
    loadUsers();
  } catch (err) { setMsg(e.target, err.message, false); }
});

/* ---------- plugins ---------- */
const PLUGIN_DEFS = [
  ['analytics', 'Google Analytics 4', 'See visitors, traffic sources and which pages bring leads.', [['measurementId', 'Measurement ID (G-XXXXXXXXXX)']]],
  ['metaPixel', 'Meta Pixel (Facebook/Instagram Ads)', 'Track visitors and leads for Meta ad campaigns and remarketing.', [['pixelId', 'Pixel ID (numbers only)']]],
  ['googleAds', 'Google Ads Conversion Tracking', 'Count every lead form submission as a Google Ads conversion.', [['conversionId', 'Conversion ID (AW-XXXXXXXXX)'], ['conversionLabel', 'Conversion label']]],
  ['adsense', 'Google AdSense (earn from blog ads)', 'Show ads inside blog articles. Needs an approved AdSense account.', [['publisherId', 'Publisher ID (ca-pub-…)'], ['slotId', 'Ad slot ID']]],
  ['emailMarketing', 'Email Marketing Sync', 'New newsletter subscribers are also sent to your email tool (Mailchimp/Brevo/ConvertKit via webhook/Zapier/Make). Subscribers are always saved here too.', [['provider', 'Tool name (e.g. Brevo)'], ['webhookUrl', 'Webhook URL (https://…)']]],
  ['whatsapp', 'WhatsApp Chat Button', 'Floating WhatsApp button on every page — great for local leads.', [['number', 'WhatsApp number with country code (e.g. 919876543210)'], ['message', 'Pre-filled message']]],
  ['cookieBanner', 'Cookie Banner', 'Simple consent banner for analytics/ads cookies.', [['text', 'Banner text']]],
  ['searchConsole', 'Google Search Console', 'Verify ownership to see search rankings and indexing.', [['verification', 'Verification code (content value)']]],
  ['customCode', 'Custom Code (advanced)', 'Paste any chat widget / tracking snippet. Admin only — only paste code you trust.', [['head', 'Code for <head>', 'textarea'], ['body', 'Code before </body>', 'textarea']]],
];
async function loadPlugins() {
  const form = $('#pluginsForm');
  form.innerHTML = '<p class="muted">Loading…</p>';
  try {
    const { settings } = await api('/api/admin/settings');
    const p = settings.plugins;
    form.innerHTML = PLUGIN_DEFS.map(([key, title, desc, fields]) => `
      <div class="plugin">
        <div class="plugin-head"><h3>${title}</h3>
          <label class="switch"><input type="checkbox" name="${key}.enabled" ${p[key]?.enabled ? 'checked' : ''}> On</label></div>
        <p>${desc}</p>
        <div class="fields">${fields.map(([field, label, kind]) => kind === 'textarea'
          ? `<label>${esc(label)}<textarea name="${key}.${field}" rows="3">${esc(p[key]?.[field] || '')}</textarea></label>`
          : `<label>${esc(label)}<input name="${key}.${field}" value="${esc(p[key]?.[field] || '')}"></label>`).join('')}
        </div>
      </div>`).join('') +
      '<button class="btn" type="submit">Save plugins</button><p class="form-msg" role="status"></p>';
  } catch (err) { form.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
}
$('#pluginsForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = Object.fromEntries(new FormData(e.target).entries());
  const plugins = {};
  PLUGIN_DEFS.forEach(([key, , , fields]) => {
    plugins[key] = { enabled: raw[`${key}.enabled`] === 'on' };
    fields.forEach(([field]) => { plugins[key][field] = raw[`${key}.${field}`] || ''; });
  });
  try {
    const result = await api('/api/admin/settings', { method: 'PUT', body: { plugins } });
    setMsg(e.target, '✓ ' + result.message);
  } catch (err) { setMsg(e.target, err.message, false); }
});

/* ---------- account ---------- */
$('#passwordForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  try {
    const result = await api('/api/auth/change-password', { method: 'POST', body: data });
    setMsg(e.target, '✓ ' + result.message);
    e.target.reset();
  } catch (err) { setMsg(e.target, err.message, false); }
});

init().catch((err) => { document.body.innerHTML += `<p style="padding:20px">${esc(err.message)}</p>`; });
