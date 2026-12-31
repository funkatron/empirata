import test from 'node:test';
import assert from 'node:assert/strict';
import {wheelZoomSteps} from '../dist/ui/gestures.js';

const wheel=event=>wheelZoomSteps({deltaY:0,deltaMode:0,ctrlKey:false,...event});
const near=(actual,expected,label)=>assert.ok(Math.abs(actual-expected)<1e-9,`${label}: ${actual}, expected ${expected}`);

test('one notch of a mouse wheel is one step, whatever distance the system reports for it',()=>{
  near(wheel({deltaY:-100,wheelDeltaY:120}),1,'Windows or Linux, away from you');
  near(wheel({deltaY:100,wheelDeltaY:-120}),-1,'Windows or Linux, toward you');
  near(wheel({deltaY:-4,wheelDeltaY:120}),1,'a slow notch on a Mac');
});

test('a trackpad zooms by how far you scroll, not by how many events it sends',()=>{
  // A trackpad reports three wheel units for each pixel.
  const whole=wheel({deltaY:-40,wheelDeltaY:120});
  let parts=0;
  for(let i=0;i<20;i++)parts+=wheel({deltaY:-2,wheelDeltaY:6});
  near(parts,whole,'twenty small events against one of the same distance');
  assert.ok(wheel({deltaY:-2,wheelDeltaY:6})<0.1,'one small event barely zooms');
});

test('without wheelDeltaY, distance comes from deltaY in pixels or lines',()=>{
  near(wheel({deltaY:-100}),1,'pixels');
  near(wheel({deltaY:3,deltaMode:1}),-1,'three lines, one notch');
});

test('a trackpad pinch zooms by as much as the fingers spread',()=>{
  // Browsers send a pinch as Ctrl plus wheel, with deltaY = -100 * ln(spread).
  near(1.07**wheel({deltaY:-100*Math.log(1.2),wheelDeltaY:120,ctrlKey:true}),1.2,'a spread of 1.2');
  near(wheel({deltaY:-100,wheelDeltaY:120,ctrlKey:true}),1,'Ctrl with a real mouse notch is still one step');
});

test('a sideways scroll does not zoom, and one event never jumps far',()=>{
  assert.equal(Math.abs(wheel({deltaY:0,wheelDeltaY:0})),0);
  assert.equal(wheel({deltaY:-5000,wheelDeltaY:12000}),4);
  assert.equal(wheel({deltaY:5000,wheelDeltaY:-12000}),-4);
});
