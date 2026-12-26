import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

export async function pagesConfig(url) {
  const origin = new URL(url).origin;
  if (!origin.startsWith('https://') || ![origin, origin + '/'].includes(url)) {
    throw new Error('Use only the public HTTPS API origin without a path or credentials');
  }
  const site = 'https://tiencong1103.github.io';
  const health = origin + '/api/health';
  const request = async (path, options = {}) => {
    const response = await fetch(path, {
      method: options.method, redirect: 'error', signal: AbortSignal.timeout(90000),
      headers: { Origin: site, ...options.headers },
    });
    if (!response.ok || response.headers.get('access-control-allow-origin') !== site) {
      throw new Error('Check API status and CORS_ORIGINS');
    }
    return response;
  };
  const result = await (await request(health)).json();
  if (!result.success || result.status !== 'ready') throw new Error('API not ready');
  const preflight = await request(origin + '/api/v1/auth/login', {
    method: 'OPTIONS',
    headers: { 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,authorization' },
  });
  const allowed = preflight.headers.get('access-control-allow-headers')?.toLowerCase().split(/,\s*/);
  if (!allowed?.includes('authorization') || !allowed.includes('content-type') ||
      !preflight.headers.get('access-control-allow-methods')?.split(/,\s*/).includes('POST')) {
    throw new Error('CORS preflight failed');
  }
  return 'window.SMART_PHARMACY_CONFIG = Object.freeze({ apiBaseUrl: ' + JSON.stringify(origin) + ' });\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = await pagesConfig(process.argv[2]);
  await writeFile(new URL('../docs/runtime-config.js', import.meta.url), config);
  console.log('API ready. Review docs/runtime-config.js before publishing to main.');
}
