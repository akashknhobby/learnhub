const auth = require('./auth');

module.exports = {
  authenticate: auth.requireAuth,
  requireAuth: auth.requireAuth,
  authorizeRoles: auth.requireRoles,
  requireRole: auth.requireRoles,
  signToken: auth.signToken,
  verifyToken: auth.verifyToken,
  extractBearerToken: auth.extractBearerToken
};
