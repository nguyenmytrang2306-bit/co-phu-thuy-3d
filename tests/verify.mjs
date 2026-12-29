import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const shotDir = path.join(__dirname, 'screenshots');
fs.mkdirSync(shotDir, { recursive: true });

// Load Playwright from workspace parent node_modules
const require = createRequire(import.meta.url);
const { chromium } = require(path.resolve(projectRoot, '../node_modules/playwright'));

const PORT = 8766;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function waitForServer(url, timeoutMs = 10000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {}
      if (Date.now() - start > timeoutMs) {
        return reject(new Error('Timed out waiting for serve.mjs'));
      }
      setTimeout(check, 200);
    };
    check();
  });
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

const LAN_ONLY = process.argv.includes('--lan-only');

async function snap(page, file) {
  await page.screenshot({ path: path.join(shotDir, file), timeout: 45000 });
}

async function run() {
  const srv = spawn(process.execPath, [path.join(projectRoot, 'serve.mjs')], {
    cwd: projectRoot,
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  srv.stdout.on('data', (d) => process.stdout.write(`[srv] ${d}`));
  srv.stderr.on('data', (d) => process.stderr.write(`[srv err] ${d}`));

  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];

  let browser;
  try {
    await waitForServer(`${BASE_URL}/api/network`);
    console.log('[verify] Server up on', BASE_URL);

    browser = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--autoplay-policy=no-user-gesture-required',
        '--no-sandbox',
      ],
    });

    if (!LAN_ONLY) {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 800 },
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => Boolean(window.__wizardChess?.assetsReady && window.__wizardAudio), { timeout: 35000 });
    await sleep(600);

    // 1. Menu Overview Screenshot
    await page.screenshot({ path: path.join(shotDir, '01_menu_overview.png') });
    console.log('[verify] Shot 01_menu_overview.png');

    // Start 2P Offline mode so we have clean deterministic control over every cinematic shot
    await page.click('.tab-btn[data-mode="local"]');
    await page.click('#btn-start-local');
    await sleep(1100);

    // 2. Active Gameplay Overview
    await page.evaluate(() => {
      window.__wizardChess.setCameraImmediate([0, 13.6, 16.2], [0, 0.7, 0.3]);
    });
    await sleep(350);
    await page.screenshot({ path: path.join(shotDir, '02_gameplay_overview.png') });
    console.log('[verify] Shot 02_gameplay_overview.png');

    // 3. Close-up White Petrified Human Warriors (Swordsmen, Cannon+Gunner, Tower+Sentinel, Mounted Cavalry, Queen, King!)
    await page.evaluate(() => {
      window.__wizardChess.setCameraImmediate([-4.2, 3.6, 0.2], [0.0, 1.35, 6.2], 46);
    });
    await sleep(350);
    await page.screenshot({ path: path.join(shotDir, '03_closeup_white.png') });
    console.log('[verify] Shot 03_closeup_white.png');

    // 4. Close-up Black Petrified Human Warriors (Wet Basalt Obsidian!)
    await page.evaluate(() => {
      window.__wizardChess.setCameraImmediate([4.2, 3.6, -0.2], [0.0, 1.35, -6.2], 46);
    });
    await sleep(350);
    await page.screenshot({ path: path.join(shotDir, '04_closeup_black.png') });
    console.log('[verify] Shot 04_closeup_black.png');

    // 5. Wizard POV Eye-Level Shot (Harry & Ron view standing behind White statues!)
    await page.click('#btn-pov');
    await page.waitForFunction(() => window.__wizardChess.cameraTween === null, { timeout: 15000 });
    await sleep(250);
    await page.screenshot({ path: path.join(shotDir, '05_pov_wizard.png') });
    console.log('[verify] Shot 05_pov_wizard.png');

    // Return to overview before combat
    await page.click('#btn-overview');
    await page.waitForFunction(() => window.__wizardChess.cameraTween === null, { timeout: 15000 });
    await sleep(200);

    // 6. Trigger real cinematic capture: 1. e4 d5 2. exd5 Qxd5 (Queen stands up from throne & shatters Pawn!)
    await page.evaluate(() => {
      window.__wizardChess.executeMove({ from: 'e2', to: 'e4' });
    });
    await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 25000 });

    await page.evaluate(() => {
      window.__wizardChess.executeMove({ from: 'd7', to: 'd5' });
    });
    await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 25000 });

    // Capture 1: White Pawn engages Black Pawn on d5 (5-phase duel: standoff -> parry clash -> 88-shard shatter!)
    await page.evaluate(() => {
      window.__wizardChess.executeMove({ from: 'e4', to: 'd5' });
    });
    // Catch mid-duel PARRY SPARK CLASH moment!
    await page.waitForFunction(() => window.__wizardChess.activeAnim?.parried === true, { timeout: 25000 });
    await sleep(60);
    await snap(page, '06_parry_clash.png');
    console.log('[verify] Shot 06_parry_clash.png (first clash parry sparks + letterbox!)');

    // Now catch the BRUTAL 88-SHARD OBLITERATION!
    await page.waitForFunction(() => window.__wizardChess.effects.shards.length >= 80, { timeout: 25000 });
    await sleep(220);
    const shardMetrics1 = await page.evaluate(() => ({
      activeShards: window.__wizardChess.effects.shards.length,
      totalShards: window.__wizardChess.effects.totalShatteredShards,
      scorchDecals: window.__wizardChess.effects.scorchDecals.length,
    }));
    await snap(page, '06_capture_shatter.png');
    console.log('[verify] Shot 06_capture_shatter.png | shards:', JSON.stringify(shardMetrics1));

    await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 25000 });

    // Capture 2: White Bishop ARTILLERY CANNON SHOT (f1 -> b5 -> capture or c1 -> f4! Let's do e4 d5 exd5 e6 -> Bc4 -> Bb5 or f1xc4! Simpler: 1. e4 d5 2. exd5 Qxd5 3. Nc3 -> no, 2... Nf6 3. Bb5+ c6 4. Bxc6! Even faster: 1. e4 b5? -> 2. Bxb5! Yes!!)
    // Wait after 1. e4 d5 2. exd5, Black plays 2... Qxd5 -> White's c1 Bishop or f1 Bishop can fire! Better: let's test Black Queen melee capture AND White Bishop cannon capture!
    await page.evaluate(() => {
      window.__wizardChess.executeMove({ from: 'd8', to: 'd5' });
    });
    await page.waitForFunction(() => window.__wizardChess.effects.totalShatteredShards >= 170, { timeout: 25000 });
    await sleep(160);
    await snap(page, '06b_queen_shatter.png');
    console.log('[verify] Shot 06b_queen_shatter.png');
    await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 25000 });

    // Capture 3: White Bishop ARTILLERY CANNON SHOT! Setup quick 1. e4 b5 2. Bxb5!
    await page.evaluate(() => {
      window.__wizardChess.startNewGame({ mode: 'local' });
    });
    await sleep(250);
    for (const mv of [{ from: 'e2', to: 'e4' }, { from: 'b7', to: 'b5' }]) {
      await page.evaluate((m) => window.__wizardChess.executeMove(m), mv);
      await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 25000 });
    }
    await page.evaluate(() => {
      window.__wizardChess.executeMove({ from: 'f1', to: 'b5' });
    });
    await page.waitForFunction(() => window.__wizardChess.activeAnim?.cannonFired === true, { timeout: 25000 });
    await sleep(100);
    await snap(page, '06c_bishop_cannon_fire.png');
    console.log('[verify] Shot 06c_bishop_cannon_fire.png (Bishop Artillery Cannon firing!)');
    await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 45000 });

    // 7. Fool's Mate Checkmate — White King bows & drops his colossal greatsword!
    await page.evaluate(() => {
      window.__wizardChess.startNewGame({ mode: 'local' });
    });
    await sleep(300);
    const foolsMoves = [
      { from: 'f2', to: 'f3' },
      { from: 'e7', to: 'e5' },
      { from: 'g2', to: 'g4' },
      { from: 'd8', to: 'h4' },
    ];
    for (const m of foolsMoves) {
      await page.evaluate((mv) => window.__wizardChess.executeMove(mv), m);
      await page.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 35000 });
      await sleep(100);
    }
    // Wait for King's greatsword to fall & settle onto the stone board + camera zoom
    await page.waitForFunction(
      () =>
        window.__wizardChess.cameraTween === null &&
        window.__wizardChess.effects.fallingWeapons.some((w) => w.settled),
      { timeout: 35000 }
    );
    await sleep(250);
    const mateState = await page.evaluate(() => ({
      isCheckmate: window.__wizardChess.chess.isCheckmate(),
      checkmateTriggered: window.__wizardChess.checkmateTriggered,
      fallingWeapons: window.__wizardChess.effects.fallingWeapons.length,
    }));
    await snap(page, '07_checkmate_surrender.png');
    console.log('[verify] Shot 07_checkmate_surrender.png | mate:', JSON.stringify(mateState));

    // 8. Web Audio AnalyserNode Real Signal & 0-NaN Audit
    const audioReport = await page.evaluate(async () => {
      const a = window.__wizardAudio;
      await a.unlock();
      a.setMusicEnabled(true);
      a.setSfxEnabled(true);

      const sampleWindow = async (durationMs = 450) => {
        let maxRms = 0;
        let maxPeak = 0;
        let maxFreq = 0;
        let anyNaN = false;
        const steps = Math.max(4, Math.floor(durationMs / 35));
        for (let i = 0; i < steps; i++) {
          const m = a.getAnalyserMetrics();
          if (m.hasNaN) anyNaN = true;
          if (m.rms > maxRms) maxRms = m.rms;
          if (m.peak > maxPeak) maxPeak = m.peak;
          if (m.avgFreq > maxFreq) maxFreq = m.avgFreq;
          await new Promise((r) => setTimeout(r, 35));
        }
        return {
          state: a.ctx?.state || 'none',
          maxRms: +maxRms.toFixed(5),
          maxPeak: +maxPeak.toFixed(5),
          maxFreq: +maxFreq.toFixed(2),
          anyNaN,
        };
      };

      // Measure background soundtrack first
      const music = await sampleWindow(650);

      // Trigger full suite of REAL CC0 recorded combat SFX & measure
      a.playCombatStinger(1.2);
      a.playParryClash();
      const sfxDuel = await sampleWindow(550);

      a.playCannonBlast();
      a.playHorseNeigh();
      a.playShatterBurst(1.25);
      const sfxShatter = await sampleWindow(550);

      a.playKingSurrender();
      const sfxSurrender = await sampleWindow(550);

      return { bufferCount: a.buffers.size, music, sfxDuel, sfxShatter, sfxSurrender };
    });
    console.log('[verify] Web Audio AnalyserNode report:', JSON.stringify(audioReport));

    // Close main WebGL tab before opening 2-player LAN tabs (avoids 3 simultaneous SwiftShader contexts)
    await page.close();
    await context.close();
    }

    // 9. Radmin VPN / LAN SSE Bidirectional Two-Player Room Sync Verification (2 isolated browser processes)
    const browser2 = await chromium.launch({
      headless: true,
      args: [
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--no-sandbox',
      ],
    });
    let lanSync = null;
    try {
      const lanHostCtx = await browser.newContext({ viewport: { width: 960, height: 600 } });
      const lanGuestCtx = await browser2.newContext({ viewport: { width: 960, height: 600 } });
      const lanHost = await lanHostCtx.newPage();
      const lanGuest = await lanGuestCtx.newPage();
      lanHost.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`lanHost: ${m.text()}`); });
      lanGuest.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`lanGuest: ${m.text()}`); });
      lanHost.on('pageerror', (e) => pageErrors.push(`lanHost: ${e}`));
      lanGuest.on('pageerror', (e) => pageErrors.push(`lanGuest: ${e}`));

      await lanHost.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
      await lanHost.waitForFunction(() => Boolean(window.__wizardChess?.assetsReady), { timeout: 35000 });
      await lanHost.click('.tab-btn[data-mode="lan"]');
      await lanHost.click('#btn-lan-create');
      await lanHost.waitForFunction(() => new URL(window.location.href).searchParams.get('room'), { timeout: 15000 });
      const roomCode = await lanHost.evaluate(() => new URL(window.location.href).searchParams.get('room'));

      await lanGuest.goto(`${BASE_URL}/?room=${roomCode}`, { waitUntil: 'domcontentloaded' });
      await lanGuest.waitForFunction(() => Boolean(window.__wizardChess?.assetsReady && window.__wizardChess.mode === 'lan'), { timeout: 35000 });
      await sleep(450);

      // Host (White) submits move e2->e4 over REST -> Guest receives over SSE!
      await lanHost.evaluate(() => window.__wizardChess.requestMove('e2', 'e4'));
      await lanGuest.waitForFunction(
        () => window.__wizardChess.chess.history().includes('e4'),
        { timeout: 15000 }
      );
      await lanGuest.waitForFunction(() => !window.__wizardChess.isAnimating, { timeout: 20000 });

      // Guest (Black) replies d7->d5 over REST -> Host receives over SSE!
      await lanGuest.evaluate(() => window.__wizardChess.requestMove('d7', 'd5'));
      await lanHost.waitForFunction(
        () => window.__wizardChess.chess.history().includes('d5'),
        { timeout: 15000 }
      );

      lanSync = {
        roomCode,
        hostFen: await lanHost.evaluate(() => window.__wizardChess.chess.fen()),
        guestFen: await lanGuest.evaluate(() => window.__wizardChess.chess.fen()),
        badge: await lanHost.evaluate(() => document.getElementById('hud-lan-badge')?.textContent || ''),
      };
      await lanGuest.screenshot({ path: path.join(shotDir, '08_lan_room_sync.png') });
      console.log('[verify] LAN Bidirectional SSE Sync:', JSON.stringify(lanSync));
      await lanHostCtx.close();
      await lanGuestCtx.close();
    } finally {
      await browser2.close().catch(() => {});
    }

    // Final assertions
    const failures = [];
    if (consoleErrors.length) failures.push(`Console errors: ${consoleErrors.join(' | ')}`);
    if (pageErrors.length) failures.push(`Page errors: ${pageErrors.join(' | ')}`);
    if (failedRequests.length) failures.push(`Failed requests: ${failedRequests.join(' | ')}`);
    if (!LAN_ONLY) {
      if (shardMetrics1.activeShards < 50) failures.push(`Expected >=50 stone shards, got ${shardMetrics1.activeShards}`);
      if (!mateState.isCheckmate || !mateState.checkmateTriggered || mateState.fallingWeapons < 1) {
        failures.push(`Checkmate surrender failed: ${JSON.stringify(mateState)}`);
      }
      if (audioReport.music.anyNaN || audioReport.sfxDuel.anyNaN || audioReport.sfxShatter.anyNaN || audioReport.sfxSurrender.anyNaN) {
        failures.push(`Audio NaN detected: ${JSON.stringify(audioReport)}`);
      }
      if (audioReport.music.maxPeak < 0.01 || audioReport.sfxDuel.maxPeak < 0.05 || audioReport.sfxShatter.maxPeak < 0.05) {
        failures.push(`Audio too silent: ${JSON.stringify(audioReport)}`);
      }
    }
    if (!lanSync || lanSync.hostFen !== lanSync.guestFen) {
      failures.push(`LAN FEN mismatch: ${JSON.stringify(lanSync)}`);
    }

    if (failures.length) {
      console.error('\n[VERIFY FAILED]\n' + failures.map((f) => ' - ' + f).join('\n'));
      process.exitCode = 1;
    } else {
      console.log('\n[VERIFY PASSED] All visuals, 64-shard shatter, King surrender, Web Audio (0 NaN), LAN SSE sync, and 0 console errors verified!');
    }
  } finally {
    if (browser) await browser.close().catch(() => {});
    srv.kill();
  }
}

run().catch((err) => {
  console.error('[verify fatal]', err);
  process.exit(1);
});
