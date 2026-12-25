const test = require('node:test');
const assert = require('node:assert/strict');
const { quickOrigin } = require('../scripts/tunnel');

test('only parse a standalone Quick Tunnel origin from cloudflared output', () => {
  const url = 'https://blue-green-tree-123.trycloudflare.com';
  assert.equal(quickOrigin('INF |  ' + url + '    |'), url);
  for (const invalid of ['https://api.trycloudflare.com', url + '.example.org', url + '/path',
    'http://test.trycloudflare.com', 'https://*.trycloudflare.com']) {
    assert.equal(quickOrigin(invalid), undefined);
  }
});

test('manual tunnel accepts same-host module requests and rejects other origins', async () => {
  require('../auth/tests/setupEnv');
  const request = require('supertest');
  const { createApp } = require('../auth/src/app');
  const app = createApp({ mountApplicationRoutes(server) {
    server.get('/app.js', (_req, res) => res.type('js').send('export {};'));
  } });
  const host = 'blue-green-tree-123.trycloudflare.com';
  const get = origin => request(app).get('/app.js').set('Host', host).set('Origin', origin);
  await get('https://' + host).expect(200).expect('Access-Control-Allow-Origin', 'https://' + host);
  await get('https://different.trycloudflare.com').expect(403);
  await get('http://' + host).expect(403);
  await get('https://' + host + '.example.org').expect(403);
});
