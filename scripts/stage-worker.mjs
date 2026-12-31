/**
 * Stages the built game for the Cloudflare Worker at https://app.empirata.com: copies dist/ to
 * workers/match/site/ and marks the game page, as the Node match server does when it serves that page.
 * The public site is a separate repository (meadestreet/empirata-site), so the webpage in dist/index.html is
 * left out: the root opens the game, and the game's link to the website goes to the public address.
 * Run it after `npm run build`.
 */
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { MATCH_MARK } from './multiplayer-match-server.mjs';

const HEAD = '<head>';
const PUBLIC_SITE = 'https://empirata.com/';
const SITE_LINK = 'id="siteLink" href="../"';
/** Read by Cloudflare's static hosting. A seat link's `#seat=` part survives a redirect. */
const REDIRECTS = '/ /play/ 302\n';

function replaceOnce(text, from, to) {
  if (text.split(from).length !== 2) throw new Error(`The game page should hold ${from} exactly once.`);
  return text.replace(from, to);
}

export async function stageWorker(source = resolve('dist'), target = resolve('workers/match/site')) {
  await rm(target, { recursive: true, force: true });
  await cp(source, target, { recursive: true });
  const page = join(target, 'play', 'index.html');
  // The page looks for a match server only when this mark is present.
  const marked = replaceOnce(await readFile(page, 'utf8'), HEAD, `${HEAD}${MATCH_MARK}`);
  await writeFile(page, replaceOnce(marked, SITE_LINK, `id="siteLink" href="${PUBLIC_SITE}"`));
  await rm(join(target, 'index.html'));
  await writeFile(join(target, '_redirects'), REDIRECTS);
  return target;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(`Staged the Worker's site in ${await stageWorker()}`);
}
