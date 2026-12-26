'use strict';
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { X509Certificate } = require('node:crypto');
const pages = 'https://tiencong1103.github.io';
const tunnel = 'https://devouring-tiger-enforcer.ngrok-free.dev';

// DPAPI protects the local configuration. Only the two service URIs are user inputs.
// Keep the encryption key stable even when resetting connection details.
function credentials(reset) {
  const dir = path.join(process.env.LOCALAPPDATA, 'PharmaLink');
  fs.mkdirSync(dir, { recursive: true });
  const prompt = (file, label, replace) => {
    const filename = path.join(dir, file);
    if (replace || !fs.existsSync(filename)) {
      const command = label
        ? "$s=Read-Host '"+label+"' -AsSecureString"
        : "$bytes=New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); $s=ConvertTo-SecureString ([BitConverter]::ToString($bytes).Replace('-','')) -AsPlainText -Force";
      execFileSync('powershell.exe', ['-NoProfile','-Command',
        "$ErrorActionPreference='Stop'; "+command+"; ConvertFrom-SecureString $s | Set-Content -LiteralPath $env:PL_FILE -Encoding ASCII"],
        { stdio: 'inherit', env: { ...process.env, PL_FILE: filename } });
    }
    return execFileSync('powershell.exe', ['-NoProfile','-NonInteractive','-Command',
      "$ErrorActionPreference='Stop'; $s=Get-Content -LiteralPath $env:PL_FILE | ConvertTo-SecureString; [System.Net.NetworkCredential]::new('', $s).Password"],
      { encoding: 'utf8', env: { ...process.env, PL_FILE: filename } }).trim();
  };
  return {
    mysql: prompt('mysql.dpapi', 'Dan Service URI cua MySQL pharmalink, roi Enter', reset),
    redis: prompt('valkey.dpapi', 'Dan Service URI cua Valkey pharmalink-redis, roi Enter', reset),
    jwt: prompt('jwt.dpapi'), hmac: prompt('hmac.dpapi'), mfa: prompt('mfa.dpapi'),
  };
}
function configuration(c, ca) {
  const db = new URL(c.mysql);
  const redis = new URL(c.redis.replace(/^valkeys?:\/\//i, 'rediss://'));
  for (const u of [db, redis]) {
    if (!u.hostname.endsWith('.aivencloud.com') || !u.port || !u.password ||
        /CLICK_TO_REVEAL|<password>/i.test(decodeURIComponent(u.password))) throw Error('Invalid URI');
  }
  if (db.protocol !== 'mysql:' || !db.username || db.pathname !== '/defaultdb' ||
      redis.protocol !== 'rediss:') throw Error('Invalid service');
  const password = decodeURIComponent(db.password);
  const user = decodeURIComponent(db.username);
  return {
    NODE_ENV:'production', HOST:'127.0.0.1', PORT:'3000', TRUST_PROXY:'1',
    CORS_ORIGINS:pages, REFRESH_TOKENS_ENABLED:'true',
    MYSQL_HOST:db.hostname, MYSQL_PORT:db.port, MYSQL_DATABASE:'defaultdb',
    MYSQL_USER:user, MYSQL_PASSWORD:password, MYSQL_CA_CERT:ca, MYSQL_TLS_REQUIRED:'true',
    DB_HOST:db.hostname, DB_PORT:db.port, DB_NAME:'defaultdb', DB_USER:user, DB_PASSWORD:password,
    JWT_SECRET:c.jwt, AUTH_RATE_LIMIT_HMAC_SECRET:c.hmac, MFA_ENCRYPTION_KEY:c.mfa,
    REDIS_URL:redis.href,
  };
}
async function ready(url) {
  const r = await fetch(url + '/api/health', { redirect:'error', signal:AbortSignal.timeout(10000),
    headers:{Origin:pages,'ngrok-skip-browser-warning':'1'} });
  return r.ok && r.headers.get('access-control-allow-origin') === pages && (await r.json()).status === 'ready';
}
async function main() {
  const caPath = [path.resolve('../ca.pem'), 'D:/Project/ca.pem'].find(f => fs.existsSync(f));
  if (!caPath) throw Error('Khong tim thay ca.pem. Dat canh start-pharmalink.cmd.');
  const ca = fs.readFileSync(caPath,'utf8');
  new X509Certificate(ca);
  const cleanEnv = { ...process.env };
  try {
    Object.assign(process.env, configuration(credentials(process.argv[2]==='--reset'),ca));
  } catch { throw Error('Kiem tra hai Service URI. Chay start-pharmalink.cmd --reset de nhap lai.'); }
  if (process.argv[2] === '--admin') {
    require('../src/bootstrap');
    delete process.env.ADMIN_EMAIL;
    try {
      await require('../auth/src/scripts/createAdmin').main();
      console.log('Da tao Admin. Chay start-pharmalink.cmd de dang nhap.');
    } catch (error) {
      console.error(error.isOperational ? error.message : 'Khong tao duoc Admin. Kiem tra email, mat khau va MySQL.');
      process.exitCode = 1;
    } finally {
      await require('../auth/src/db/mysql').disconnect();
    }
    return;
  }
  // The Node process owns the HTTP listener before ngrok can expose it.
  const app = require('../src/server');
  let child;
  async function stop() {
    if (child && child.exitCode === null && !child.killed) child.kill();
    await app.shutdown();
  }
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    console.log('Dang kiem tra MySQL va Valkey...');
    await app.start();
    if (!await ready('http://127.0.0.1:3000')) throw Error('API chua san sang');
    child = spawn('ngrok.exe',['http','--url='+tunnel,'http://127.0.0.1:3000','--log=stdout','--log-level=warn'],
      {stdio:'inherit', env:cleanEnv});
    const done = new Promise(resolve => {
      child.once('error',()=>resolve(1));
      child.once('exit',code=>resolve(code));
    });
    for (let i=0;i<15;i++) {
      if (await Promise.race([done.then(()=>true),new Promise(r=>setTimeout(()=>r(false),2000))])) break;
      if (await ready(tunnel).catch(()=>false)) {
        console.log('PharmaLink OK. Giu cua so nay. Nhan Ctrl+C de dung.');
        for (const route of ['', 'admin/', 'pharmacy/']) console.log(pages+'/smart-pharmacy-system/'+route+'?pharmalink=1');
        if (await done) throw Error('Ngrok stopped');
        return;
      }
    }
    throw Error('Ngrok unavailable');
  } finally { await stop(); }
}
if (require.main===module) main().catch(e=>{
  console.error(e.code || 'PharmaLink', /^(Khong tim|Kiem tra|Ngrok|API )/.test(e.message) ? e.message :
    'Kiem tra Aiven, cong 3000 va ngrok. Neu sai URI, chay start-pharmalink.cmd --reset.');
  process.exitCode=1;
});
module.exports={configuration,ready};
