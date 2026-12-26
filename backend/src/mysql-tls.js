'use strict';

// The local Compose service uses loopback. Hosted MySQL needs its provider CA.
module.exports = function mysqlTls() {
  const ca = process.env.MYSQL_CA_CERT?.trim();
  if (!ca) {
    if (process.env.MYSQL_TLS_REQUIRED === 'true') throw new Error('MYSQL_CA_CERT is required');
    return {};
  }
  return { ssl: { ca: ca.replace(/\\n/g, '\n'), rejectUnauthorized: true, verifyIdentity: true } };
};
