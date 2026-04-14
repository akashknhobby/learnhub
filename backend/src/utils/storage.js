var path = require('path');
var crypto = require('crypto');
var Storage = require('@google-cloud/storage').Storage;

var bucketName = process.env.GCS_BUCKET_NAME || '';
var projectId = process.env.GCP_PROJECT_ID || undefined;
var keyFilename = process.env.GCP_KEY_FILE || undefined;
var signedUrlExpiresMinutes = parseInt(process.env.GCS_SIGNED_URL_EXPIRES_MINUTES || '15', 10);

var storage = new Storage({
  projectId: projectId,
  keyFilename: keyFilename
});

function ensureBucketConfigured() {
  if (!bucketName) {
    throw new Error('GCS_BUCKET_NAME is required to generate signed URLs.');
  }
}

function getSafeExtension(fileName, mimeType) {
  var ext = '';
  if (fileName && typeof fileName === 'string') {
    ext = path.extname(fileName).toLowerCase();
  }

  if (!ext && mimeType) {
    if (mimeType === 'image/jpeg') ext = '.jpg';
    else if (mimeType === 'image/png') ext = '.png';
    else if (mimeType === 'image/webp') ext = '.webp';
    else if (mimeType === 'image/gif') ext = '.gif';
  }

  return ext;
}

function buildObjectName(options) {
  var folder = (options && options.folder) || 'uploads';
  var userId = (options && options.userId) || 'anonymous';
  var fileName = options && options.fileName;
  var mimeType = options && options.mimeType;
  var ext = getSafeExtension(fileName, mimeType);

  var random = crypto.randomBytes(8).toString('hex');
  var timestamp = Date.now();

  return folder + '/' + userId + '/' + timestamp + '-' + random + ext;
}

function getUploadSignedUrl(options) {
  ensureBucketConfigured();

  options = options || {};
  var objectName = options.objectName || buildObjectName(options);
  var contentType = options.mimeType || 'application/octet-stream';
  var expires = Date.now() + signedUrlExpiresMinutes * 60 * 1000;

  var bucket = storage.bucket(bucketName);
  var file = bucket.file(objectName);

  return file
    .getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: expires,
      contentType: contentType
    })
    .then(function (data) {
      var signedUrl = data[0];
      var publicUrl = 'https://storage.googleapis.com/' + bucketName + '/' + objectName;

      return {
        uploadUrl: signedUrl,
        publicUrl: publicUrl,
        objectName: objectName,
        expiresAt: new Date(expires).toISOString(),
        bucketName: bucketName
      };
    });
}

function getReadSignedUrl(objectName, expiresInMinutes) {
  ensureBucketConfigured();

  if (!objectName) {
    return Promise.reject(new Error('objectName is required.'));
  }

  var minutes = parseInt(expiresInMinutes || '15', 10);
  var expires = Date.now() + minutes * 60 * 1000;

  var bucket = storage.bucket(bucketName);
  var file = bucket.file(objectName);

  return file
    .getSignedUrl({
      version: 'v4',
      action: 'read',
      expires: expires
    })
    .then(function (data) {
      return {
        readUrl: data[0],
        objectName: objectName,
        expiresAt: new Date(expires).toISOString(),
        bucketName: bucketName
      };
    });
}

module.exports = {
  getUploadSignedUrl: getUploadSignedUrl,
  getReadSignedUrl: getReadSignedUrl,
  buildObjectName: buildObjectName
};
