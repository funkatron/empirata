import test from 'node:test';
import assert from 'node:assert/strict';
import {MAX_PICTURE_PIXELS,createSymbolPictures,pictureSize} from '../dist/ui/symbol-pictures.js';

/** Stands in for the canvas painter, which needs a browser: a picture is the request it was painted for. */
const painter=()=>{
  const painted=[];
  return {painted,paint(kind,ink,state,px){const picture={kind,ink,state,width:px,height:px};painted.push(picture);return picture;}};
};
const finish=pictures=>{let steps=0;while(pictures.work(0)){steps++;assert.ok(steps<1000,'painting comes to an end');}return steps;};

test('a picture is at most a quarter larger on screen than it was painted, up to the largest size',()=>{
  for(const [devicePx,size] of [[1,64],[64,64],[80,64],[81,128],[160,128],[161,256],[320,256],[321,512],[640,512],[641,1024],[3000,1024]])
    assert.equal(pictureSize(devicePx),size,`${devicePx}`);
});

test('a missing picture is queued once, painted by work and then reused',()=>{
  const {painted,paint}=painter(),pictures=createSymbolPictures(paint);
  pictures.beginFrame();
  assert.equal(pictures.get('army','#68c4f1','open',256),null);
  assert.equal(pictures.get('army','#68c4f1','open',256),null);
  assert.equal(pictures.pending,1);
  finish(pictures);
  pictures.beginFrame();
  assert.equal(pictures.get('army','#68c4f1','open',256)?.width,256);
  assert.equal(pictures.pending,0);
  assert.equal(painted.length,1);
});

test('kind, color and state each have their own picture',()=>{
  const {paint}=painter(),pictures=createSymbolPictures(paint);
  const wanted=[['cruiser','#68c4f1','open'],['cruiser','#f47c73','open'],['cruiser','#68c4f1','garrison'],['port','#68c4f1','behind']];
  pictures.beginFrame();for(const w of wanted)pictures.get(...w,128);finish(pictures);
  pictures.beginFrame();
  for(const [kind,ink,state] of wanted){const p=pictures.get(kind,ink,state,128);assert.deepEqual([p.kind,p.ink,p.state],[kind,ink,state]);}
});

test('after a zoom the older picture stays until the new size is painted',()=>{
  const {paint}=painter(),pictures=createSymbolPictures(paint);
  pictures.beginFrame();pictures.get('city','#68c4f1','open',128);finish(pictures);
  pictures.beginFrame();
  assert.equal(pictures.get('city','#68c4f1','open',512)?.width,128);
  finish(pictures);
  pictures.beginFrame();
  assert.equal(pictures.get('city','#68c4f1','open',512)?.width,512);
  assert.equal(pictures.count,1,'the new size takes the place of the old one');
});

test('work paints at least one picture however little time it has, and says when nothing was left',()=>{
  const {painted,paint}=painter(),pictures=createSymbolPictures(paint);
  pictures.beginFrame();
  assert.equal(pictures.work(8),false);
  for(const kind of ['army','fighter','cruiser'])pictures.get(kind,'#68c4f1','open',128);
  assert.equal(pictures.work(0),true);
  assert.equal(painted.length,1);
  assert.equal(finish(pictures),2);
});

test('symbols that left the screen are not painted',()=>{
  const {painted,paint}=painter(),pictures=createSymbolPictures(paint);
  pictures.beginFrame();pictures.get('army','#68c4f1','open',128);
  pictures.beginFrame();
  assert.equal(pictures.work(8),false);
  assert.equal(painted.length,0);
});

test('over the limit the least recently shown pictures go, but never one of this frame',()=>{
  const {painted,paint}=painter(),pictures=createSymbolPictures(paint);
  const size=1024,fits=MAX_PICTURE_PIXELS/size**2,ink=n=>`#${String(n).padStart(6,'0')}`;
  const show=(from,to)=>{pictures.beginFrame();const shown=[];for(let n=from;n<to;n++)shown.push(pictures.get('army',ink(n),'open',size));return shown;};
  show(0,fits);finish(pictures);
  assert.equal(pictures.count,fits);
  // Picture 0 is shown again, so picture 1 is the oldest when one more is needed.
  show(0,1);show(fits,fits+1);finish(pictures);
  assert.equal(pictures.count,fits);
  const before=painted.length;
  assert.ok(show(0,1)[0],'the picture shown last is kept');
  assert.equal(show(1,2)[0],null,'the oldest one went');
  finish(pictures);assert.equal(painted.length,before+1);
  // A frame that needs more than the limit keeps them all, so that it does not paint for ever.
  show(0,fits+5);finish(pictures);
  assert.ok(show(0,fits+5).every(Boolean));
  assert.equal(pictures.pending,0);
});
