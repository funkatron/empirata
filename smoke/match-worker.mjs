/**
 * Browser smoke for the Cloudflare Worker in workers/match/, run in Wrangler's local runtime: two players in
 * two browser windows play three rounds, and each sees the other's move without reloading.
 * Run after `npm run build`: `node --test smoke/match-worker.mjs` (docs/cloudflare-app-hosting.md).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stageWorker } from '../scripts/stage-worker.mjs';
import { launchSmokeBrowser } from './browser.mjs';

process.env.WRANGLER_SEND_METRICS = 'false';
const { unstable_startWorker: startWorker } = await import('wrangler');

const ROUNDS = 3;
const WAIT = { timeout: 30_000 };

test('two players play three rounds through the Worker, each seeing the other move', { timeout: 180_000 }, async (t) => {
  await stageWorker();
  const worker = await startWorker({
    config: fileURLToPath(new URL('../workers/match/wrangler.jsonc', import.meta.url)),
    dev: {
      server: { port: 0 }, inspector: false, watch: false, liveReload: false, logLevel: 'none',
      persist: await mkdtemp(join(tmpdir(), 'empirata-worker-smoke-')),
    },
  });
  t.after(() => worker.dispose());
  await worker.ready;
  const base = new URL('/', await worker.url).href;
  const browser = await launchSmokeBrowser('chromium');
  t.after(() => browser.close());

  const errors = [];
  const reloads = { blue: 0, red: 0, earlier: 0 };
  const open = async (seat, address) => {
    // A context each, so the two windows share no storage, as two players' devices do not.
    const page = await (await browser.newContext({ viewport: { width: 1180, height: 820 } })).newPage();
    page.on('pageerror', (error) => errors.push(`${seat}: ${error.message}`));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(`${seat}: ${message.text()}`); });
    // A seat link's address changes once without a load, when the page takes the seat out of it; only loads count.
    page.on('load', () => { reloads[seat] += 1; });
    await page.goto(address);
    await page.evaluate(() => { window.empirataEndTurnGraceMs = 0; });
    return page;
  };

  const blue = await open('blue', base);
  await blue.waitForSelector('body.match-server');
  await blue.click('#gameMenu');
  await blue.check('#campaignOpponentHuman');
  await blue.click('#startCampaign');
  await blue.waitForSelector('body.live-match.your-turn');
  await blue.waitForSelector('#inviteDialog[open]');
  const redLink = await blue.inputValue('#inviteLink');
  assert.ok(redLink.startsWith(`${base}#seat=`), 'the invite link names the root');
  await blue.click('#inviteDone');

  const earlier = await open('earlier', redLink.replace('/#seat=', '/play/#seat='));
  await earlier.waitForSelector('body.live-match');
  assert.equal(earlier.url(), base, 'a link sent before the move still opens its seat');
  await earlier.close();

  const red = await open('red', redLink);
  await red.waitForSelector('body.live-match');
  assert.equal(red.url(), base, 'the seat is taken out of the address');
  assert.equal(await red.evaluate(() => document.body.classList.contains('your-turn')), false, 'Red waits for Blue');

  const round = (page) => page.locator('#round').textContent();
  const endTurn = async (mover, other) => {
    // The page drops a command while the one before it has no answer yet, and the live update can show the other
    // player's whole turn before that answer comes. So a turn is over here only when its answer has arrived.
    const answered = mover.waitForResponse((response) => new URL(response.url()).pathname === '/match/commands', WAIT);
    await mover.click('#nextRound');
    await (await answered).finished();
    await mover.waitForFunction(() => !document.body.classList.contains('your-turn'), null, WAIT);
    await other.waitForSelector('body.live-match.your-turn', WAIT);
  };
  const started = await round(blue);
  for (let played = 0; played < ROUNDS; played += 1) {
    const before = await round(blue);
    await endTurn(blue, red);
    await endTurn(red, blue);
    await blue.waitForFunction((was) => document.getElementById('round').textContent !== was, before, WAIT);
    await red.waitForFunction((was) => document.getElementById('round').textContent !== was, before, WAIT);
  }
  assert.notEqual(await round(blue), started);
  assert.equal(await round(red), await round(blue), 'both windows show the same round');
  assert.equal(reloads.blue, 1, 'Blue saw every move without reloading');
  assert.equal(reloads.red, 1, 'Red saw every move without reloading');
  assert.equal(errors.join('\n'), '', 'no page errors and no console errors');
});
