// Login state is kept in localStorage so it survives a page refresh
let token = localStorage.getItem('token');
let user = JSON.parse(localStorage.getItem('user') || 'null');
let registerMode = false, all = [], filter = 'all', toastTimer;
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
async function run(fn) { try { await fn(); } catch (e) { say(e.message, true); } }
// Build elements with textContent (not innerHTML) so user text can never inject HTML (XSS safe)
function el(tag, text, cls) { const n = document.createElement(tag); if (text !== undefined && text !== '') n.textContent = text; if (cls) n.className = cls; return n; }

function setSession(data) {
  token = data.token; user = data.user;
  localStorage.setItem('token', token); localStorage.setItem('user', JSON.stringify(user));
  render();
}
function logout() { token = user = null; localStorage.clear(); filter = 'all'; render(); }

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
  loadEvents();
}

$('auth-toggle').onclick = () => {
  registerMode = !registerMode;
  $('name').hidden = $('adminCode').hidden = !registerMode;
  $('auth-title').textContent = $('auth-submit').textContent = registerMode ? 'Create account' : 'Log in';
  $('auth-toggle').textContent = registerMode ? 'Already have an account? Log in' : 'New here? Create an account';
};
$('auth-submit').onclick = () => run(async () => {
  const body = { email: $('email').value, password: $('password').value };
  if (registerMode) Object.assign(body, { name: $('name').value, adminCode: $('adminCode').value });
  setSession(await api(registerMode ? '/auth/register' : '/auth/login', 'POST', body));
});

$('e-create').onclick = () => run(async () => {
  await api('/events', 'POST', {
    title: $('e-title').value, location: $('e-location').value, description: $('e-desc').value,
    event_date: $('e-date').value, capacity: $('e-capacity').value,
  });
  ['e-title', 'e-location', 'e-desc', 'e-date', 'e-capacity'].forEach(i => $(i).value = '');
  $('create').open = false; say('Event created'); loadEvents();
});
$('search').oninput = draw;

async function loadEvents() {
  try { all = await api('/events'); } catch (e) { return say(e.message, true); }
  draw();
}

function drawStats() {
  const upcoming = all.filter(e => new Date(e.event_date) >= new Date());
  const taken = all.reduce((s, e) => s + e.registered, 0), seats = all.reduce((s, e) => s + e.capacity, 0);
  const items = user?.role === 'admin'
    ? [[all.length, 'events'], [taken, 'registrations'], [seats ? Math.round(100 * taken / seats) + '%' : '0%', 'seats filled']]
    : user ? [[upcoming.length, 'upcoming'], [all.filter(e => e.is_registered).length, 'you joined'], [seats - taken, 'seats left']]
    : [[upcoming.length, 'upcoming events'], [seats - taken, 'seats open']];
  $('stats').innerHTML = '';
  for (const [n, label] of items) { const s = el('div', '', 'stat'); s.append(el('b', n), el('span', label)); $('stats').append(s); }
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
  const box = $('events'); box.innerHTML = '';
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
  body.append(title,
    el('div', `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${ev.location || 'Location TBA'}`, 'meta'));
  if (ev.description) body.append(el('p', ev.description, 'desc'));
  body.append(bar, el('div', full ? 'No seats left' : `${ev.capacity - ev.registered} of ${ev.capacity} seats left`, 'meta'));

  const actions = el('div', '', 'actions'), box = el('div');
  if (user?.role === 'student') {
    const b = el('button', ev.is_registered ? 'Cancel registration' : 'Register');
    if (ev.is_registered) b.className = 'alt';
    b.disabled = !ev.is_registered && (full || past);
    b.onclick = () => run(async () => {
      await api(`/events/${ev.id}/register`, ev.is_registered ? 'DELETE' : 'POST');
      say(ev.is_registered ? 'Registration cancelled' : "You're registered! Check your email."); loadEvents();
    });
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
    del.onclick = () => confirm('Delete this event and all its registrations?') && run(async () => { await api(`/events/${ev.id}`, 'DELETE'); say('Event deleted'); loadEvents(); });
    actions.append(view, csv, del);
  }
  body.append(actions, box); card.append(stub, body);
  return card;
}
render();
