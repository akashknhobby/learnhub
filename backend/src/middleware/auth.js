var jwt = require('crypto');

var JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret-in-env';

function toBase64Url(str) {
  return Buffer.from(str).toString('base64url');
}

function signToken(payload, expiresInSeconds) {
  var header = { alg: 'HS256', typ: 'JWT' };
  var exp = Math.floor(Date.now() / 1000) + (expiresInSeconds || 60 * 60 * 24 * 7);
  var fullPayload = Object.assign({}, payload, { exp: exp });

  var encodedHeader = toBase64Url(JSON.stringify(header));
  var encodedPayload = toBase64Url(JSON.stringify(fullPayload));
  var data = encodedHeader + '.' + encodedPayload;

  var signature = jwt
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64url');

  return data + '.' + signature;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'missing_token' };
  }

  var parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed_token' };
  }

  var data = parts[0] + '.' + parts[1];
  var expectedSignature = jwt
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64url');

  if (expectedSignature !== parts[2]) {
    return { valid: false, reason: 'invalid_signature' };
  }

  var payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch (e) {
    return { valid: false, reason: 'invalid_payload' };
  }

  if (!payload.exp || Math.floor(Date.now() / 1000) > payload.exp) {
    return { valid: false, reason: 'token_expired' };
  }

  return { valid: true, payload: payload };
}

function extractBearerToken(req) {
  var authHeader = req.headers && req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  if (req.cookies && req.cookies.token) {
    return req.cookies.token;
  }

  return null;
}

function requireAuth(req, res, next) {
  var token = extractBearerToken(req);
  var result = verifyToken(token);

  if (!result.valid) {
    return res.status(401).json({
      message: 'Unauthorized',
      reason: result.reason
    });
  }

  req.user = result.payload;
  return next();
}

function requireRoles(roles) {
  var allowed = Array.isArray(roles) ? roles : [roles];

  return function (req, res, next) {
    if (!req.user) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    if (!allowed.includes(req.user.role)) {
      return res.status(403).json({
        message: 'Forbidden',
        requiredRoles: allowed
      });
    }

    return next();
  };
}

function requireAdmin(req, res, next) {
  return requireRoles(['admin'])(req, res, next);
}

function requireTeacher(req, res, next) {
  return requireRoles(['teacher'])(req, res, next);
}

function requireLearner(req, res, next) {
  return requireRoles(['learner'])(req, res, next);
}

module.exports = {
  signToken: signToken,
  verifyToken: verifyToken,
  extractBearerToken: extractBearerToken,
  requireAuth: requireAuth,
  requireRoles: requireRoles,
  requireAdmin: requireAdmin,
  requireTeacher: requireTeacher,
  requireLearner: requireLearner
};
