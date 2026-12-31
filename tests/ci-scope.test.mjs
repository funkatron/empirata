import test from 'node:test';
import assert from 'node:assert/strict';
import {verificationScope,selectScope} from '../scripts/ci-scope.mjs';
const sha='a'.repeat(40);
test('Known display paths qualify; mixed logic and unknown paths require full verification',()=>{
 assert.equal(verificationScope(['src/ui/main.ts','public/styles.css','README.md','src/engine/unit-names.ts']),'focused');
 assert.equal(verificationScope(['docs/WORKSTREAM_STATUS.md','agents/evaluation/held-out-reconnaissance.md']),'focused');
 assert.equal(verificationScope(['agents/evaluation/held-out-reconnaissance.json']),'full');
 for(const path of ['src/engine/game.ts','src/engine/presentation.ts','src/engine/save.ts','package.json','.github/workflows/verify.yml','scripts/ci-scope.mjs','unfamiliar.ts'])
  assert.equal(verificationScope(['public/styles.css',path]),'full',path);
 assert.equal(verificationScope([]),'full');
});
test('Multiplayer, Worker and site changes skip the engine suite, unless anything else changed with them',()=>{
 const multiplayer=['src/multiplayer/multiplayer-match-session.ts','workers/match/wrangler.jsonc','workers/match/src/index.ts',
  'scripts/multiplayer-match-server.mjs','scripts/match-mail.mjs','scripts/match-inbound.mjs','scripts/stage-worker.mjs','scripts/publish-site.mjs',
  'tests/match-server.test.mjs','tests/match-worker.test.mjs','smoke/match-worker.mjs','smoke/live-local.mjs','smoke/published-site.mjs'];
 for(const path of multiplayer)assert.equal(verificationScope([path]),'focused',path);
 assert.equal(verificationScope([...multiplayer,'docs/cloudflare-app-hosting.md','public/play/index.html']),'focused');
 for(const path of ['src/engine/game.ts','package-lock.json','.github/workflows/verify.yml','scripts/copy-assets.mjs','tests/golden-parity.mjs'])
  assert.equal(verificationScope([...multiplayer,path]),'full',path);
});
test('PR and multi-commit push selection uses the full base-to-tested-HEAD comparison',()=>{
 for(const [name,event] of [['pull_request',{pull_request:{base:{sha}}}],['push',{before:sha}]]){
  assert.equal(selectScope(name,event,base=>{assert.equal(base,sha);return ['public/index.html'];}),'focused');
  assert.equal(selectScope(name,event,()=>['public/index.html','src/engine/game.ts']),'full');
 }
});
test('Manual runs and missing, initial or unavailable comparisons default to full',()=>{
 assert.equal(selectScope('workflow_dispatch',{},()=>['public/styles.css']),'full');
 for(const before of [undefined,'0'.repeat(40),'bad'])assert.equal(selectScope('push',{before},()=>['public/styles.css']),'full');
 assert.equal(selectScope('push',{before:sha},()=>{throw Error('missing history');}),'full');
});
