/** Browser smoke: a match server must not block local play, and a seat can be left and rejoined. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSession, storedFromSession } from '../dist/multiplayer/multiplayer-match-session.js';
import { isCoastal, updateAllKnowledge } from '../dist/engine/index.js';
import { listen } from '../scripts/multiplayer-match-server.mjs';
import { fakeAudio, skipFirstVisit, waitForAsync } from './browser.mjs';

const { chromium } = await import(process.env.EMPIRATA_PLAYWRIGHT_MODULE ?? 'playwright');

test('local play with a match server, then join, leave, and rejoin', { timeout: 120_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-local-'));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const base = `http://127.0.0.1:${server.address().port}/play/`;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    // Launch inside try: a failed launch must still close the server, or Node never exits.
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.waitForSelector('body.match-server');
    const text = id => page.locator(`#${id}`).textContent();
    const until = (expression) => page.waitForFunction(expression, null, { timeout: 30_000 });
    // Computer vs computer starts from the Lab; a player's campaign from Play, against the chosen opponent.
    const campaign = async (mode, opponent) => {
      await page.click('#gameMenu');
      if (mode === 'ai-vs-ai') {
        // Watch computers is a game on this device, even with a match server.
        await page.check('#campaignOpponentWatch');
        await page.click('#startCampaign');
        await page.waitForSelector('body.cvc');
        assert.equal(await page.locator('body.live-match').count(), 0);
        return;
      }
      if (opponent) await page.check(`#campaignOpponent${opponent === 'human' ? 'Human' : 'Computer'}`);
      await page.click('#startCampaign');
    };
    const advanceOne = async () => {
      const before = await text('round');
      await page.click('#advanceRounds');
      await page.waitForFunction(was => document.getElementById('round').textContent !== was, before);
    };

    // No seat: computer vs computer advances, and diagnostics say so.
    await campaign('ai-vs-ai');
    await advanceOne();
    const localRound = await text('round');
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    assert.equal(await page.locator('#leaveMatch').isVisible(), false);
    await page.click('#copyDiagnostics');
    await until(() => document.getElementById('diagnosticsText').value.includes('No match joined.'));
    await page.keyboard.press('Escape');

    // The local game survives a reload, once it is saved.
    await waitForAsync(page, async round => (await (await import('/engine/index.js')).loadLocal())?.round === round,
      Number(localRound), { what: 'the local game to be saved' });
    await page.reload();
    await page.waitForSelector('body.match-server');
    await until(() => document.getElementById('scenarioName').textContent.includes('COMPUTER'));
    assert.equal(await text('round'), localRound);
    // Keep a copy, so the Saved tab has a local game to load during the match.
    await page.click('#gameMenu');
    await page.click('#gameTabSaved');
    await page.click('#savedGamesList button[data-saved="menu:current"]');
    await page.click('#savedGamesList [role="menu"] [data-saved="copy:current"]');
    await page.locator('#savedGamesList button[data-saved^="load:"]').first().waitFor();
    await page.keyboard.press('Escape');

    // Join a match, on a seed the local game does not have.
    await page.click('#gameMenu');
    await page.check('#campaignOpponentComputer');
    await page.click('#campaignMore summary');
    await page.selectOption('#campaignSeedSource', 'custom');
    await page.fill('#campaignSeed', '4242');
    await page.click('#startCampaign');
    await page.waitForSelector('body.live-match.your-turn');
    assert.equal(await text('scenarioName'), 'LIVE MATCH');
    // A seat keeps Undo in its place but cannot use it, and has no observer controls.
    assert.ok(await page.locator('#undoButton').isVisible(), 'Undo keeps its slot in a live match');
    assert.ok(await page.locator('#undoButton').isDisabled(), 'Undo is off in a live match');
    assert.ok(await page.locator('#observerActions').isHidden(), 'a seat has no Play or +N');
    // A match has no local files or lab: import, export and the lab list leave the menu; the seed stays.
    await page.click('#gameMenu');
    await page.waitForSelector('#gameMenuDialog[open]');
    assert.ok(await page.locator('#gameTabLab').isHidden(), 'no Lab in a live match');
    await page.click('#gameTabSaved');
    for (const id of ['importSave', 'exportSave'])
      assert.ok(await page.locator(`#${id}`).isHidden(), `${id} is not offered in a live match`);
    await page.click('#gameTabSettings');
    assert.ok(await page.locator('#importMapRecipe').isHidden(), 'importMapRecipe is not offered in a live match');
    assert.ok(await page.locator('#copyMapSeed').isVisible(), 'the map seed can still be copied');
    // Copy seed and Export recipe give the match's map, not the local game kept for later.
    assert.equal(await text('copyMapSeedValue'), ' · 4242');
    const [recipeDownload] = await Promise.all([page.waitForEvent('download'), page.click('#exportMapRecipe')]);
    assert.equal(JSON.parse(await readFile(await recipeDownload.path(), 'utf8')).seed, 4242);
    // After a reload the Play tab's map fields still show the match's map, not the local game's.
    await page.reload();
    await page.waitForSelector('body.live-match');
    await until(() => document.getElementById('scenarioName').textContent === 'LIVE MATCH');
    await page.click('#gameMenu');
    await page.waitForSelector('#gameMenuDialog[open]');
    // (Seed keeps the player's setting, which a reload resets to Random; the field still shows the seed.)
    assert.equal(await page.inputValue('#campaignSeed'), '4242', 'Play shows the match\'s seed while seated');
    await page.keyboard.press('Escape');
    // Exporting closes the Game menu, as other file actions do.
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    assert.ok(await page.locator('#copySeatLink').isVisible(), 'this seat\'s link can be copied');
    assert.ok(await page.locator('#inviteRow').isHidden(), 'no one to invite in a match against the computer');
    for (const id of ['resultExport', 'endgameExport'])
      assert.ok(await page.locator(`#${id}`).isHidden(), `${id} is not offered in a live match`);
    await page.keyboard.press('Escape');

    // Loading a local game asks first; cancelling stays in the match.
    const loadLocalGame = async () => {
      await page.click('#gameMenu');
      await page.click('#gameTabSaved');
      await page.locator('#savedGamesList button[data-saved^="load:"]').first().click();
    };
    await loadLocalGame();
    await page.waitForSelector('#leaveDialog[open]');
    const link = await page.inputValue('#leaveLink');
    assert.equal(new URL(link).pathname, '/');
    await page.click('#leaveCancel');
    assert.equal(await text('scenarioName'), 'LIVE MATCH');

    // Leave: the local game returns, stays after a reload, and plays. Leaving during the End turn grace
    // period drops it: the local game is not left with a pending End turn.
    await page.evaluate(() => { window.empirataEndTurnGraceMs = 600000; });
    await page.click('#nextRound');
    await page.waitForSelector('#undoEndTurn', { state: 'visible' });
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    await page.click('#leaveMatch');
    await page.click('#leaveConfirm');
    assert.equal(await page.locator('body.live-match').count(), 0);
    assert.ok(await page.locator('#undoEndTurn').isHidden(), 'leaving drops the pending End turn');
    assert.ok(await page.locator('#nextRound').isEnabled(), 'End turn is ready in the local game');
    assert.equal(await text('round'), localRound);
    assert.match(await text('nextRound'), /End turn/);
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    assert.match(await text('copyMapSeedValue'), /^ · \d+$/);
    assert.notEqual(await text('copyMapSeedValue'), ' · 4242', 'after leaving, Copy seed names the local game\'s seed');
    await page.keyboard.press('Escape');
    await advanceOne();
    await page.reload();
    await page.waitForSelector('body.match-server');
    // A kept seat would mark the page live-match at start-up, before the local game shows.
    await until(() => document.getElementById('scenarioName').textContent.includes('COMPUTER'));
    assert.equal(await page.locator('body.live-match').count(), 0);

    // A seat link names the site root. On this server the webpage is there: it forwards the link to the game, which rejoins.
    await page.goto(link);
    await page.waitForSelector('body.live-match');
    await until(() => document.getElementById('scenarioName').textContent === 'LIVE MATCH');

    // Asked to leave by loading a local game: confirming goes on to that game.
    await loadLocalGame();
    await page.click('#leaveConfirm');
    await until(() => document.getElementById('scenarioName').textContent.includes('COMPUTER'));
    await advanceOne();

    // A bad link shows an error and can be left.
    await page.goto(`${base}#seat=not-a-seat`);
    await until(() => document.getElementById('turnStatus').title === 'Match not loaded');
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    await page.click('#leaveMatch');
    await page.click('#leaveConfirm');
    await until(() => document.getElementById('scenarioName').textContent.includes('COMPUTER'));
    await advanceOne();
    assert.deepEqual(errors, []);

    const noticePage = await browser.newPage();
    await noticePage.goto(base);
    await noticePage.waitForSelector('body.match-server');
    await noticePage.click('#gameMenu');
    await noticePage.check('#campaignOpponentHuman');
    await noticePage.click('#startCampaign');
    // The invite sheet opens with Red's link, focused on Copy; Copy answers in the reserved status line.
    await noticePage.waitForSelector('#inviteDialog[open]');
    const redLink = await noticePage.inputValue('#inviteLink');
    assert.equal(new URL(redLink).pathname, '/');
    assert.equal(await noticePage.evaluate(() => document.activeElement?.id), 'inviteCopy');
    const statusBox = await noticePage.locator('#inviteStatus').boundingBox();
    await noticePage.click('#inviteCopy');
    await noticePage.waitForFunction(() => document.getElementById('inviteStatus').textContent.trim() !== '');
    assert.deepEqual(await noticePage.locator('#inviteStatus').boundingBox(), statusBox, 'the status line was already there');
    await noticePage.click('#inviteDone');
    assert.equal(await noticePage.locator('#inviteDialog[open]').count(), 0);
    await noticePage.waitForSelector('#inspector [data-produce="army"]');
    // Settings › This match keeps the link for Red, beside this seat's own link, also after a reload.
    const settingsLinks = async () => {
      await noticePage.click('#gameMenu');
      await noticePage.click('#gameTabSettings');
      const shown = {
        red: await noticePage.locator('#inviteRowLink').textContent(),
        redRow: await noticePage.locator('#inviteRow').isVisible(),
        seatCopy: await noticePage.locator('#copySeatLink').isVisible(),
      };
      await noticePage.keyboard.press('Escape');
      return shown;
    };
    assert.deepEqual(await settingsLinks(), { red: redLink, redRow: true, seatCopy: true });
    await noticePage.reload();
    await noticePage.waitForSelector('#inspector [data-produce="army"]');
    assert.deepEqual(await settingsLinks(), { red: redLink, redRow: true, seatCopy: true });
    assert.equal(await noticePage.locator('#inviteDialog[open]').count(), 0, 'the sheet opens only when the match is made');
    // Red's seat is not sent the map (its seed would show the whole starting map), so This map is not offered.
    const redContext = await browser.newContext();
    const red = await redContext.newPage();
    // Red has a local game of its own first, whose map fills Play.
    const redLocalSeed = '777';
    await red.goto(base);
    await red.waitForSelector('body.match-server');
    await red.click('#gameMenu');
    await red.check('#campaignOpponentWatch');
    await red.click('#campaignMore summary');
    await red.selectOption('#campaignSeedSource', 'custom');
    await red.fill('#campaignSeed', redLocalSeed);
    await red.click('#startCampaign');
    await red.waitForSelector('body.cvc');
    await red.goto(redLink);
    await red.waitForSelector('body.live-match');
    await red.click('#gameMenu');
    // Seated, Play does not pass the local game's seed off as the match's.
    if (await red.inputValue('#campaignSeedSource') === 'custom')
      assert.notEqual(await red.inputValue('#campaignSeed'), redLocalSeed, 'Red\'s Play does not show the local game\'s seed');
    await red.click('#gameTabSettings');
    for (const id of ['thisMapHeading', 'copyMapSeed', 'exportMapRecipe', 'inviteRow'])
      assert.ok(await red.locator(`#${id}`).isHidden(), `Red's Settings has no ${id}`);
    assert.ok(await red.locator('#copySeatLink').isVisible());
    await redContext.close();
    // A blocked click shows a notice only while the original order is in flight.
    const previousMessage = await noticePage.locator('#toast').textContent();
    const blockedMessage = 'The last command is still being sent.';
    const commandGate = Promise.withResolvers();
    const commandStarted = Promise.withResolvers();
    await noticePage.route('**/match/commands', async route => {
      commandStarted.resolve();
      await commandGate.promise;
      await route.continue();
    }, { times: 1 });
    try {
      await noticePage.click('#inspector [data-produce="army"]');
      await commandStarted.promise;
      await noticePage.click('#nextRound');
      await noticePage.waitForFunction(message => document.getElementById('toast').textContent === message, blockedMessage);
    } finally {
      commandGate.resolve();
    }
    await noticePage.waitForFunction(message => document.getElementById('toast').textContent === message, previousMessage);
    assert.equal(await noticePage.getAttribute('#inspector [data-produce="army"]', 'aria-pressed'), 'true');

    // Plan 4.3: End turn in a live match waits out the grace period; undoing it sends nothing to the server.
    const sent = [];
    noticePage.on('request', request => { if (request.url().endsWith('/match/commands')) sent.push(request.postData() ?? ''); });
    await noticePage.evaluate(() => { window.empirataEndTurnGraceMs = 600000; });
    await noticePage.click('#nextRound');
    await noticePage.waitForSelector('#undoEndTurn', { state: 'visible' });
    assert.match(await noticePage.locator('#mapBusy').innerText(), /Turn ended\.\s*Red has not moved yet\./);
    // The turn is closed: an order during the grace period is not sent.
    const sentBefore = sent.length;
    await noticePage.click('#inspector [data-produce="fighter"]');
    assert.equal(sent.length, sentBefore, 'no command is sent during the grace period');
    assert.equal(await noticePage.getAttribute('#inspector [data-produce="army"]', 'aria-pressed'), 'true', 'production is unchanged');
    await noticePage.click('#undoEndTurn');
    await noticePage.waitForSelector('#undoEndTurn', { state: 'hidden' });
    assert.ok(await noticePage.locator('#nextRound').isEnabled(), 'End turn is back after Undo end turn');
    // A seat can also undo End turn with Ctrl+Z, though Undo is otherwise off in a live match.
    await noticePage.click('#nextRound');
    await noticePage.waitForSelector('#undoEndTurn', { state: 'visible' });
    await noticePage.locator('#map').focus();
    await noticePage.keyboard.press('Control+z');
    await noticePage.waitForSelector('#undoEndTurn', { state: 'hidden' });
    assert.deepEqual(sent.filter(body => body.includes('endTurn')), [], 'an undone End turn is never sent');
    // Red is waiting in another browser with sound on: Blue's End turn should reach it as a sound.
    const listening = await browser.newContext();
    await listening.addInitScript(fakeAudio);
    const listener = await listening.newPage();
    await listener.goto(redLink);
    await listener.waitForSelector('body.live-match');
    await listener.locator('#map').click();
    assert.equal(await listener.evaluate(() => document.body.classList.contains('your-turn')), false, 'Red waits for Blue');
    const heardBefore = await listener.evaluate(() => window.soundStarts);
    // When the grace period runs out, End turn is sent once.
    await noticePage.evaluate(() => { window.empirataEndTurnGraceMs = 50; });
    await noticePage.click('#nextRound');
    await noticePage.waitForFunction(() => document.getElementById('undoEndTurn').hidden);
    await noticePage.waitForFunction(() => !document.body.classList.contains('your-turn'));
    assert.equal(sent.filter(body => body.includes('endTurn')).length, 1, 'End turn is sent after the grace period');
    await listener.waitForSelector('body.live-match.your-turn', { timeout: 30_000 });
    assert.ok(await listener.evaluate(() => window.soundStarts) > heardBefore, 'the turn arriving plays a sound for the waiting seat');
    await listening.close();
    // Waiting for the other side: the turn state takes End turn's slot, which keeps its size; Undo stays, off.
    const waiting = await noticePage.evaluate(() => {
      const end = document.getElementById('nextRound');
      return { visibility: getComputedStyle(end).visibility, width: end.getBoundingClientRect().width };
    });
    assert.equal(waiting.visibility, 'hidden', 'End turn gives way while waiting');
    assert.ok(waiting.width > 0, 'End turn keeps its slot while waiting');
    assert.ok(await noticePage.locator('#turnStatus').isVisible(), 'the turn state shows in the slot');
    assert.ok(await noticePage.locator('#undoButton').isVisible() && await noticePage.locator('#undoButton').isDisabled(), 'Undo is dimmed in place');

    // One seat open in two tabs: ending the turn in one drops the other's pending End turn.
    const tabs = await browser.newContext();
    const first = await tabs.newPage();
    await first.goto(base);
    await first.waitForSelector('body.match-server');
    await first.click('#gameMenu');
    await first.check('#campaignOpponentHuman');
    await first.click('#startCampaign');
    await first.waitForSelector('body.live-match.your-turn');
    await first.click('#inviteDone');
    await first.click('#gameMenu');
    await first.click('#gameTabSettings');
    await first.click('#leaveMatch');
    await first.waitForSelector('#leaveDialog[open]');
    const seatLink = await first.inputValue('#leaveLink');
    await first.click('#leaveCancel');
    const second = await tabs.newPage();
    await second.goto(seatLink);
    await second.waitForSelector('body.live-match.your-turn');
    const firstSent = [];
    first.on('request', request => { if (request.url().endsWith('/match/commands')) firstSent.push(request.postData() ?? ''); });
    await first.evaluate(() => { window.empirataEndTurnGraceMs = 600000; });
    await first.click('#nextRound');
    await first.waitForSelector('#undoEndTurn', { state: 'visible' });
    await second.evaluate(() => { window.empirataEndTurnGraceMs = 0; });
    await second.click('#nextRound');
    await second.waitForFunction(() => !document.body.classList.contains('your-turn'), null, { timeout: 30_000 });
    await first.waitForFunction(() => !document.body.classList.contains('your-turn'), null, { timeout: 30_000 });
    assert.ok(await first.locator('#undoEndTurn').isHidden(), 'a turn ended in another tab drops the pending End turn');
    assert.ok(await first.locator('#undoButton').isDisabled(), 'Undo is off once the turn has passed');
    assert.doesNotMatch(await first.locator('#undoButton').getAttribute('aria-label') ?? '', /^Undo end turn/);
    assert.deepEqual(firstSent.filter(body => body.includes('endTurn')), [], 'the dropped End turn is never sent');
    await tabs.close();
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    server.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a live match that ends says who won and shows the whole world', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-end-')), link = 'b'.repeat(43);
  const { session } = createSession('11111111-1111-4111-8111-111111111111', { layout: 'islands', algorithm: 'organic-v1',
    density: 'sparse', seed: 11, opponent: 'computer', grade: 1, email: null }, { blue: link, red: null });
  session.game.classicResignPending = { computer: 'red', human: 'blue', round: 1 };
  const cities = session.game.cities.filter(city => city.owner).length;
  await writeFile(join(directory, `${session.id}.json`), JSON.stringify(storedFromSession(session)));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/#seat=${link}`);
    await page.click('#resignAccept');
    await page.getByRole('dialog', { name: 'You won' }).waitFor({ state: 'visible' });
    await page.click('#endgameInspect');
    assert.equal(await page.getByLabel('Map shows').inputValue(), 'world');
    assert.equal(await page.locator('#cityCount').textContent(), String(cities));
    assert.ok(await page.locator('#nextRound').isDisabled());
    await page.click('#gameMenu');
    await page.click('#gameTabSaved');
    assert.match(await page.locator('#serviceRecord tbody').innerText(), /Computer grade 1\s+1\s+1\s+0\s+0/);
    await page.keyboard.press('Escape');
    // The result is still there after coming back to the match.
    await page.reload();
    await page.getByRole('dialog', { name: 'You won' }).waitFor({ state: 'visible' });
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('in a live match the stack picker shows a port as a port, whatever the local game has on that square', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-port-')), link = 'c'.repeat(43);
  const { session } = createSession('22222222-2222-4222-8222-222222222222', { layout: 'islands', algorithm: 'organic-v1',
    density: 'sparse', seed: 11, opponent: 'computer', grade: 1, email: null }, { blue: link, red: null });
  const { game } = session, home = game.cities.find(city => city.owner === 'blue').position;
  assert.ok(isCoastal(game, home), 'the home on this map is a port');
  game.units.push({ id: `u${game.nextId++}`, owner: 'blue', kind: 'army', position: { ...home }, damage: 0, spent: 0,
    fuel: null, order: { kind: 'none' }, aboard: null });
  updateAllKnowledge(game);
  await writeFile(join(directory, `${session.id}.json`), JSON.stringify(storedFromSession(session)));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const url = `http://127.0.0.1:${server.address().port}/play/`;
    // The local game kept for later is all land, so no city on it is a port.
    await page.goto(url);
    await page.waitForFunction(() => window.empirataMapPaintProbe);
    await page.evaluate(async () => {
      const engine = await import('/engine/index.js'), local = engine.makeRulesLab();
      local.tiles.fill('land');
      await engine.saveLocally(local);
    });
    await page.goto(`${url}#seat=${link}`);
    await page.reload();
    await page.waitForSelector('body.live-match');
    await page.waitForFunction(() => document.querySelector('#round').textContent === '1');
    await page.evaluate(at => window.empirataMapPaintProbe.selectMapCell(at), home);
    const city = page.locator('#stackChoices button[data-pick^="city:"]');
    await city.waitFor({ state: 'visible' });
    assert.match(await city.innerText(), /Blue port/);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('a match after watching two computers takes orders and draws its own whole map', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-watched-')), link = 'd'.repeat(43);
  const { session } = createSession('33333333-3333-4333-8333-333333333333', { layout: 'islands', algorithm: 'organic-v1',
    density: 'sparse', seed: 11, opponent: 'computer', grade: 1, email: null }, { blue: link, red: null });
  const { game } = session, WATCHED_WIDTH = 30, WATCHED_HEIGHT = 18;
  // Land beyond the edge of the smaller map that was watched, with land beside it to send the army to.
  const land = (x, y) => game.tiles[y * game.width + x] === 'land' && !game.cities.some(city => city.position.x === x && city.position.y === y);
  const index = game.tiles.findIndex((_, i) => {
    const x = i % game.width, y = (i - x) / game.width;
    return x > WATCHED_WIDTH && x < game.width - 2 && y > WATCHED_HEIGHT && y < game.height - 1 && land(x, y) && land(x + 1, y);
  });
  const at = { x: index % game.width, y: Math.floor(index / game.width) };
  game.units.push({ id: `u${game.nextId++}`, owner: 'blue', kind: 'army', position: { ...at }, damage: 0, spent: 0,
    fuel: null, order: { kind: 'none' }, aboard: null });
  updateAllKnowledge(game);
  await writeFile(join(directory, `${session.id}.json`), JSON.stringify(storedFromSession(session)));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const url = `http://127.0.0.1:${server.address().port}/play/`;
    await page.goto(url);
    await page.waitForSelector('body.match-server');
    await page.click('#gameMenu');
    await page.check('#campaignOpponentWatch');
    await page.locator('details:has(#campaignSize) > summary').click();
    await page.selectOption('#campaignSize', 'tiny');
    await page.click('#startCampaign');
    await page.waitForSelector('body.cvc');
    await waitForAsync(page, async () => (await (await import('/engine/index.js')).loadLocal())?.scenario === 'ai-vs-ai',
      null, { what: 'the watched game to be saved' });
    await page.goto(`${url}#seat=${link}`);
    await page.reload();
    await page.waitForSelector('body.live-match');

    // The army and the empty city both wait for orders, and Next goes through them.
    await page.waitForFunction(() => document.querySelector('#awaitingCount').textContent === '2');
    assert.equal(await page.getByRole('button', { name: /^Next 2/ }).isEnabled(), true);
    await page.evaluate(to => window.empirataMapPaintProbe.selectMapCell(to), at);
    await page.getByRole('button', { name: 'Move To' }).click();
    await page.evaluate(to => window.empirataMapPaintProbe.selectMapCell(to), { x: at.x + 1, y: at.y });
    await page.locator('#orderConfirm').waitFor({ state: 'visible' });
    await page.click('#targetCancel');

    // Terrain past the watched map's edge is drawn: land is green, unexplored squares are nearly black.
    const green = await page.evaluate(to => {
      const probe = window.empirataMapPaintProbe, map = document.querySelector('#map');
      probe.centerOn(to); probe.paintOnce();
      const camera = probe.camera(), ratio = map.width / map.clientWidth;
      const x = (map.clientWidth / 2 + (to.x + 1.5 - camera.centerX) * camera.tileSize) * ratio;
      const y = (map.clientHeight / 2 + (to.y + 0.5 - camera.centerY) * camera.tileSize) * ratio;
      return map.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data[1];
    }, at);
    assert.ok(green > 60, `the land beside the army is drawn (green ${green})`);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('a campaign on the server comes back in a tab that has lost its own memory, until the player leaves it', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-remembered-'));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    // Pages of one context share the device's storage and each have their own session storage, as tabs do.
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const url = `http://127.0.0.1:${server.address().port}/play/`;
    const open = async () => {
      const page = await context.newPage();
      await page.goto(url);
      await page.waitForSelector('body.match-server');
      return page;
    };
    const seatLink = page => page.locator('#leaveLink').inputValue();
    const first = await open();
    await first.click('#gameMenu');
    await first.click('#startCampaign');
    await first.waitForSelector('body.live-match');
    await first.close();

    const second = await open();
    await second.waitForSelector('body.live-match');
    await second.click('#gameMenu');
    await second.click('#gameTabSettings');
    await second.click('#leaveMatch');
    assert.match(await seatLink(second), /#seat=/);
    await second.click('#leaveConfirm');
    await second.waitForFunction(() => !document.body.classList.contains('live-match'));
    await second.close();

    const third = await open();
    await third.waitForFunction(() => document.querySelector('#toast').textContent.length > 0);
    assert.equal(await third.locator('body.live-match').count(), 0, 'a match that was left stays left');

    // A match the server no longer has must not lock the player out of the game on the device.
    await third.evaluate(() => localStorage.setItem('empirata.lastSeat', 'x'.repeat(43)));
    await third.close();
    const fourth = await open();
    await fourth.waitForFunction(() => document.querySelector('#toast').textContent.length > 0);
    assert.equal(await fourth.locator('body.live-match').count(), 0);
    assert.equal(await fourth.evaluate(() => localStorage.getItem('empirata.lastSeat')), null);
    assert.ok(await fourth.locator('#nextRound').isEnabled());
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('matches you left are listed in Saved, open again, switch with the Leave question, and can be removed', { timeout: 90_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-left-'));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForSelector('body.match-server');
    const openSaved = async () => {
      await page.click('#gameMenu');
      await page.click('#gameTabSaved');
    };
    const list = page.locator('#matchesLeftList');
    const rows = list.getByRole('listitem');
    const startMatch = async layout => {
      await page.click('#gameMenu');
      await page.check(`input[name="campaignLayout"][value="${layout}"]`);
      await page.click('#startCampaign');
      await page.waitForSelector('body.live-match.your-turn');
    };
    const leave = async () => {
      await page.click('#leaveConfirm');
      await page.waitForFunction(() => !document.body.classList.contains('live-match'));
    };
    const seatToken = () => page.evaluate(() => sessionStorage.getItem('empirata.seat'));

    await openSaved();
    assert.equal(await page.locator('#matchesLeft').isVisible(), false, 'nothing was left, so there is no section');
    await page.keyboard.press('Escape');

    // Leave one match: the dialog says where it goes, and it comes back after a reload.
    await startMatch('islands');
    const islands = await seatToken();
    await openSaved();
    assert.equal(await page.locator('#matchesLeft').isVisible(), false, 'the match being played is not one you left');
    await page.click('#gameTabSettings');
    await page.click('#leaveMatch');
    assert.match(await page.locator('#leaveDetail').textContent(), /Saved/);
    await leave();
    assert.match(await page.locator('#toast').textContent(), /Return to it from Game › Saved/);
    await page.reload();
    await page.waitForSelector('body.match-server');
    await openSaved();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Blue against the computer · Islands.*Round 1 ·/);
    assert.ok(!(await page.content()).includes(islands), 'the page does not hold the seat token');
    await list.getByRole('button', { name: /^Open / }).click();
    await page.waitForSelector('body.live-match.your-turn');
    assert.equal(await seatToken(), islands);

    // A match started from inside another one replaces it: the first is listed, not lost, and its pending
    // End turn is dropped rather than sent to the new match.
    await page.evaluate(() => { window.empirataEndTurnGraceMs = 600000; });
    await page.click('#nextRound');
    await page.waitForSelector('#undoEndTurn', { state: 'visible' });
    await page.click('#gameMenu');
    await page.check('input[name="campaignLayout"][value="continents"]');
    await page.click('#startCampaign');
    await page.waitForFunction(token => sessionStorage.getItem('empirata.seat') !== token, islands);
    await page.waitForSelector('body.live-match.your-turn');
    assert.ok(await page.locator('#undoEndTurn').isHidden(), 'the End turn waiting in the first match is dropped');

    // Switch while seated: Cancel stays, confirming changes places.
    const continents = await seatToken();
    assert.notEqual(continents, islands);
    await page.click('#nextRound');
    await page.waitForSelector('#undoEndTurn', { state: 'visible' });
    await openSaved();
    await list.getByRole('button', { name: /^Open .*Islands/ }).click();
    await page.click('#leaveCancel');
    assert.equal(await seatToken(), continents);
    await openSaved();
    await list.getByRole('button', { name: /^Open .*Islands/ }).click();
    await page.click('#leaveConfirm');
    await page.waitForFunction(token => sessionStorage.getItem('empirata.seat') === token, islands);
    await page.waitForSelector('body.live-match.your-turn');
    assert.ok(await page.locator('#undoEndTurn').isHidden(), 'the End turn waiting in the other match is dropped');
    await openSaved();
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().textContent(), /Continents/);

    // The rows fit, with full-size targets that do not move while Remove asks, in both languages.
    for (const language of ['en', 'de']) {
      await page.keyboard.press('Escape');
      await page.click('#gameMenu');
      await page.click('#gameTabSettings');
      await Promise.all([
        page.waitForEvent('load'),
        page.selectOption('#interfaceLanguage', language === 'en' ? 'en' : 'de'),
      ]);
      await page.waitForSelector('body.live-match.your-turn');
      for (const width of [320, 390, 820, 1180]) {
        await page.setViewportSize({ width, height: 820 });
        if (!await page.locator('#gameMenuDialog').evaluate(dialog => dialog.open)) await openSaved();
        const boxes = () => list.locator('button').evaluateAll(buttons => buttons.map(button => {
          const { x, y, width: w, height } = button.getBoundingClientRect();
          return { x, y, w, height };
        }));
        const calm = await boxes();
        assert.ok(calm.every(box => box.height >= 44 && box.x >= 0 && box.x + box.w <= width), `${language} ${width}: ${JSON.stringify(calm)}`);
        const overflow = await list.evaluate(node => node.scrollWidth - node.clientWidth);
        assert.ok(overflow <= 0, `${language} ${width}: the list does not scroll sideways`);
        await list.locator('button').last().click();
        assert.deepEqual(await boxes(), calm, `${language} ${width}: nothing moves while Remove asks`);
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
        const violations = await page.evaluate(async () => (await window.axe.run('#gameMenuDialog')).violations.map(found => found.id));
        assert.deepEqual(violations, [], `${language} ${width}`);
        if (process.env.EMPIRATA_SHOTS) {
          await page.locator('#matchesLeft').scrollIntoViewIfNeeded();
          await page.screenshot({ path: join(process.env.EMPIRATA_SHOTS, `saved-${language}-${width}.png`) });
        }
        await page.keyboard.press('Escape');
      }
    }
    await page.setViewportSize({ width: 1180, height: 820 });
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    await Promise.all([page.waitForEvent('load'), page.selectOption('#interfaceLanguage', 'en')]);
    await page.waitForSelector('body.live-match.your-turn');

    // Remove asks, takes the question back, and on a second press erases the seat from the device.
    await openSaved();
    const remove = list.getByRole('button', { name: /^Remove/ });
    await remove.click();
    assert.match(await remove.getAttribute('aria-label'), /^Remove\?/);
    await list.getByRole('button', { name: /^Remove [^?]/ }).waitFor({ timeout: 10_000 });
    assert.equal(await rows.count(), 1, 'the match stays when the question runs out');
    await remove.click();
    await remove.click();
    assert.equal(await page.locator('#matchesLeft').isVisible(), false);
    assert.equal(await page.evaluate(() => document.activeElement?.id), 'gameTabSaved');
    assert.ok(!(await page.evaluate(() => JSON.stringify({ ...localStorage }))).includes(continents));
    await page.keyboard.press('Escape');

    // A match the server no longer has is taken off the list, and the game on the device is back.
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    await page.click('#leaveMatch');
    await leave();
    await page.evaluate(token => localStorage.setItem('empirata.matches', localStorage.getItem('empirata.matches').replace(token, 'x'.repeat(43))), islands);
    await openSaved();
    await list.getByRole('button', { name: /^Open / }).click();
    await page.waitForFunction(() => /no longer has that match/.test(document.querySelector('#toast').textContent));
    assert.equal(await page.locator('body.live-match').count(), 0);
    assert.ok(await page.locator('#nextRound').isEnabled());
    await openSaved();
    assert.equal(await page.locator('#matchesLeft').isVisible(), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('a device that refuses to store the match says to keep the link, and lists nothing', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-refused-'));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await page.addInitScript(() => {
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage) throw new Error('denied');
        set.call(this, key, value);
      };
    });
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForSelector('body.match-server');
    if (!await page.locator('#gameMenuDialog').evaluate(dialog => dialog.open)) await page.click('#gameMenu');
    await page.click('#startCampaign');
    await page.waitForSelector('body.live-match.your-turn');
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    await page.click('#leaveMatch');
    assert.doesNotMatch(await page.locator('#leaveDetail').textContent(), /Saved/);
    await page.click('#leaveConfirm');
    await page.waitForFunction(() => !document.body.classList.contains('live-match'));
    assert.match(await page.locator('#toast').textContent(), /your seat link returns to it/);
    await page.click('#gameMenu');
    await page.click('#gameTabSaved');
    assert.equal(await page.locator('#matchesLeft').isVisible(), false);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});

