import test from 'node:test';
import assert from 'node:assert/strict';
import {clampCameraAxis,clampTileSize,fitRegion,fitTileSize,frameMargin,isOverviewTileScale,maxTileSize,minTileSize,zoomCameraAxis,zoomInForMapTap,zoomedTileSize} from '../dist/ui/camera.js';
import {frameLayout} from '../dist/ui/map-frame.js';

test('fitTileSize shows entire 100×60 world in representative viewports',()=>{
  assert.ok(fitTileSize(1024,768,100,60)<=768/60);
  const portrait=fitTileSize(834,1194,100,60);
  assert.ok(portrait*60<=1194);
  assert.ok(portrait*100<=834);
});

test('maxTileSize grows on large viewports instead of hard-capping at 45',()=>{
  assert.equal(maxTileSize(52,52),45);
  assert.ok(maxTileSize(1024,768)>45);
  assert.ok(maxTileSize(1194,834)>maxTileSize(1024,768));
});

test('the smallest scale leaves the frame margin on every side of the map',()=>{
  for(const [w,h] of [[1024,768],[834,1194],[1800,700],[390,600],[320,300]]){
    const ww=100,wh=60,min=minTileSize(w,h,ww,wh),margin=frameMargin(w,h);
    assert.ok(min<fitTileSize(w,h,ww,wh),`${w}x${h}: one step out from Fit exists`);
    assert.ok((w-ww*min)/2>=margin-1e-9,`${w}x${h}: margin beside`);
    assert.ok((h-wh*min)/2>=margin-1e-9,`${w}x${h}: margin above and below`);
    // The tighter direction has exactly the margin: the map is no smaller than it has to be.
    assert.ok(Math.abs(Math.min((w-ww*min)/2,(h-wh*min)/2)-margin)<1e-9);
  }
  // A view too small to hold a margin keeps the plain fit.
  assert.equal(minTileSize(100,100,100,60),fitTileSize(100,100,100,60));
});

test('clampTileSize never goes below the smallest scale or above max',()=>{
  const w=1024,h=768,ww=100,wh=60;
  const fit=fitTileSize(w,h,ww,wh);
  const max=maxTileSize(w,h);
  assert.equal(clampTileSize(1,w,h,ww,wh),minTileSize(w,h,ww,wh));
  assert.equal(clampTileSize(fit,w,h,ww,wh),fit);
  assert.equal(clampTileSize(1000,w,h,ww,wh),max);
  const mid=(fit+max)/2;
  assert.equal(clampTileSize(mid,w,h,ww,wh),mid);
});

test('isOverviewTileScale at fit-world but not at readable zoom',()=>{
  const w=834,h=1194,ww=100,wh=60;
  const fit=fitTileSize(w,h,ww,wh);
  assert.ok(isOverviewTileScale(fit,w,h,ww,wh));
  assert.ok(!isOverviewTileScale(30,w,h,ww,wh));
});

test('zoomInForMapTap lifts fit-world scale toward readable cells',()=>{
  const w=834,h=1194,ww=100,wh=60;
  const fit=fitTileSize(w,h,ww,wh);
  const next=zoomInForMapTap(fit,w,h,ww,wh);
  assert.ok(next>fit);
  assert.ok(next>=22);
  assert.ok(!isOverviewTileScale(next,w,h,ww,wh));
});

test('a world narrower than the view is centred; a wider one stays inside it',()=>{
  assert.equal(clampCameraAxis(0,600,1000),-200,'equal bands of 200 on each side');
  assert.equal(clampCameraAxis(999,600,1000),-200,'panning cannot move a world that fits');
  assert.equal(clampCameraAxis(-50,2000,1000),0);
  assert.equal(clampCameraAxis(5000,2000,1000),1000);
  assert.equal(clampCameraAxis(300,2000,1000),300);
  assert.equal(clampCameraAxis(0,1000,1000),0,'an exact fit has no bands');
});

