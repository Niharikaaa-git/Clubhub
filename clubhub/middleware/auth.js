const jwt = require('jsonwebtoken');

// Reads the token if present, but never blocks the request
function optionalAuth(req, res, next) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try { req.user = jwt.verify(h.slice(7), process.env.JWT_SECRET); } catch {}
  }
  next();
}
// Blocks anyone who is not logged in (401)
function authenticate(req, res, next) {
  optionalAuth(req, res, () => req.user ? next() : res.status(401).json({ error: 'Please log in' }));
}
// Blocks anyone who is not an admin (403)
function requireAdmin(req, res, next) {
  req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Admins only' });
}
module.exports = { optionalAuth, authenticate, requireAdmin };
