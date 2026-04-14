const auth = require('./auth');

module.exports = {
  requireRole: auth.requireRoles,
  requireRoles: auth.requireRoles
};
