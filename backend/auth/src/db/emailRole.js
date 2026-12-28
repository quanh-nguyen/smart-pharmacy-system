'use strict';

// Replace only the known legacy index, in one atomic MySQL 8 DDL statement.
module.exports = async function ensureEmailRole(db) {
  const [rows] = await db.execute(`SELECT COLUMN_NAME, NON_UNIQUE, SUB_PART
    FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'
    AND INDEX_NAME='uniq_users_email' ORDER BY SEQ_IN_INDEX`);
  const fields = rows.map(row => row.COLUMN_NAME).join(',');
  if (rows.some(row => row.NON_UNIQUE || row.SUB_PART) || !['email','email,role'].includes(fields)) {
    throw new Error('Unexpected users email index. Check schema before migration.');
  }
  if (fields === 'email') {
    await db.queryRaw('ALTER TABLE users DROP INDEX uniq_users_email, ADD UNIQUE INDEX uniq_users_email (email, role)');
  }
};