test('the chart frame takes no room from the map and appears only in empty bands',()=>{
  const view=(viewWidth,viewHeight,zoom=1)=>{
    const tileSize=fitTileSize(viewWidth,viewHeight,100,60)*zoom;
    return {viewWidth,viewHeight,worldWidth:100,worldHeight:60,tileSize,
      cameraX:clampCameraAxis(0,100*tileSize,viewWidth),cameraY:clampCameraAxis(0,60*tileSize,viewHeight)};
  };
  // Portrait: the map spans the full width; the bands are above and below.
  const portrait=frameLayout(view(736,1200));
  assert.equal(portrait.map.x,0);
  assert.equal(portrait.map.width,736,'the map is as wide as the view');
  assert.equal(portrait.side,0);
  assert.ok(Math.abs(portrait.end-(1200-portrait.map.height)/2)<1e-9,'equal bands above and below');
  assert.equal(portrait.ticksAcross,true);
  assert.equal(portrait.ticksDown,false,'no room beside the map, so no ticks there');
  assert.equal(portrait.title,'below');
  // Very wide: the map spans the full height; the bands are at the sides.
  const wide=frameLayout(view(1500,540));
  assert.equal(wide.map.height,540,'the map is as tall as the view');
  assert.equal(wide.end,0);
  assert.equal(wide.title,'sides');
  assert.equal(wide.ticksDown,true);
  // Thin bands get the paper and border but no ticks or title.
  const thin=frameLayout(view(1000,620));
  assert.ok(thin.end>0&&thin.end<32);
  assert.equal(thin.ticksAcross,false);
  assert.equal(thin.title,'none');
  // Zoomed in until the map covers the view: no frame at all.
  assert.equal(frameLayout(view(736,1200,4)),null);
  assert.equal(frameLayout(view(1000,600)),null,'an exact fit has no frame');
});

test('fitRegion shows the whole region as large as it fits, centred',()=>{
  const region={left:36,top:20,width:28,height:20};
  for(const [w,h] of [[1024,1366],[1366,1024],[390,844]]){
    const {tileSize,cameraX,cameraY}=fitRegion(w,h,region);
    assert.ok(region.width*tileSize<=w+1e-9&&region.height*tileSize<=h+1e-9,`${w}x${h}: the region fits`);
    assert.ok(Math.abs(Math.max(region.width*tileSize/w,region.height*tileSize/h)-1)<1e-9||tileSize===maxTileSize(w,h),`${w}x${h}: as large as it fits`);
    assert.ok(Math.abs((cameraX+w/2)/tileSize-(region.left+region.width/2))<1e-9,`${w}x${h}: centred across`);
    assert.ok(Math.abs((cameraY+h/2)/tileSize-(region.top+region.height/2))<1e-9,`${w}x${h}: centred down`);
  }
  // A tiny region on a big view stops at the largest zoom.
  assert.equal(fitRegion(2000,2000,{left:0,top:0,width:1,height:1}).tileSize,maxTileSize(2000,2000));
});

test('zoomCameraAxis keeps the world point under the anchor in place',()=>{
  // Tile 30 with the camera at 600: the point 150 px into the view is world tile 25.
  // At tile 60 that tile starts at 1500, so the camera is 1350. Worked out by hand.
  assert.equal(zoomCameraAxis(600,150,30,60),1350);
  // Anchored on the view's edge, the camera scales with the map.
  assert.equal(zoomCameraAxis(600,0,30,15),300);
  // The frame around a small map makes the camera negative; the same rule holds.
  assert.equal(zoomCameraAxis(-100,100,10,20),-100);
  assert.equal(zoomCameraAxis(600,150,30,30),600);
});

test('a zoom step changes the scale by the same share at every zoom, and a step back undoes it',()=>{
  const share=zoomedTileSize(30,1)/30;
  assert.ok(share>1.05&&share<1.1,'about 2 px at the starting tile size of 30');
  for(const size of [8,30,300]){
    assert.ok(Math.abs(zoomedTileSize(size,1)/size-share)<1e-9,`same share in at ${size}`);
    assert.ok(Math.abs(zoomedTileSize(zoomedTileSize(size,1.5),-1.5)-size)<1e-9,`in then out returns to ${size}`);
  }
  assert.ok(Math.abs(zoomedTileSize(zoomedTileSize(30,0.25),0.75)-zoomedTileSize(30,1))<1e-9,'parts of a step add up to a step');
  assert.equal(zoomedTileSize(30,0),30);
});
