const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');

function quickOrigin(line) {
  return line.match(/(?:^|\s)(https:\/\/(?!api\.)[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com)(?=\s|$)/)?.[1];
}

async function run() {
  process.env.HOST = '127.0.0.1';
  process.env.TRUST_PROXY = 'loopback';
  const { start, shutdown } = require('../src/server');
  const { corsOrigins } = require('../auth/src/config/env');
  let child, timer, stopping = false;

  async function stop(error) {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    if (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    child?.kill();
    await shutdown();
  }

  try {
    // Only forward a listener we own, after the database checks pass.
    const server = await start({ socketOrigins: corsOrigins });
    const local = 'http://127.0.0.1:' + server.address().port;
    child = spawn('cloudflared', ['tunnel', '--url', local], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { PATH: process.env.PATH, HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE,
        SystemRoot: process.env.SystemRoot, TEMP: process.env.TEMP, TMP: process.env.TMP },
    });
    child.once('error', err => stop(err.code === 'ENOENT'
      ? new Error('Cần cài cloudflared và mở lại terminal.') : err));
    child.once('exit', () => stop(new Error('Cloudflare Tunnel đã ngắt.')));
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => stop());
    timer = setTimeout(() => stop(new Error('Cloudflare chưa kết nối sau 90 giây. Kiểm tra mạng và cổng 7844.')), 90000);

    let origin, connected = false, announced = false;
    function onLine(line) {
      if (announced || stopping) return;
      origin ||= quickOrigin(line);
      connected ||= line.includes('Registered tunnel connection');
      if (line.includes(' ERR ')) console.error(line);
      if (!origin || !connected) return;
      clearTimeout(timer);
      // HTTP and Socket.IO share this allowlist only for this process.
      corsOrigins.push(origin);
      announced = true;
      console.log('Link công khai (Ctrl+C để dừng): ' + origin);
    }
    for (const input of [child.stdout, child.stderr]) createInterface({ input }).on('line', onLine);
  } catch (error) {
    await stop(error);
  }
}

if (require.main === module) run().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { quickOrigin };
