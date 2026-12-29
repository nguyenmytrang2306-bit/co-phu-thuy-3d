import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8766);
const LOCAL_URL = `http://127.0.0.1:${PORT}`;
const TOOLS_DIR = path.join(__dirname, 'tools');
const LOCAL_BIN = path.join(TOOLS_DIR, process.platform === 'win32' ? 'cloudflared.exe' : 'cloudflared');
const DOWNLOAD_URL =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';

function isServerUp() {
  return new Promise((resolve) => {
    const req = http.get(`${LOCAL_URL}/api/network`, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureCloudflared() {
  // 1. Check if cloudflared is already in PATH
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['cloudflared'], {
    stdio: 'ignore',
  });
  if (probe.status === 0) return 'cloudflared';

  // 2. Check cached local binary in tools/cloudflared.exe
  if (fs.existsSync(LOCAL_BIN) && fs.statSync(LOCAL_BIN).size > 5_000_000) {
    return LOCAL_BIN;
  }

  // 3. Download official standalone Cloudflare Tunnel binary automatically (no admin rights needed)
  console.log('\n[SETUP] Lan dau mo Share Online: dang tai cloudflared chinh hang tu Cloudflare/GitHub...');
  fs.mkdirSync(TOOLS_DIR, { recursive: true });
  const res = await fetch(DOWNLOAD_URL, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Khong tai duoc cloudflared (HTTP ${res.status}). Hay thu cai: winget install Cloudflare.cloudflared`);
  }
  const tmpPath = `${LOCAL_BIN}.tmp`;
  const totalBytes = Number(res.headers.get('content-length') || 0);
  const fileStream = fs.createWriteStream(tmpPath);
  const reader = res.body.getReader();
  let downloaded = 0;
  let lastPct = -1;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    fileStream.write(Buffer.from(value));
    downloaded += value.byteLength;
    if (totalBytes > 0) {
      const pct = Math.floor((downloaded / totalBytes) * 100);
      if (pct >= lastPct + 10 || pct === 100) {
        lastPct = pct;
        process.stdout.write(`\r[SETUP] Dang tai cloudflared... ${pct}% (${(downloaded / 1048576).toFixed(1)} MB)`);
      }
    }
  }
  await new Promise((resolve, reject) => {
    fileStream.on('finish', resolve);
    fileStream.on('error', reject);
    fileStream.end();
  });
  fs.renameSync(tmpPath, LOCAL_BIN);
  console.log('\n[SETUP] Tai xong cloudflared!\n');
  return LOCAL_BIN;
}

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', detached: true }).unref();
  } else if (process.platform === 'darwin') {
    spawn('open', [url], { stdio: 'ignore', detached: true }).unref();
  } else {
    spawn('xdg-open', [url], { stdio: 'ignore', detached: true }).unref();
  }
}

async function main() {
  const cfBin = await ensureCloudflared();

  let serverProc = null;
  if (await isServerUp()) {
    console.log(`[SERVER] Phat hien server Co Phu Thuy 3D dang chay san tren port ${PORT}.`);
  } else {
    console.log(`[SERVER] Dang khoi dong server Co Phu Thuy 3D tren port ${PORT}...`);
    serverProc = spawn(process.execPath, [path.join(__dirname, 'serve.mjs')], {
      cwd: __dirname,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stderr.on('data', (d) => process.stderr.write(d));

    let ready = false;
    for (let i = 0; i < 40; i++) {
      if (await isServerUp()) { ready = true; break; }
      await new Promise((r) => setTimeout(r, 150));
    }
    if (!ready) throw new Error('Server khong khoi dong kip tren port 8766.');
    console.log(`[SERVER] Server da san sang tai ${LOCAL_URL}/`);
  }

  console.log('[TUNNEL] Dang mo duong truyen HTTPS cong khai qua Cloudflare Tunnel...');
  const cfProc = spawn(cfBin, ['tunnel', '--protocol', 'http2', '--url', LOCAL_URL, '--no-autoupdate'], {
    cwd: __dirname,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let publicUrl = null;
  let tunnelRegistered = false;
  let announced = false;

  const announceReady = async () => {
    if (announced || !publicUrl) return;
    announced = true;
    // Wait briefly AFTER Registered tunnel connection so we NEVER poison Windows DNS negative cache!
    console.log(`[TUNNEL] Da ket noi Cloudflare Edge (${publicUrl}) — dang doi DNS 5 giay...`);
    await new Promise((r) => setTimeout(r, 5000));

    let live = false;
    for (let i = 0; i < 6; i++) {
      try {
        const r = await fetch(`${publicUrl}/api/network`, { signal: AbortSignal.timeout(3000) });
        if (r.ok) { live = true; break; }
      } catch {}
      await new Promise((r) => setTimeout(r, 2000));
    }

    console.log('\n====================================================================');
    console.log('  CO PHU THUY 3D - LINK CHOI ONLINE QUA INTERNET DA SAN SANG!');
    console.log('====================================================================');
    console.log(`  Link cua ban : ${publicUrl}/`);
    console.log(`  Trang thai   : ${live ? 'ONLINE (HTTPS 200 OK)' : 'San sang (neu trinh duyet bao chua thay DNS, doi 5s roi F5)'}`);
    console.log('');
    console.log('  Cach choi voi ban be:');
    console.log('   1. Trinh duyet vua tu mo link tren -> chon tab "Choi Online / LAN"');
    console.log('   2. Bam "Tao Phong"');
    console.log('   3. Bam nut "Copy Link Moi" o goc tren trai roi gui cho ban!');
    console.log('      (Ban cua may KHONG can cai Radmin VPN hay tai code gi het)');
    console.log('');
    console.log('  * LUU Y: Giu cua so den nay MO trong suot luc choi!');
    console.log('    Dong cua so nay hoac bam Ctrl+C de tat server & dong link.');
    console.log('====================================================================\n');
    if (!process.argv.includes('--no-open')) {
      openBrowser(`${publicUrl}/`);
    }
  };

  const onChunk = (chunk) => {
    const text = chunk.toString('utf8');
    if (!publicUrl) {
      const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (match) publicUrl = match[0];
    }
    if (!tunnelRegistered && /Registered tunnel connection/i.test(text)) {
      tunnelRegistered = true;
      announceReady();
    }
  };

  cfProc.stdout.on('data', onChunk);
  cfProc.stderr.on('data', onChunk);

  const cleanup = () => {
    try { cfProc.kill(); } catch {}
    try { if (serverProc) serverProc.kill(); } catch {}
    process.exit(0);
  };
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);

  cfProc.on('exit', (code) => {
    if (!publicUrl) {
      console.error(`[LOI] Cloudflare Tunnel da dung som (exit code ${code}). Hay kiem tra mang Internet.`);
    }
    if (serverProc) {
      try { serverProc.kill(); } catch {}
    }
    process.exit(code || 0);
  });
}

main().catch((err) => {
  console.error('\n[LOI]', err.message || err);
  process.exit(1);
});
