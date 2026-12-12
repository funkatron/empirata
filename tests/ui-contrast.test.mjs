// Contrast of the design tokens (rev 7 plan 5.2, step B; WCAG 1.4.3 and 1.4.11).
// Floating panels are partly transparent over the map, so text is also checked over the brightest terrain.
// This fails when a token change lowers contrast; it does not depend on how the stylesheet is organised.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAP} from '../dist/ui/palette.js';

const css=readFileSync(new URL('../public/styles.css',import.meta.url),'utf8');
const tokens=Object.fromEntries([...css.matchAll(/(--[a-z0-9-]+):([^;}]+)[;}]/g)].map(([,name,value])=>[name,value.trim()]));
const TEXT_MINIMUM=4.5;
const COMPONENT_MINIMUM=3;
const TEXT_TOKENS=['--ink','--muted','--link','--action','--warn','--player-blue','--player-red','--player-green','--neutral'];

function rgb(hex){
  assert.match(hex,/^#[0-9a-f]{6}$/i,`${hex} is a six-digit hex colour`);
  return [1,3,5].map(at=>parseInt(hex.slice(at,at+2),16));
}
function luminance(color){
  const [r,g,b]=color.map(channel=>{const v=channel/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});
  return .2126*r+.7152*g+.0722*b;
}
function contrast(a,b){
  const [light,dark]=[luminance(a),luminance(b)].sort((x,y)=>y-x);
  return (light+.05)/(dark+.05);
}
/** `top` drawn at `alpha` (0 to 1) over `under`. */
function over(top,under,alpha){
  return top.map((channel,i)=>Math.round(channel*alpha+under[i]*(1-alpha)));
}
const token=name=>rgb(tokens[name]);

test('text colours reach 4.5:1 on a solid panel',()=>{
  for(const name of TEXT_TOKENS){
    const ratio=contrast(token(name),token('--panel'));
    assert.ok(ratio>=TEXT_MINIMUM,`${name} on --panel is ${ratio.toFixed(2)}:1`);
  }
});

test('text colours reach 4.5:1 on a floating panel over the brightest terrain',()=>{
  const alpha=parseFloat(tokens['--panel-alpha'])/100;
  assert.ok(alpha>0&&alpha<=1,'--panel-alpha is a percentage');
  const terrain=Object.values(MAP).filter(value=>/^#[0-9a-f]{6}$/i.test(value)).map(rgb);
  const brightest=terrain.reduce((a,b)=>luminance(a)>=luminance(b)?a:b);
  const surface=over(token('--panel'),brightest,alpha);
  for(const name of TEXT_TOKENS){
    const ratio=contrast(token(name),surface);
    assert.ok(ratio>=TEXT_MINIMUM,`${name} on a ${tokens['--panel-alpha']} panel over the brightest terrain is ${ratio.toFixed(2)}:1`);
  }
});

test('field borders and the focus ring reach 3:1 on every surface',()=>{
  for(const surface of ['--bg','--chrome','--panel','--control','--dock-bg']){
    for(const name of ['--line-strong','--highlight']){
      const ratio=contrast(token(name),token(surface));
      assert.ok(ratio>=COMPONENT_MINIMUM,`${name} on ${surface} is ${ratio.toFixed(2)}:1`);
    }
  }
});
