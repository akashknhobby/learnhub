const { pool } = require('../config/db');

async function query(sql, params) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

async function queryOne(sql, params) {
  const [rows] = await pool.execute(sql, params);
  return rows[0];
}

module.exports = {
  query,
  queryOne,
  pool
};
