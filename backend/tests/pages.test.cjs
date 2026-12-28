const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
require('../auth/tests/setupEnv');
const site = 'https://tiencong1103.github.io';
process.env.CORS_ORIGINS = site;
process.env.MYSQL_TLS_REQUIRED = 'true';
const tls = require('../src/mysql-tls');

test('hosted MySQL requires CA and verifies server identity in all pools', () => {
  delete process.env.MYSQL_CA_CERT;
  assert.throws(tls, /MYSQL_CA_CERT/);
  process.env.MYSQL_CA_CERT = 'first\\nsecond';
  for (const ssl of [
    require('../auth/src/db/mysql').getPool().pool.config.connectionConfig.ssl,
    require('../catalog/src/config/db').pool.pool.config.connectionConfig.ssl,
    require('../operations/src/config/database').sequelize.options.dialectOptions.ssl,
  ]) {
    assert.equal(ssl.ca, 'first\nsecond');
    assert.equal(ssl.rejectUnauthorized, true);
    assert.equal(ssl.verifyIdentity, true);
  }
});

test('Pages configuration requires ready API and working login preflight', async t => {
  const { pagesConfig } = await import('../../scripts/connect-pages.mjs');
  const origin = 'https://api.example.org';
  process.env.MYSQL_CA_CERT = 'test-ca';
  const app = require('../src/app').createApp();
  let ready = false;
  t.mock.method(global, 'fetch', async (url, options) => {
    if (url === origin + '/api/health') {
      return Response.json({ success: ready, status: ready ? 'ready' : 'not_ready' },
        { headers: { 'access-control-allow-origin': site } });
    }
    const res = await request(app).options(new URL(url).pathname).set(options.headers);
    return new Response(null, { status: res.status, headers: res.headers });
  });
  await assert.rejects(pagesConfig('http://api.example.org'), /HTTPS/);
  await assert.rejects(pagesConfig(origin), /not ready/);
  ready = true;
  assert.ok((await pagesConfig(origin)).includes(JSON.stringify(origin)));
});

test('PharmaLink uses Aiven TLS, loopback and permits ngrok preflight from Pages', async () => {
  const { configuration } = require('../scripts/pharmalink.cjs');
  const input = {
    mysql: 'mysql://user:test%2B123@db.aivencloud.com:15135/defaultdb?ssl-mode=REQUIRED',
    redis: 'valkeys://default:test@cache.aivencloud.com:12345'
  };
  const env = configuration(input, 'test-ca');
  assert.equal(env.HOST, '127.0.0.1');
  assert.equal(env.DB_PASSWORD, 'test+123');
  assert.equal(env.REDIS_URL,'rediss://default:test@cache.aivencloud.com:12345');
  assert.throws(() => configuration({...input, redis:'redis://default:test@cache.aivencloud.com:12345'}));
  process.env.MYSQL_CA_CERT='test-ca';
  const res = await request(require('../src/app').createApp()).options('/api/health')
    .set('Origin', site).set('Access-Control-Request-Method','GET')
    .set('Access-Control-Request-Headers','ngrok-skip-browser-warning');
  assert.equal(res.status, 204);
  assert.match(res.headers['access-control-allow-headers'], /ngrok-skip-browser-warning/);
});
