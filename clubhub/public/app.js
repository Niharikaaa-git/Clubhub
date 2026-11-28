// Login state is kept in localStorage so it survives a page refresh
let token = localStorage.getItem('token');
let user = JSON.parse(localStorage.getItem('user') || 'null');
let registerMode = false, all = [], filter = 'all', sortBy = 'date', loaded = false, lastJson = '', onDismiss = null, toastTimer;
const $ = id => document.getElementById(id);

// Every API call goes through here, so the JWT is attached in one place
async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: body && JSON.stringify(body),
  });
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
function say(text, isErr) {
  const m = $('msg'); m.textContent = text; m.className = (text ? 'show ' : '') + (isErr ? 'err' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => m.className = '', 3500);
}
// Runs an action, shows errors as a toast, and disables the clicked button while it works
async function run(fn, btn) {
  if (btn) { btn.disabled = true; btn.classList.add('busy'); }
  try { await fn(); } catch (e) { say(e.message, true); }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('busy'); } }
}
// Build elements with textContent (not innerHTML) so user text can never inject HTML (XSS safe)
function el(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined && text !== '') n.textContent = text; if (cls) n.className = cls; return n; }

function setSession(data) {
  token = data.token; user = data.user;
  localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user));
  render();
}
function logout() { token = user = null; localStorage.removeItem('token'); localStorage.removeItem('user'); filter = 'all'; render(); }

function render() {
  const nav = $('nav'); nav.innerHTML = '';
  if (user) {
    const who = el('span', user.name); who.append(el('span', user.role, 'role'));
    const out = el('button', 'Log out'); out.onclick = logout;
    nav.append(who, out);
  }
  $('auth').hidden = !!user;
  $('admin').hidden = !(user && user.role === 'admin');
  const first = user ? user.name.split(' ')[0] : '';
  $('hero-title').textContent = !user ? 'Find your next club event.' : user.role === 'admin' ? `Welcome back, ${first}.` : `Hi ${first}, what's on?`;
  $('hero-sub').textContent = !user ? 'Browse what is happening on campus, grab a seat in seconds and get a confirmation email.'
    : user.role === 'admin' ? 'Create events, watch registrations fill up and export attendee lists.' : 'Pick an event, register, and cancel any time if plans change.';
  loadEvents(true);
}

$('auth-toggle').onclick = () => {
  registerMode = !registerMode;
  $('name').hidden = $('adminCode').hidden = !registerMode;
  $('auth-title').textContent = $('auth-submit').textContent = registerMode ? 'Create account' : 'Log in';
  $('auth-toggle').textContent = registerMode ? 'Already have an account? Log in' : 'New here? Create an account';
};
$('auth-submit').onclick = e => run(async () => {
  const body = { email: $('email').value, password: $('password').value };
  if (registerMode) Object.assign(body, { name: $('name').value, adminCode: $('adminCode').value });
  setSession(await api(registerMode ? '/auth/register' : '/auth/login', 'POST', body));
}, e.currentTarget);
$('auth').addEventListener('keydown', e => { if (e.key === 'Enter') $('auth-submit').click(); }); // press Enter to submit

$('e-create').onclick = () => run(async () => {
  await api('/events', 'POST', {
    title: $('e-title').value, location: $('e-location').value, description: $('e-desc').value,
    event_date: $('e-date').value, capacity: $('e-capacity').value,
  });
  ['e-title', 'e-location', 'e-desc', 'e-date', 'e-capacity'].forEach(i => $(i).value = '');
  $('create').open = false; say('Event created'); loadEvents();
});
$('search').oninput = draw;
$('sort').onchange = e => { sortBy = e.target.value; draw(); };

// Only redraws when the data actually changed, so animations don't replay on every refresh
async function loadEvents(force) {
  let data;
  try { data = await api('/events'); } catch (e) { return say(e.message, true); }
  const j = JSON.stringify(data), changed = j !== lastJson || !loaded;
  lastJson = j; all = data; loaded = true;
  if (changed || force) draw();
}

function drawStats() {
  const upcoming = all.filter(e => new Date(e.event_date) >= new Date());
  const taken = all.reduce((s, e) => s + e.registered, 0), seats = all.reduce((s, e) => s + e.capacity, 0);
  const items = user?.role === 'admin'
    ? [[all.length, 'events'], [taken, 'registrations'], [seats ? Math.round(100 * taken / seats) + '%' : '0%', 'seats filled']]
    : user ? [[upcoming.length, 'upcoming'], [all.filter(e => e.is_registered).length, 'you joined'], [seats - taken, 'seats left']]
    : [[upcoming.length, 'upcoming events'], [seats - taken, 'seats open']];
  $('stats').innerHTML = '';
  for (const [n, label] of items) { const s = el('div', '', 'stat'), b = el('b', n); s.append(b, el('span', label)); $('stats').append(s); countUp(b, n, label); }
}

