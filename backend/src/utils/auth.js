var crypto = require('crypto');

var JWT_SECRET = process.env.JWT_SECRET || 'dev_jwt_secret_change_me';
var TOKEN_EXPIRES_IN_SECONDS = parseInt(process.env.JWT_EXPIRES_IN_SECONDS || '86400', 10); // 24h
var PBKDF2_ITERATIONS = parseInt(process.env.PBKDF2_ITERATIONS || '120000', 10);
var PBKDF2_KEYLEN = 64;
var PBKDF2_DIGEST = 'sha512';

function base64UrlEncode(input) {
  var str = typeof input === 'string' ? input : JSON.stringify(input);
  return Buffer.from(str)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input) {
  input = input.replace(/-/g, '+').replace(/_/g, '/');
  var pad = input.length % 4;
  if (pad) {
    input += '='.repeat(4 - pad);
  }
  return Buffer.from(input, 'base64').toString('utf8');
}

function signJwt(payload, options) {
  options = options || {};
  var now = Math.floor(Date.now() / 1000);
  var expiresIn = typeof options.expiresIn === 'number' ? options.expiresIn : TOKEN_EXPIRES_IN_SECONDS;

  var header = { alg: 'HS256', typ: 'JWT' };
  var body = Object.assign({}, payload, {
    iat: now,
    exp: now + expiresIn
  });

  var encodedHeader = base64UrlEncode(header);
  var encodedPayload = base64UrlEncode(body);
  var data = encodedHeader + '.' + encodedPayload;

  var signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return data + '.' + signature;
}

function verifyJwt(token) {
  if (!token || typeof token !== 'string') {
    throw new Error('Invalid token');
  }

  var parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed token');
  }

  var header = parts[0];
  var payload = parts[1];
  var signature = parts[2];
  var data = header + '.' + payload;

  var expectedSignature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(data)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  var sigA = Buffer.from(signature);
  var sigB = Buffer.from(expectedSignature);
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    throw new Error('Invalid token signature');
  }

  var decodedPayload = JSON.parse(base64UrlDecode(payload));
  var now = Math.floor(Date.now() / 1000);

  if (decodedPayload.exp && now > decodedPayload.exp) {
    throw new Error('Token expired');
  }

  return decodedPayload;
}

function hashPassword(password) {
  if (!password || typeof password !== 'string') {
    throw new Error('Password is required');
  }

  var salt = crypto.randomBytes(16).toString('hex');
  var hash = crypto
    .pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
    .toString('hex');

  return PBKDF2_DIGEST + '$' + PBKDF2_ITERATIONS + '$' + salt + '$' + hash;
}

function verifyPassword(password, stored) {
  if (!password || !stored || typeof stored !== 'string') {
    return false;
  }

  var parts = stored.split('$');
  if (parts.length !== 4) {
    return false;
  }

  var digest = parts[0];
  var iterations = parseInt(parts[1], 10);
  var salt = parts[2];
  var hash = parts[3];

  if (!digest || !iterations || !salt || !hash) {
    return false;
  }

  var computed = crypto
    .pbkdf2Sync(password, salt, iterations, Buffer.from(hash, 'hex').length, digest)
    .toString('hex');

  var hashA = Buffer.from(hash, 'hex');
  var hashB = Buffer.from(computed, 'hex');

  return hashA.length === hashB.length && crypto.timingSafeEqual(hashA, hashB);
}

module.exports = {
  signJwt: signJwt,
  verifyJwt: verifyJwt,
  hashPassword: hashPassword,
  verifyPassword: verifyPassword
};