test('each two-player match shows its own link for Red after you return to it', { timeout: 60_000 }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'empirata-live-red-links-'));
  const running = await listen({ port: 0, host: '127.0.0.1', directory });
  const server = running.server ?? running;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  let browser;
  try {
    browser = skipFirstVisit(await chromium.launch(executablePath ? { executablePath } : {}));
    const page = await browser.newPage({ viewport: { width: 1180, height: 820 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/play/`);
    await page.waitForSelector('body.match-server');
    const invite = async () => {
      await page.click('#gameMenu');
      await page.check('#campaignOpponentHuman');
      await page.click('#startCampaign');
      await page.waitForSelector('#inviteDialog[open]');
      const link = await page.inputValue('#inviteLink');
      await page.click('#inviteDone');
      return link;
    };
    const first = await invite();
    const second = await invite();
    assert.notEqual(first, second);
    await page.click('#gameMenu');
    await page.click('#gameTabSaved');
    await page.locator('#matchesLeftList').getByRole('button', { name: /^Open / }).click();
    await page.click('#leaveConfirm');
    await page.waitForSelector('body.live-match.your-turn');
    await page.click('#gameMenu');
    await page.click('#gameTabSettings');
    assert.equal(await page.locator('#inviteRow').isVisible(), true);
    assert.equal(await page.locator('#inviteRowLink').textContent(), first);
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise(done => server.close(done));
    await rm(directory, { recursive: true, force: true });
  }
});