function draw() {
  drawStats();
  const chips = [['all', 'All'], ['open', 'Seats left']];
  if (user?.role === 'student') chips.push(['mine', 'My events']);
  $('chips').innerHTML = '';
  for (const [key, label] of chips) {
    const c = el('button', label, 'chip' + (filter === key ? ' on' : '')); c.onclick = () => { filter = key; draw(); }; $('chips').append(c);
  }
  const q = $('search').value.toLowerCase();
  const list = all.filter(e => (filter === 'all' || (filter === 'open' && e.registered < e.capacity) || (filter === 'mine' && e.is_registered))
    && (e.title + ' ' + (e.location || '')).toLowerCase().includes(q));
  if (sortBy === 'seats') list.sort((a, b) => (b.capacity - b.registered) - (a.capacity - a.registered));
  const box = $('events'); box.innerHTML = '';
  if (!loaded) { for (let i = 0; i < 3; i++) box.append(el('div', '', 'event skeleton')); return; }
  if (!list.length) box.append(el('div', all.length ? 'No events match your search.' : user?.role === 'admin' ? 'No events yet. Click "+ New event" above to create the first one.' : 'No events yet. Check back soon.', 'empty'));
  list.forEach((ev, i) => box.append(eventCard(ev)));
}

function eventCard(ev) {
  const d = new Date(ev.event_date), full = ev.registered >= ev.capacity, past = d < new Date();
  const card = el('div', '', 'event'); card.style.setProperty('--c', `var(--c${ev.id % 4})`);
  const stub = el('div', '', 'stub');
  stub.append(el('span', d.toLocaleString('en', { weekday: 'short' })), el('b', d.getDate()), el('span', d.toLocaleString('en', { month: 'short' })));
  const body = el('div', '', 'body');
  const title = el('h3', ev.title);
  if (past) title.append(el('span', 'Past', 'badge'));
  else if (ev.is_registered) title.append(el('span', "You're in", 'badge you'));
  else if (full) title.append(el('span', 'Full', 'badge full'));
  const bar = el('div', '', 'bar'), fill = el('i'); fill.style.width = Math.min(100, 100 * ev.registered / ev.capacity) + '%'; bar.append(fill);
  const meta = el('div', `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${ev.location || 'Location TBA'}`, 'meta');
  const cd = el('span', countdown(d), 'badge cd'); cd.dataset.t = ev.event_date; meta.append(cd);
  title.style.cursor = 'pointer'; title.onclick = () => openModal(ev);
  body.append(title, meta);
  if (ev.description) body.append(el('p', ev.description, 'desc'));
  body.append(bar, el('div', full ? 'No seats left' : `${ev.capacity - ev.registered} of ${ev.capacity} seats left`, 'meta'));

  const actions = el('div', '', 'actions'), box = el('div');
  if (user?.role === 'student') {
    const b = el('button', ev.is_registered ? 'Cancel registration' : 'Register');
    if (ev.is_registered) b.className = 'alt';
    b.disabled = !ev.is_registered && (full || past);
    b.onclick = () => toggleRegister(ev, b);
    actions.append(b);
  } else if (!user) {
    const b = el('button', 'Log in to register'); b.onclick = () => window.scrollTo({ top: 0, behavior: 'smooth' }); actions.append(b);
  } else {
    const view = el('button', 'View attendees', 'alt'), csv = el('button', 'Export CSV', 'alt'), del = el('button', 'Delete', 'danger');
    view.onclick = () => run(async () => {
      const a = await api(`/events/${ev.id}/attendees`); box.innerHTML = '';
      if (!a.length) return box.append(el('p', 'No registrations yet.', 'meta'));
      const t = el('table'); t.innerHTML = '<tr><th>Name</th><th>Email</th><th>Registered</th></tr>';
      for (const x of a) { const r = t.insertRow(); [x.name, x.email, new Date(x.created_at).toLocaleDateString()].forEach(v => r.insertCell().textContent = v); }
      box.append(t);
    });
    csv.onclick = () => run(async () => {
      const blob = new Blob([await api(`/events/${ev.id}/attendees?format=csv`)], { type: 'text/csv' });
      const a = el('a'); a.href = URL.createObjectURL(blob); a.download = `${ev.title}-attendees.csv`; a.click();
    });
    del.onclick = async () => { if (await askConfirm(`Delete "${ev.title}" and all its registrations? This cannot be undone.`, 'Delete')) run(async () => { await api(`/events/${ev.id}`, 'DELETE'); say('Event deleted'); loadEvents(); }); };
    actions.append(view, csv, del);
  }
  const more = el('button', 'Details', 'alt'); more.onclick = () => openModal(ev); actions.append(more);
  body.append(actions, box); card.append(stub, body);
  return card;
}
// ---------- Extras: countdown, details pop-up, calendar file, dark mode, live refresh ----------
function countdown(d) {
  const ms = d - Date.now(); if (ms < 0) return 'Ended';
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60), days = Math.floor(h / 24);
  return days >= 1 ? `Starts in ${days}d ${h % 24}h` : h >= 1 ? `Starts in ${h}h ${m % 60}m` : `Starts in ${m}m`;
}
const statCache = {};
function countUp(node, n, key) { // numbers count up smoothly when they change
  const from = typeof statCache[key] === 'number' ? statCache[key] : 0;
  statCache[key] = typeof n === 'number' ? n : null;
  if (typeof n !== 'number' || from === n || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now();
  const step = t => { const p = Math.min(1, (t - t0) / 600); node.textContent = Math.round(from + (n - from) * p); if (p < 1 && node.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
async function toggleRegister(ev, btn) {
  await run(async () => {
    await api(`/events/${ev.id}/register`, ev.is_registered ? 'DELETE' : 'POST');
    say(ev.is_registered ? 'Registration cancelled' : "You're registered! Check your email.");
    await loadEvents(); closeModal();
  }, btn);
}
function showModal(...nodes) {
  const b = $('sheet-body'); b.innerHTML = ''; b.append(...nodes); $('modal').hidden = false;
  const f = b.querySelector('button:not(:disabled)'); if (f) f.focus();
}
function closeModal() { $('modal').hidden = true; if (onDismiss) { const f = onDismiss; onDismiss = null; f(); } }
$('modal').onclick = e => { if (e.target === $('modal')) closeModal(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('modal').hidden) closeModal(); });

function askConfirm(text, okLabel) { // replaces the plain browser confirm() box
  return new Promise(resolve => {
    const done = v => { onDismiss = null; closeModal(); resolve(v); };
    const no = el('button', 'Cancel', 'alt'), ok = el('button', okLabel, 'danger'), row = el('div', '', 'actions');
    no.onclick = () => done(false); ok.onclick = () => done(true); row.append(no, ok);
    showModal(el('h3', 'Are you sure?'), el('p', text), row);
    onDismiss = () => resolve(false);
  });
}

function openModal(ev) {
  const d = new Date(ev.event_date), full = ev.registered >= ev.capacity, past = d < new Date();
  const bar = el('div', '', 'bar'), fill = el('i'); fill.style.width = Math.min(100, 100 * ev.registered / ev.capacity) + '%';
  bar.style.setProperty('--c', `var(--c${ev.id % 4})`); bar.append(fill);
  const row = el('div', '', 'actions');
  if (user?.role === 'student') {
    const b = el('button', ev.is_registered ? 'Cancel registration' : 'Register');
    if (ev.is_registered) b.className = 'alt';
    b.disabled = !ev.is_registered && (full || past); b.onclick = () => toggleRegister(ev, b); row.append(b);
  } else if (!user) {
    const b = el('button', 'Log in to register'); b.onclick = () => { closeModal(); window.scrollTo({ top: 0, behavior: 'smooth' }); }; row.append(b);
  }
  const cal = el('button', 'Add to calendar', 'alt'); cal.onclick = () => downloadIcs(ev);
  const cp = el('button', 'Copy details', 'alt');
  cp.onclick = () => navigator.clipboard.writeText(`${ev.title}\n${d.toLocaleString()}\n${ev.location || 'Location TBA'}`).then(() => say('Copied to clipboard'), () => say('Could not copy', true));
  const x = el('button', 'Close', 'link'); x.onclick = closeModal; row.append(cal, cp, x);
  showModal(el('h3', ev.title),
    el('div', d.toLocaleString([], { dateStyle: 'full', timeStyle: 'short' }) + ' · ' + (ev.location || 'Location TBA'), 'meta'),
    el('p', ev.description || 'No description yet.', 'desc'), bar,
    el('div', `${countdown(d)} · ` + (full ? 'No seats left' : `${ev.capacity - ev.registered} of ${ev.capacity} seats left`), 'meta'), row);
}

function downloadIcs(ev) { // builds a calendar file that opens in Google Calendar, Outlook or Apple Calendar
  const f = t => new Date(t).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const x = s => (s || '').replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
  const start = new Date(ev.event_date), end = new Date(start.getTime() + 2 * 3600e3);
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClubHub//EN', 'BEGIN:VEVENT', `UID:clubhub-${ev.id}@clubhub`, `DTSTAMP:${f(Date.now())}`,
    `DTSTART:${f(start)}`, `DTEND:${f(end)}`, `SUMMARY:${x(ev.title)}`, `LOCATION:${x(ev.location)}`, `DESCRIPTION:${x(ev.description)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = el('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = `${ev.title}.ics`; a.click();
}

function applyTheme(t) { document.documentElement.dataset.theme = t; localStorage.setItem('theme', t); $('theme').textContent = t === 'dark' ? 'Light mode' : 'Dark mode'; }
applyTheme(localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('theme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

// Live updates: seat counts refresh every 15s; countdowns tick every 30s
setInterval(() => { if (!document.hidden && $('modal').hidden && !document.querySelector('table')) loadEvents(); }, 15000);
setInterval(() => document.querySelectorAll('.cd').forEach(n => n.textContent = countdown(new Date(n.dataset.t))), 30000);

render();
