const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '1d' });

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, adminCode } = req.body;
    if (!name || !email || !password || password.length < 8)
      return res.status(400).json({ error: 'Name, email and a password of 8+ characters are required' });
    // Only someone who knows the secret ADMIN_CODE can create an admin account
    const role = adminCode && adminCode === process.env.ADMIN_CODE ? 'admin' : 'student';
    const hash = await bcrypt.hash(password, 10); // never store plain passwords
    const { rows } = await pool.query(
      'INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id,name,role',
      [name.trim(), email.toLowerCase().trim(), hash, role]);
    res.status(201).json({ token: sign(rows[0]), user: rows[0] });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    next(e);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query('SELECT * FROM users WHERE email=$1', [(email || '').toLowerCase().trim()]);
    const u = rows[0];
    // Same message for wrong email or wrong password, so attackers can't tell which was wrong
    if (!u || !(await bcrypt.compare(password || '', u.password_hash)))
      return res.status(401).json({ error: 'Invalid email or password' });
    res.json({ token: sign(u), user: { id: u.id, name: u.name, role: u.role } });
  } catch (e) { next(e); }
});

module.exports = router;
