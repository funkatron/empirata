// Manual, World Building: "Cities cannot be by lakes." A ship built beside a lake could never leave it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCampaignMap} from '../dist/engine/index.js';
import {lakesideTest} from '../dist/engine/mapgen.js';

const AROUND=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];

/** Cities with a neighbouring water square from which no path over water reaches the map edge. */
function citiesByEnclosedWater(g){
  const {width:w,height:h,tiles}=g,open=new Uint8Array(w*h),queue=[];
  const sea=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&tiles[y*w+x]==='sea';
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((!x||!y||x===w-1||y===h-1)&&sea(x,y)){open[y*w+x]=1;queue.push([x,y]);}
  for(let at=0;at<queue.length;at++){
    const [x,y]=queue[at];
    for(const [dx,dy] of AROUND)if(sea(x+dx,y+dy)&&!open[(y+dy)*w+x+dx]){open[(y+dy)*w+x+dx]=1;queue.push([x+dx,y+dy]);}
  }
  return g.cities.filter(c=>AROUND.some(([dx,dy])=>sea(c.position.x+dx,c.position.y+dy)&&!open[(c.position.y+dy)*w+c.position.x+dx]));
}

const SETTINGS=[];
for(const layout of ['islands','continents','archipelago'])for(const algorithm of ['ellipse-v1','organic-v1'])for(const density of ['sparse','standard'])SETTINGS.push([layout,{algorithm,density}]);
for(const layout of ['islands','continents'])for(const size of ['tiny','small','medium'])SETTINGS.push([layout,{size,density:'standard'}]);

test('no generated map has a city beside an enclosed lake',()=>{
  let maps=0,cities=0;
  for(const [layout,options] of SETTINGS)for(let seed=1;seed<=25;seed++){
    const g=makeCampaignMap(layout,seed,'user-vs-computer',false,options);
    maps++;cities+=g.cities.length;
    assert.deepEqual(citiesByEnclosedWater(g).map(c=>c.position),[],`${layout} seed ${seed} ${JSON.stringify(options)}`);
  }
  assert.ok(maps>=400&&cities>5000,`sanity: looked at ${maps} maps and ${cities} cities`);
});

test('the maps checked do contain lakes, so the rule had something to refuse',()=>{
  // Islands seeds on the Ellipse generator often enclose water; count land squares beside it.
  let lakeside=0;
  for(let seed=1;seed<=25;seed++){
    const g=makeCampaignMap('islands',seed,'user-vs-computer',false,{algorithm:'ellipse-v1',density:'sparse'});
    const beside=lakesideTest(g.tiles,g.width,g.height);
    for(let y=2;y<g.height-2;y++)for(let x=2;x<g.width-2;x++)if(g.tiles[y*g.width+x]==='land'&&beside({x,y}))lakeside++;
  }
  assert.ok(lakeside>50,`sanity: ${lakeside} land squares beside a lake`);
});

test('a lake is water enclosed by land; a bay and the open sea are not',()=>{
  const rows=[
    '..........',
    '.########.',
    '.#..#####.',
    '.#..###.#.',
    '.#######..',
    '.########.',
    '..........',
  ];
  const tiles=rows.join('').split('').map(c=>c==='#'?'land':'sea');
  const beside=lakesideTest(tiles,10,7);
  assert.equal(beside({x:1,y:1}),true,'diagonal to the lake');
  assert.equal(beside({x:4,y:2}),true,'east of the lake');
  assert.equal(beside({x:2,y:4}),true,'south of the lake');
  assert.equal(beside({x:6,y:3}),false,'beside a bay that opens to the sea');
  assert.equal(beside({x:6,y:5}),false,'on the open coast');
  assert.equal(beside({x:5,y:2}),false,'inland');
});

// Split seas: the outer frame cannot be sailed, so land beside it can cut the sea into separate seas.
/** Port cities none of whose water can be sailed to the largest sea. */
function portsOffTheMainSea(g){
  const {width:w,height:h,tiles}=g,label=new Int32Array(w*h).fill(-1),sizes=[];
  const sea=(x,y)=>x>0&&y>0&&x<w-1&&y<h-1&&tiles[y*w+x]==='sea';
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    if(!sea(x,y)||label[y*w+x]>=0)continue;
    const queue=[[x,y]];label[y*w+x]=sizes.length;
    for(let at=0;at<queue.length;at++){
      const [cx,cy]=queue[at];
      for(const [dx,dy] of AROUND)if(sea(cx+dx,cy+dy)&&label[(cy+dy)*w+cx+dx]<0){label[(cy+dy)*w+cx+dx]=sizes.length;queue.push([cx+dx,cy+dy]);}
    }
    sizes.push(queue.length);
  }
  const main=sizes.indexOf(Math.max(...sizes));
  return g.cities.filter(c=>{
    const seas=AROUND.filter(([dx,dy])=>sea(c.position.x+dx,c.position.y+dy)).map(([dx,dy])=>label[(c.position.y+dy)*w+c.position.x+dx]);
    return seas.length>0&&!seas.includes(main);
  });
}

test('on Organic maps every port city can sail to the main sea',()=>{
  let ports=0;
  for(const [layout,options] of SETTINGS){
    if(options.algorithm==='ellipse-v1')continue;
    for(let seed=1;seed<=25;seed++){
      const g=makeCampaignMap(layout,seed,'user-vs-computer',false,options);
      ports+=g.cities.length;
      assert.deepEqual(portsOffTheMainSea(g).map(c=>c.position),[],`${layout} seed ${seed} ${JSON.stringify(options)}`);
    }
  }
  assert.ok(ports>3000,`sanity: looked at ${ports} cities`);
});

test('seas cut apart by land at the map edge are joined; one sea and a lake are left alone',async()=>{
  const {joinSeasAtEdge}=await import('../dist/engine/mapgen.js');
  const grid=rows=>rows.join('').split('').map(c=>c==='#'?'land':'sea');
  const show=(tiles,width)=>tiles.map(t=>t==='land'?'#':'.').join('').match(new RegExp(`.{${width}}`,'g'));
  // A wall of land from top to bottom: west and east seas cannot reach each other.
  const split=grid(['.........','....#....','....#....','....#....','.........']);
  assert.equal(joinSeasAtEdge(split,9,5),true);
  assert.deepEqual(show(split,9),['.........','.........','....#....','.........','.........']);
  // One sea around an island with a lake: nothing to join.
  const whole=['.........','.........','..#####..','..#.#.#..','..#####..','.........','.........'];
  const kept=grid(whole);
  assert.equal(joinSeasAtEdge(kept,9,7),false);
  assert.deepEqual(show(kept,9),whole);
});
