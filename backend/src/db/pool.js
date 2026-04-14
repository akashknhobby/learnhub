const connection = require('./connection');

module.exports = {
  query: connection.query,
  queryOne: connection.queryOne,
  pool: connection.pool
};
