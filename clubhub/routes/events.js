const router = require('express').Router();
const nodemailer = require('nodemailer');
const pool = require('../db');
const { optionalAuth, authenticate, requireAdmin } = require('../middleware/auth');

const transporter = process.env.SMTP_HOST ? nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
}) : null;

async function sendConfirmation(userId, eventId) {
  const { rows } = await pool.query(
    'SELECT u.email,u.name,e.title,e.event_date,e.location FROM users u, events e WHERE u.id=$1 AND e.id=$2', [userId, eventId]);
  const r = rows[0];
  const text = `Hi ${r.name}, you are registered for "${r.title}" on ${new Date(r.event_date).toLocaleString()} at ${r.location || 'TBA'}.`;
  if (!transporter) return console.log(`[email to ${r.email}] ${text}`);
  await transporter.sendMail({ from: process.env.SMTP_USER, to: r.email, subject: `Registered: ${r.title}`, text });
}

// List events with registration count and whether the current user is registered
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT e.*, COUNT(r.id)::int AS registered,
              COALESCE(BOOL_OR(r.user_id = $1), false) AS is_registered
       FROM events e LEFT JOIN registrations r ON r.event_id = e.id
       GROUP BY e.id ORDER BY e.event_date`, [req.user ? req.user.id : 0]);
    res.json(rows);
  } catch (e) { next(e); }
});

router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { title, description, location, event_date, capacity } = req.body;
    if (!title || !event_date || !(+capacity > 0)) return res.status(400).json({ error: 'Title, date and capacity are required' });
    const { rows } = await pool.query(
      'INSERT INTO events(title,description,location,event_date,capacity,created_by) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',
      [title, description, location, event_date, +capacity, req.user.id]);
    res.status(201).json(rows[0]);
  } catch (e) { next(e); }
});

router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try { await pool.query('DELETE FROM events WHERE id=$1', [req.params.id]); res.json({ ok: true }); } catch (e) { next(e); }
});

// Register: one atomic INSERT that only succeeds while seats remain
router.post('/:id/register', authenticate, async (req, res, next) => {
  try {
    const r = await pool.query(
      `INSERT INTO registrations(user_id,event_id)
       SELECT $1,$2 WHERE (SELECT COUNT(*) FROM registrations WHERE event_id=$2) < (SELECT capacity FROM events WHERE id=$2)
       RETURNING id`, [req.user.id, req.params.id]);
    if (!r.rowCount) return res.status(409).json({ error: 'Event is full or does not exist' });
    sendConfirmation(req.user.id, req.params.id).catch(e => console.error('Email failed:', e.message)); // don't fail the request if email fails
    res.status(201).json({ ok: true });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'You are already registered' });
    next(e);
  }
});

router.delete('/:id/register', authenticate, async (req, res, next) => {
  try { await pool.query('DELETE FROM registrations WHERE user_id=$1 AND event_id=$2', [req.user.id, req.params.id]); res.json({ ok: true }); } catch (e) { next(e); }
});

router.get('/:id/attendees', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT u.name,u.email,r.created_at FROM registrations r JOIN users u ON u.id=r.user_id
       WHERE r.event_id=$1 ORDER BY r.created_at`, [req.params.id]);
    if (req.query.format === 'csv') {
      const csv = ['name,email,registered_at', ...rows.map(a => `"${a.name.replace(/"/g, '""')}",${a.email},${a.created_at.toISOString()}`)].join('\n');
      res.type('text/csv').send(csv);
    } else res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;
