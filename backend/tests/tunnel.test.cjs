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
