(() => {
  'use strict';
  const canvas = document.querySelector('#film-canvas');
  const stage = canvas && canvas.closest('.film-stage');
  const sequence = stage?.closest('.sequence');
  const names = ['moth', 'boundary', 'checkpoint', 'arena', 'signature'];
  const beats = names.map(name => document.querySelector('.beat[data-beat="' + name + '"]'));
  if (!canvas || !sequence || beats.some(beat => !beat)) return;
  // The canvas is a viewfinder for a single world, never the destination of
  // any scene geometry. Only this final character compositor can paint it.
  const screen = canvas.getContext('2d',{alpha:false});
  const world = document.createElement('canvas');
  const ctx = world.getContext('2d',{alpha:false});
  if(!screen || !ctx) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine) and (hover: hover)');
  const compactQuery = matchMedia('(max-width: 780px)');
  const high = '#e4f4c0', moss = '#94aa79', amber = '#e5b684';
  const colors = [high, '#b8d19b', moss, '#647e5c', amber, '#e6e1d1', '#a3a29a', '#dfcfac'];
  const glyphs = ['.', ':', '+', '=', 'x', '%', '#', 'M'];
  const count = 1440;
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const mix = (a,b,t) => a + (b-a)*t;
  const smooth = x => { const t = clamp(x); return t*t*(3-2*t); };
  const random = (seed) => {
    let n = (seed * 2654435761) | 0;
    n ^= n >>> 16; n = Math.imul(n, 0x7feb352d); n ^= n >>> 15;
    return (n >>> 0) / 4294967296;
  };
  function offscreen(w,h) {
    const el = document.createElement('canvas');
    el.width = w; el.height = h;
    return el;
  }
  const cell = 25;
  const atlas = offscreen(glyphs.length * cell, colors.length * cell);
  const atlasCtx = atlas.getContext('2d');
  if (!atlasCtx) return;
  const mono = '"JetBrains Mono", ui-monospace, Consolas, "Liberation Mono", monospace';
  function paintAtlas() {
    atlasCtx.clearRect(0,0,atlas.width,atlas.height);
    atlasCtx.font = '700 18px '+mono;
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';
    colors.forEach((ink,i) => {
      atlasCtx.fillStyle = ink;
      glyphs.forEach((glyph,j) => atlasCtx.fillText(glyph,j*cell+cell/2,i*cell+cell/2+1));
    });
  }
  paintAtlas();

  const cameraRaster = (() => {
    const plate=offscreen(2,2);
    const meter=plate.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!meter) return null;
    const atlasGlyphs=' .,:-+=*#%@|/\\';
    const palettes=[[216,219,214],[239,198,144],[191,220,183],[180,188,219]];
    const tints=[.10,.15,.22,.30,.39,.50,.64,.77,.89,.99];
    const pitchX=21,pitchY=30;
    const type=offscreen(atlasGlyphs.length*pitchX,palettes.length*tints.length*pitchY);
    const typeCtx=type.getContext('2d');
    if(!typeCtx) return null;
    const canvasInk='#07090c';
    const inkBase=Float32Array.from({length:256},(_,l)=>Math.sqrt(Math.max(0,l-7)/147)*8.6);
    let columns=0,rows=0,dx=0,dy=0,lumas,thresholds,painted=false;

    function makeType() {
      typeCtx.clearRect(0,0,type.width,type.height);
      typeCtx.font='700 26px '+mono;
      typeCtx.textAlign='center';
      typeCtx.textBaseline='middle';
      for(let color=0;color<palettes.length;color++) {
        for(let level=0;level<tints.length;level++) {
          const tone=tints[level],p=palettes[color];
          typeCtx.fillStyle=`rgb(${Math.round(7+(p[0]-7)*tone)},${Math.round(9+(p[1]-9)*tone)},${Math.round(12+(p[2]-12)*tone)})`;
          const row=color*tints.length+level;
          for(let glyph=1;glyph<atlasGlyphs.length;glyph++)
            typeCtx.fillText(atlasGlyphs[glyph],(glyph+.5)*pitchX,(row+.5)*pitchY+.6);
        }
      }
    }
    makeType();

    function fit(w,h,portrait,pixelRatio) {
      // Every character is legible at native portrait size and the meter
      // reads only 2x2 light samples per cell (not one read per screen pixel).
      const cell=portrait?6.85:clamp(w/173,7.3,12);
      columns=clamp(Math.round(w/cell),portrait?38:65,portrait?109:210);
      rows=clamp(Math.round(h/(cell*1.51)),22,142);
      dx=w/columns;dy=h/rows;
      plate.width=columns*2;plate.height=rows*2;
      lumas=new Uint8Array(plate.width*plate.height);
      thresholds=new Float32Array(columns*rows);
      for(let i=0;i<thresholds.length;i++) thresholds[i]=(random(i+3317)-.5)*.71;
      canvas.width=Math.round(w*pixelRatio);canvas.height=Math.round(h*pixelRatio);
      canvas.dataset.asciiCols=String(columns);canvas.dataset.asciiRows=String(rows);
      painted=false;
    }
    function project(w,h,pixelRatio,field) {
      const sw=columns*2,sh=rows*2;
      meter.drawImage(world,0,0,sw,sh);
      const raw=meter.getImageData(0,0,sw,sh).data;
      for(let i=0,j=0;i<raw.length;i+=4,j++)
        lumas[j]=(raw[i]*54+raw[i+1]*182+raw[i+2]*20)>>8;
      screen.setTransform(pixelRatio,0,0,pixelRatio,0,0);
      screen.fillStyle=canvasInk;
      screen.fillRect(0,0,w,h);
      for(let y=0,k=0;y<rows;y++) {
        let i=y*2*sw;
        for(let x=0;x<columns;x++,i+=2,k++) {
          const a=lumas[i],b=lumas[i+1],c=lumas[i+sw],d=lumas[i+sw+1];
          const average=(a+b+c+d)*.25;
          const high=Math.max(a,b,c,d);
          const horiz=(b+d-a-c)*.5, vert=(c+d-a-b)*.5;
          const detail=Math.max(Math.abs(horiz),Math.abs(vert));
          // A little sample headroom keeps veins and glass edges continuous
          // without making the diffuse shadows as loud as the focal subject.
          const ux=x/columns,uy=y/rows;
          const slit=field.y+(ux-field.x)*(field.angle-.5)*1.24;
          const offset=Math.abs(uy-slit);
          const slitEdge=clamp(1-offset/.11);
          const rim=field.tap>=0?Math.max(0,1-Math.abs(Math.hypot(ux-field.tapX,uy-field.tapY)-field.tap*.30)*39)*(1-field.tap):0;
          const ambient=average+(high-average)*.37;
          if (ambient<19.4+thresholds[k]*3.5 && detail<9) continue;
          const luminance=clamp(ambient*(1+field.strength*(slitEdge*1.49-.54))+rim*detail*.42,0,255);
          if(luminance<15.6+thresholds[k]*3.5 && detail<9) continue;
          let glyph=clamp(Math.floor((luminance-8)*.115+detail*.018+thresholds[k]),1,10);
          if(detail>13 && detail>luminance*.46 && glyph<7) {
            const u=Math.abs(horiz),v=Math.abs(vert);
            glyph=u>v*1.58?11:v>u*1.58?4:horiz*vert>=0?12:13;
          }
          const j=i*4,l=j+sw*4;
          const red=raw[j]+raw[j+4]+raw[l]+raw[l+4];
          const green=raw[j+1]+raw[j+5]+raw[l+1]+raw[l+5];
          const blue=raw[j+2]+raw[j+6]+raw[l+2]+raw[l+6];
          const color=green-red>15 && green-blue>8?2:red-blue>25 && red-green>8?1:blue-red>12?3:0;
          const tick=clamp(Math.floor(inkBase[luminance|0]+detail*.017),0,tints.length-1);
          screen.drawImage(type,glyph*pitchX,(color*tints.length+tick)*pitchY,pitchX,pitchY,
            x*dx,y*dy,dx,dy);
        }
      }
      if(!painted) canvas.dataset.raster='ascii';
      painted=true;
    }
    return {fit,project,makeType};
  })();
  if(!cameraRaster) return;

  const mottles = Array.from({length:119}, (_,id) => ({
    x:random(id+391)*2-1, y:random(id+175)*2-1, r:random(id+849),
    phase:random(id+3008)*Math.PI*2,
  }));
  const seeds = Array.from({length:count},(_,id) => ({
    u:random(id+7), v:random(id+1777), flight:random(id+1144)-.5, shift:random(id+3257),
  }));
  const opts = {
    moth: {x:.676,y:.47,s:1.025},
    boundary:{x:.71,y:.48,s:1},
    checkpoint:{x:.31,y:.5,s:1},
    arena:{x:.69,y:.50,s:.96},
    signature:{x:.67,y:.46,s:.95},
  };
  const wingPath = 'M8 160C28 127 83 103 143 87C192 74 255 35 333 25C331 44 310 66 300 87C293 104 287 125 274 139C264 148 257 151 254 162C246 173 237 176 228 182C220 193 210 193 201 204C191 204 184 209 174 214Q151 214 135 224Q98 226 71 216Q30 205 12 182Z';
  const backPath = 'M9 178Q43 164 103 173Q148 174 217 171Q215 201 193 215Q174 227 167 242Q156 250 146 257Q142 254 130 263Q115 267 107 275Q89 274 82 280Q71 275 59 278Q51 260 40 253Q31 245 26 221Q14 208 9 178Z';
  const mothImage = new Image();
  let imageReady = false;
  let mothMixSince = -Infinity;

  // A deterministic ranked sampling of ink. Every sample keeps its ID in all five forms.
  function sample(surface, x, y, zoom) {
    const g = surface.getContext('2d', {willReadFrequently:true});
    const {width:w,height:h} = surface;
    const px = g.getImageData(0,0,w,h).data;
    const fill = [];
    for (let j = 4; j < h-4; j += 4) for (let i = 4;i < w-4;i+=4) {
      const id=j*w+i, at=id*4;
      if (px[at+3]<138) continue;
      const lum=(.26*px[at]+.61*px[at+1]+.13*px[at+2])/255;
      if (lum<.23) continue;
      const weight= random(id+4990) * (.6+lum);
      fill.push([ (i-x)*zoom, (j-y)*zoom, lum, weight ]);
    }
    const sorted = fill.sort((a,b) => b[3]-a[3]).slice(0,count)
      .sort((a,b) => Math.round(a[0]/8)-Math.round(b[0]/8) || a[1]-b[1]);
    if (!sorted.length) return null;
    return Array.from({length:count},(_,i) => {
      const pt=sorted[Math.min(sorted.length-1,Math.floor(i*sorted.length/count))];
      return {x:pt[0],y:pt[1],l:pt[2],c:Math.abs(pt[1]+pt[0]*.26)<21?7:5};
    });
  }
  function fallbackMoth() {
    const surface = offscreen(740,396), g=surface.getContext('2d',{willReadFrequently:true});
    const main = new Path2D(wingPath), rear = new Path2D(backPath);
    g.translate(370,7);
    for (const sign of [-1,1]) {
      g.save();g.scale(sign,1);
      g.fillStyle='#8e9e73';g.fill(rear);
      g.fillStyle='#d2dfac';g.fill(main);
      g.save();g.clip(main);
      for(let j=0;j<11;j++) {
        g.beginPath();g.moveTo(13,181);
        g.quadraticCurveTo(78+11*j,142+3*j,330-19*j,29+j*17);
        g.strokeStyle=j%2?'#697959':'#a3b28a';g.lineWidth=3+j%3;
        g.stroke();
      }
      g.restore();g.restore();
    }
    g.fillStyle='#b1c193';g.beginPath();g.ellipse(0,179,21,36,0,0,Math.PI*2);g.fill();
    g.fill(new Path2D('M-19 194Q-23 262 0 317Q23 262 19 194Z'));
    g.strokeStyle='#d2dfac';g.lineWidth=2.6;g.stroke(new Path2D('M-9 157Q-21 132 -47 119T-73 94M9 157Q21 132 47 119T73 94'));
    return sample(surface,370,171,1);
  }

  const point = (a,b,t,noise=0) => {
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    return [a[0]+dx*t-dy/len*noise,a[1]+dy*t+dx/len*noise];
  };
  const oval = (cx,cy,rx,ry,t) => [cx+rx*Math.cos(t*Math.PI*2),cy+ry*Math.sin(t*Math.PI*2)];
  function segment(points, t, noise=0) {
    const j=(points.length-1)*clamp(t);
    const i=Math.min(points.length-2,Math.floor(j));
    return point(points[i],points[i+1],j-i,noise);
  }
  const layers = [
    [[-265,-26],[-45,-143],[264,-63],[49,61],[-265,-26]],
    [[-265,51],[-45,-62],[264,16],[49,141],[-265,51]],
  ];
  const handoff = [[-286,35],[-202,35],[-172,-53],[-89,-53],[-61,73],[43,73],[87,8],[219,8],[275,-81]];
  const checkpointNodes=[[-202,35],[-89,-53],[43,73],[219,8]];
  const podiums = [
    {x:-173,y:-103,w:107,h:234,n:'10'},
    {x:4,y:-66,w:93,h:197,n:'22'},
    {x:173,y:-5,w:83,h:136,n:'46'},
  ];
  const signature = [[-276,59],[-258,20],[-231,-31],[-242,39],[-200,-11],[-215,40],[-173,5],[-160,33],
    [-142,11],[-122,-2],[-130,29],[-110,40],[-80,10],[-61,18],[-34,-4],[-46,45],[-13,19],[9,36],
    [28,16],[40,-58],[67,-105],[79,-72],[61,-19],[32,41],[79,8],[96,39],[128,22],[149,40],
    [177,27],[193,14],[202,29],[223,16],[246,31],[267,11],[284,18]];
  const parallaxVein = [
    [[-301,13],[-220,-11],[-153,-19],[-73,-7],[0,25],[91,-1],[189,-33],[298,-88]],
    [[-295,42],[-219,32],[-134,-9],[-45,-62],[41,-39],[139,-13],[228,8],[290,-26]],
    [[-286,35],[-202,35],[-172,-53],[-61,73],[43,73],[87,8],[219,8],[275,-81]],
    [[-303,131],[-252,131],[-173,-103],[-80,131],[4,-66],[92,131],[173,-5],[290,131]],
    [[-290,78],[-224,83],[-140,91],[-58,89],[41,85],[121,82],[212,63],[276,29]],
  ];
  const mk = (positions, sort=true) => sort ? positions.sort((a,b) => Math.round(a.x/8)-Math.round(b.x/8)||a.y-b.y) : positions;
  const pointsBoundary=mk(seeds.map((r,id) => {
    const layer=r.u>.53?1:0, sc=layers[layer];
    let xy;
    if (id%5<3) xy=segment(sc,r.v,r.flight*5);
    else {
      const u=.16+.7*r.v, v=.12+.74*r.shift, A=sc[0], B=sc[1], D=sc[3];
      xy=[ A[0]+(B[0]-A[0])*u+(D[0]-A[0])*v,A[1]+(B[1]-A[1])*u+(D[1]-A[1])*v ];
    }
    return {x:xy[0],y:xy[1],l:(layer?.35:.52)+r.shift*.36,c:layer?2:1};
  }));
  const pointsCheckpoint=mk(seeds.map((r,id) => {
    const n=checkpointNodes[id%4];
    const xy=id%4===0?segment(handoff,r.u,r.flight*5):
      oval(n[0],n[1],24+r.v*24,20+r.v*21,r.u);
    return {x:xy[0],y:xy[1],l:.5+r.shift*.41,c:id%3?4:1};
  }));
  const pointsArena=mk(seeds.map((r,id) => {
    const n=podiums[id%3], s=r.shift<.5?-1:1;
    const x=n.x+r.flight*n.w*.90, y=n.y+n.h*r.u, low=id%5===0;
    return {x:low?mix(-280,280,r.u):(id%7<4?x:n.x+s*(n.w/2+r.flight*2)),
      y:low?131+r.flight*4:y,l:.44+r.shift*.47,c:id%6?6:5};
  }));
  const pointsSignature=mk(seeds.map((r,id) => {
    const xy=id%7===0?point([-283,-109],[280,-99],r.u,r.flight*4):id%5===0?segment(parallaxVein[4],r.u,r.flight*5):
      segment(signature,r.u,r.flight*6);
    return {x:xy[0],y:xy[1],l:.49+r.shift*.42,c:id%4?5:6};
  }));
  // The same shutter examines six distinct pieces of work. These are
  // composed illustrations of the credits, not generic adjacent cards.
  const exhibits = {
    gitea:{beat:1,shape:[
      [[-257,-38],[-56,-139],[243,-71],[37,34],[-257,-38]],
      [[-257,44],[-56,-58],[243,11],[37,118],[-257,44]],
      [[-221,-31],[-221,49]],[[201,-54],[201,27]]
    ]},
    jenkins:{beat:1,shape:[
      [[-207,126],[-207,-104],[-64,-104],[-64,126],[-207,126]],
      [[66,126],[66,-126],[207,-126],[207,126],[66,126]],
      [[-175,-71],[-98,-71],[-98,97],[-175,97]],
      [[99,-93],[176,-93],[176,96],[99,96]],
      [[-207,126],[207,126]],[[-111,11],[-31,11],[6,-38],[45,41],[99,41]]
    ]},
    librenms:{beat:1,shape:[
      [[-248,109],[-248,-119]],[[-248,109],[249,109]],
      [[-241,78],[-177,77],[-161,27],[-126,27],[-92,53],[-63,-34],[-28,15],[0,15],[38,-77],[70,55],[102,-6],[131,-6],[161,75],[247,75]],
      [[-236,88],[-176,88],[-148,60],[-104,86],[-61,41],[-27,77],[8,64],[37,-29],[67,88],[126,61],[158,85],[240,85]],
      [[-238,-72],[-216,-72]],[[-238,-30],[-216,-30]],[[-238,14],[-216,14]]
    ]},
    contextforge:{beat:2,shape:[
      [[-258,36],[-187,36],[-136,-53],[-51,-53],[-9,57],[86,57],[125,-5],[241,-5]],
      [[-258,22],[-233,36],[-258,51]],[[-154,-64],[-137,-84],[-118,-62]],
      [[-17,49],[-9,77],[17,57]],[[230,-22],[255,-5],[230,13]]
    ]},
    frostbite:{beat:2,shape:Array.from({length:6},(_,arm)=>{
      const angle=arm*Math.PI/3-Math.PI/2, c=Math.cos(angle),s=Math.sin(angle);
      const rotate=(a,b)=>[a*c-b*s,a*s+b*c];
      return [[13,0],[133,0],[91,0],[63,32],[91,0],[63,-32]].map(([a,b])=>rotate(a,b));
    })},
    luatools:{beat:2,shape:[
      [[-244,68],[-169,-99],[171,-99],[244,68],[-244,68]],
      [[-244,68],[-244,95],[244,95],[244,68]],
      [[-153,-57],[-101,-17],[-151,24]],[[-80,24],[-4,24]],
      [[52,-49],[113,-49],[113,18],[52,18],[52,-49]],
      [[145,-38],[179,-38]],[[151,-6],[185,-6]],[[160,25],[192,25]]
    ]},
  };
  for (const [name,item] of Object.entries(exhibits)) {
    item.ink = item.beat===2?'#edbf86':'#d8e6d3';
    item.points=mk(seeds.map((r,i)=>{
      const edge=item.shape[i%item.shape.length],xy=segment(edge,r.u,r.flight*(i%5?3:8));
      return {x:xy[0],y:xy[1],l:.49+r.shift*.49,c:item.beat===2?4:5};
    }));
  }
  function drawExhibit(item,a) {
    for(const [i,path] of item.shape.entries())
      stroke(path,item.ink,(i===2?.87:.69)*a,i===2?2.9:1.85,i===3?[4,3]:null);
  }

  let pointsMoth=fallbackMoth();
  const frames = [pointsMoth,pointsBoundary,pointsCheckpoint,pointsArena,pointsSignature];
  if (!pointsMoth) return;

  let width=0,height=0,dpr=1,renderDpr=1, compact=false, anchors=[], visible=true, frame=0, dirty=true;
  let lastPaint=0, lastScroll=0, recentCost=0, thin=false, pointerX=0,pointerY=0, activeX=0,activeY=0;
  let cachedView=null;
  // Aperture Type: live HTML is the projection surface. The scene clock
  // moves the actual letters; the canvas never stands in for readable copy.
  function setupType() {
    const identity = document.querySelector('#hero-title');
    const target = 'h1, h2:not(.visually-hidden), .beat-inner a, .beat-inner summary, .beat-inner button, .results th, .results td';
    const heroLetters = [];
    beats.forEach(beat => {
      const items = [...beat.querySelectorAll(target)].filter(el => !el.querySelector('a'));
      items.forEach((el,row) => {
        const spoken = el.textContent.replace(/\s+/g,' ').trim();
        if (!spoken) return;
        if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label',spoken);
        const walker = document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) if (/\S/.test(walker.currentNode.data)) nodes.push(walker.currentNode);
        const total = Math.max(1,nodes.reduce((sum,n)=>sum+Array.from(n.data.replace(/\s/g,'')).length,0)-1);
        let index = 0;
        el.classList.add('type-target');
        el.style.setProperty('--type-row', String(Math.min(row,4)));
        for (const node of nodes) {
          const replaced = document.createDocumentFragment();
          for (const piece of node.data.split(/(\s+)/)) {
            if (!piece) continue;
            if (!/\S/.test(piece)) {
              replaced.append(document.createTextNode(piece));
              continue;
            }
            const word = document.createElement('span');
            word.className = 'type-word';
            word.setAttribute('aria-hidden','true');
            for (const ch of Array.from(piece)) {
              const glyph = document.createElement('span');
              const ink = document.createElement('span');
              const rank = index/total;
              glyph.className = 'type-glyph';
              glyph.style.setProperty('--type-order',rank.toFixed(3));
              glyph.style.setProperty('--type-fan',(rank*2-1).toFixed(3));
              glyph.style.setProperty('--type-step',String(index++));
              ink.className = 'type-ink';
              ink.textContent = ch;
              glyph.append(ink);
              word.append(glyph);
              if (el===identity) heroLetters.push(ink);
            }
            replaced.append(word);
          }
          node.replaceWith(replaced);
        }
      });
    });
    beats.forEach(beat => {
      for (const link of beat.querySelectorAll(':is(a,button,summary).type-target')) {
        let release;
        const clear = () => {
          window.clearTimeout(release);
          delete link.dataset.typePressed;
        };
        link.addEventListener('pointerdown',event => {
          if (reduce.matches || event.button !== 0) return;
          clear();
          link.dataset.typePressed='true';
          release=window.setTimeout(clear,225);
        },{passive:true});
        link.addEventListener('pointercancel',clear,{passive:true});
      }
    });
    document.documentElement.dataset.typeReady = 'true';
    const nodes = beats.map(el=>el.querySelector('.beat-inner'));
    const windows = [];
    const recorded = [];
    let introDone = false, nextSweep = 0, lastSweep = [];
    function measure(start, view) {
      nodes.forEach((node,i) => {
        if (!node) return;
        const box = node.getBoundingClientRect(), top = box.top+start, bottom = box.bottom+start;
        const inStart = Math.min(anchors[i]-view*.39,top-view*.96);
        const inEnd = Math.max(inStart+view*.26,Math.min(anchors[i]+view*.05,top-view*.43));
        const outStart = Math.max(anchors[i]+view*.13,top-view*.3);
        const outEnd = Math.max(outStart+view*.22,Math.min((anchors[i+1]??Infinity)-view*.025,bottom+view*.04));
        windows[i] = {inStart,inEnd,outStart,outEnd};
      });
    }
    function sweep(heavy) {
      lastSweep.forEach(a=>a.cancel());
      lastSweep = heroLetters.flatMap((ink,i) => {
        if (!ink.animate) return [];
        const height = heavy ? (i<7 ? -20 : 19) : -7;
        const skew = heavy ? (i<7 ? -10 : 8) : -3;
        return [ink.animate([
          {offset:0, transform:'none'},
          {offset:.31,transform:`translate3d(0,${height}px,0) rotateX(${skew}deg)`,color:'#fff2d5',
            textShadow:heavy?'0 0 15px #f7bd7370':'0 0 10px #f7bd7350'},
          {offset:.69,transform:heavy?'translate3d(0,3px,0) rotateX(2deg)':'translate3d(0,1px,0)'},
          {offset:1,transform:'none'},
        ],{duration:heavy?550:390,delay:(heavy?70:0)+i*(heavy?30:36),easing:'cubic-bezier(.22,.72,.24,1)'})];
      });
      if(identity) {
        identity.classList.toggle('type-scanning',heavy);
        identity.classList.toggle('type-idle-scan',!heavy);
      }
    }
    function update(p,now,pageTop) {
      if (reduce.matches) return;
      const active = Math.round(p);
      beats.forEach((beat,i) => {
        const w=windows[i];
        if (!w) return;
        const lens=smooth(clamp((pageTop-w.inStart)/(w.inEnd-w.inStart)));
        const enter=i===0?1:lens;
        const leave=i===beats.length-1?0:smooth(clamp((pageTop-w.outStart)/(w.outEnd-w.outStart)));
        const shutter=clamp(.50+(p-i)*1.22,-.4,1.45);
        const state=leave>.035?'away':enter<.99?'enter':active===i?'hold':'ready';
        const a=enter.toFixed(3),b=leave.toFixed(3),c=shutter.toFixed(2);
        const signature=a+'|'+b+'|'+c+'|'+state;
        if (recorded[i]===signature) return;
        recorded[i]=signature;
        beat.style.setProperty('--type-enter',a);
        beat.style.setProperty('--type-out',b);
        beat.style.setProperty('--type-shutter',c);
        beat.dataset.typeState=state;
        beat.dataset.typeProgress=a;
      });
      if (!introDone) {
        introDone=true;
        if (p<.035) sweep(true);
        nextSweep=now+4900;
      } else if (now > nextSweep && p<.035 && now-lastScroll>650) {
        sweep(false);
        nextSweep=now+4820;
      }
    }
    reduce.addEventListener('change',() => {
      if (reduce.matches) {
        lastSweep.forEach(a=>a.cancel());
        identity?.classList.remove('type-scanning','type-idle-scan');
      }
    });
    return {measure,update};
  }
  const apertureType = setupType();

  const readingBounds=[];
  function geom() {
    const rect=canvas.getBoundingClientRect();
    if (rect.width<2 || rect.height<2) return;
    width=rect.width; height=rect.height; compact=compactQuery.matches;
    dpr=Math.min(window.devicePixelRatio||1,compact?1.45:1.65);
    renderDpr=compact?.73:.55;
    world.width=Math.round(width*renderDpr);world.height=Math.round(height*renderDpr);
    cameraRaster.fit(width,height,compact,dpr);
    const pageTop=scrollY;
    const maxScroll=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    anchors=beats.map((el,i) => {
      const r=el.getBoundingClientRect();
      readingBounds[i]={top:pageTop+r.top,bottom:pageTop+r.bottom};
      return clamp(pageTop+r.top+Math.min(r.height*.24,innerHeight*.24)-innerHeight*(compact?.39:.51),0,maxScroll);
    });
    for(let i=1;i<anchors.length;i++) anchors[i]=Math.max(anchors[i],anchors[i-1]+1);
    apertureType.measure(pageTop,innerHeight);
    cachedView=stage.getBoundingClientRect();
    dirty=true; request();
  }
  let resizeFrame=0;
  function scheduleGeom() {
    if (!resizeFrame) resizeFrame=requestAnimationFrame(() => { resizeFrame=0; geom(); });
  }
  function sceneProgress(y) {
    for(let i=0;i<4;i++) {
      if(y<=anchors[i+1]) return i+clamp((y-anchors[i])/(anchors[i+1]-anchors[i]));
    }
    return 4;
  }
  const placeScale=() => clamp(Math.min(width*(compact?.94:.59)/740,height*(compact?.93:.82)/396), .14, 1.65);
  function stroke(pts,ink,a,w=1,dash=null) {
    if(!pts.length || a<=.002) return;
    ctx.globalAlpha=a;ctx.lineWidth=w;ctx.strokeStyle=ink;
    ctx.setLineDash(dash||[]);ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length;i++) ctx.lineTo(pts[i][0],pts[i][1]);
    ctx.stroke();ctx.setLineDash([]);
  }
  function ellipse(x,y,rx,ry,ink,a,w=1,dash=null) {
    if(a<=.002) return;
    ctx.globalAlpha=a;ctx.lineWidth=w;ctx.strokeStyle=ink;ctx.setLineDash(dash||[]);
    ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
  }
  function label(word,x,y,c,a,size=12) {
    ctx.globalAlpha=a;ctx.fillStyle=c;ctx.font='500 '+size+'px '+mono;
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(word,x,y);
  }
  function structures(id,a,inkProgress=1) {
    if(a<.012) return;
    if(id===0) {
      stroke([[-303,92],[-272,105],[-246,108]],moss,.37*a,.8);
      stroke([[248,108],[274,105],[306,89]],moss,.37*a,.8);
    } else if(id===1) {
      for (const face of [...layers].reverse()) {
        ctx.globalAlpha=.38*a;ctx.fillStyle='#536956';ctx.beginPath();
        face.forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
      }
      layers.forEach((face,i) => {
        stroke(face,i?high:moss,.53*a,1.1,i?[5,5]:[]);
        stroke(face.map(([x,y])=>[x,y+4]),moss,.22*a,.8);
      });
      [[-265,-26],[-45,-143],[264,-63],[49,61]].forEach(([x,y])=>stroke([[x,y],[x,y+76]],moss,.38*a,1,[2,5]));


    } else if(id===2) {
      stroke(handoff,amber,.83*a,1.8,[6,4]);

      checkpointNodes.forEach(([x,y],i) => {
        ctx.globalAlpha=.53*a;ctx.fillStyle='#100f0e';ctx.beginPath();ctx.ellipse(x,y+4,36,24,-.10,0,Math.PI*2);ctx.fill();
        ellipse(x,y,34,20,amber,.79*a,1.25);
        ellipse(x,y,25,13,'#b18562',.43*a,1);

      });
    } else if(id===3) {
      ctx.globalAlpha=.58*a;ctx.fillStyle='#171611';ctx.beginPath();
      [[-297,131],[278,131],[302,139],[288,144],[-312,144]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
      stroke([[-287,131],[285,131]],'#9a9e83',.53*a,1.15);
      podiums.forEach(({x,y,w,n}) => {
        const L=x-w*.52,R=x+w*.52;
        ctx.globalAlpha=.83*a;ctx.fillStyle='#35363c';ctx.beginPath();
        [[L,131],[L,y],[R,y],[R,131]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        ctx.globalAlpha=.68*a;ctx.fillStyle='#555159';ctx.beginPath();
        [[L,y],[L+16,y-9],[R+16,y-9],[R,y]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        ctx.globalAlpha=.82*a;ctx.fillStyle='#1e2026';ctx.beginPath();
        [[R,131],[R+16,122],[R+16,y-9],[R,y]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        stroke([[L,131],[L,y],[R,y],[R,131]],'#a6a6a8',.72*a,2.1);
        stroke([[R,131],[R+16,122],[R+16,y-9],[R,y]],'#95929b',.50*a,.9);
        label(n,x,y+Math.min(52,(131-y)*.42),'#e9e5da',.96*a,57);
      });
    } else {
      const end=Math.max(1,Math.floor((signature.length-1)*inkProgress));
      const trace=signature.slice(0,end);
      trace.push(segment(signature,inkProgress));
      stroke(trace.map(([x,y])=>[x,y+2.6]),'#0c0d0b',.75*a,3);
      stroke(trace,'#e4e1d6',.91*a,3.5);

    }
  }

  // THE BLIND OBSERVATORY. The aperture, glass, bench, gallery and seal
  // are one surface under one scroll-driven camera, never separate canvases.
  const observatorySurface = offscreen(2,2);
  const obs = observatorySurface.getContext('2d',{alpha:false});
  const rimRoute = [
    [[-1.40,.62],[-.79,.48],[.08,.19],[.93,-.06],[1.54,-.08]],
    [[-1.45,.61],[-.73,.36],[.08,.19],[1.01,.07],[1.57,-.26]],
    [[-1.57,.61],[-.81,.54],[.01,.22],[.74,.47],[1.54,.14]],
    [[-1.50,.68],[-.78,.49],[.04,.42],[.75,.50],[1.55,.31]],
    [[-1.57,.62],[-.85,.46],[.02,.26],[.83,.35],[1.61,.13]],
  ];
  const cameraPath = [
    {pan:-.10,tilt:-.09,depth:1.03,room:[28,28,27], key:[226,199,154]},
    {pan:.08,tilt:-.17,depth:1.09,room:[23,33,29], key:[166,200,170]},
    {pan:-.26,tilt:.16,depth:.77,room:[34,24,21], key:[229,155,104]},
    {pan:.18,tilt:-.11,depth:1.21,room:[26,27,31], key:[184,191,220]},
    {pan:.02,tilt:0,depth:.90,room:[15,15,17], key:[227,224,211]},
  ];
  const obsCache={key:'',w:0,h:0};
  const tint = (a, alpha = 1) => 'rgba('+a.map(v=>Math.round(v)).join(',')+','+alpha+')';
  const jump = (a,b,t) => a.map((v,i)=>mix(v,b[i],t));
  function observatory(scene,t,p,originX,originY,registerX,registerY,field) {
    if(!obs) return;
    const res=compact?.72:.60, W=Math.ceil(width*res), H=Math.ceil(height*res);
    const ck=[W,H,(p*190)|0,originX>>2,originY>>2,registerX>>2,registerY>>2,(field.strength*18)|0,(field.angle*28)|0,(field.y*22)|0].join(':');
    if(obsCache.key!==ck) {
      if(W!==obsCache.w||H!==obsCache.h){observatorySurface.width=W;observatorySurface.height=H;}
      Object.assign(obsCache,{key:ck,w:W,h:H});
      obs.setTransform(res,0,0,res,0,0);
      const C = cameraPath[scene], D=cameraPath[scene+1], f=smooth(p-scene);
      const key=jump(C.key,D.key,t), room=jump(C.room,D.room,t);
      const amber=[239,173,101], graphite=[18,19,22], coal=[8,9,11];
      const lens=clamp(Math.min(width*(compact?.37:.287),height*(compact?.31:.46)),65,540);
      const pan=mix(C.pan,D.pan,f), tilt=mix(C.tilt,D.tilt,f), zoom=mix(C.depth,D.depth,f);
      const cx=mix(originX,width*(compact?.5:.60),.11), cy=originY;
      // The same projection is used for the near aperture, scene foundations
      // and the joined light. z=-1 is close, z=2 is the distant observation wall.
      const P=(x,y,z=0)=>{
        const depth=1/Math.max(.52,1+z*.25);
        const skew=tilt*x*.14;
        return [cx+(x+pan*z*.45)*lens*depth,cy+(y+skew)*lens*depth];
      };
      const path=(pts)=>{
        obs.beginPath();pts.forEach(([x,y],i)=>i?obs.lineTo(x,y):obs.moveTo(x,y));
      };
      const poly=(world,color,alpha=1)=>{
        obs.globalAlpha=alpha;obs.fillStyle=color;path(world.map(v=>P(...v)));obs.closePath();obs.fill();obs.globalAlpha=1;
      };
      const line=(world,color,breadth=.9,alpha=1,stipple=false)=>{
        obs.globalAlpha=alpha;obs.strokeStyle=color;obs.lineWidth=breadth;
        obs.setLineDash(stipple?[2,8]:[]);path(world.map(v=>P(...v)));obs.stroke();obs.setLineDash([]);obs.globalAlpha=1;
      };
      const glow=(a,b,color,width,weight)=>{
        const [x,y]=P(...a),[X,Y]=P(...b);
        const g=obs.createLinearGradient(x,y,X,Y);
        g.addColorStop(0,tint(color,0));g.addColorStop(.43,tint(color,weight));g.addColorStop(1,tint(color,.045));
        obs.strokeStyle=g;obs.lineWidth=width;obs.beginPath();obs.moveTo(x,y);obs.lineTo(X,Y);obs.stroke();
      };
      const base=obs.createLinearGradient(0,0,width*.69,height);
      base.addColorStop(0,'#08090c');base.addColorStop(.43,'#0d0e12');base.addColorStop(1,'#101116');
      obs.fillStyle=base;obs.fillRect(0,0,width,height);
      // The near-left mass does not repeat like a tunnel. On portrait, both
      // edges remain in black to preserve room around the complete wings.
      poly([[-4,-2,1.9],[-.93,-2.30,1.9],[-1.22,-.35,1.9],[-1.64,.83,1.9],[-4,1.46,1.9]],'#090a0e',.93);
      poly([[-1.22,-.35,1.9],[-.96,-2.3,1.9],[-.81,-2,1.9],[-1.02,-.24,1.9],[-1.64,.83,1.9]],tint(room,.5));
      poly([[1.35,-2.3,1.4],[3.9,-1.5,1.4],[3.9,.79,1.4],[1.71,.32,1.4],[1.28,-.41,1.4]],'#080a0d',.71);
      const floorY=.93+Math.sin((p+.1)*1.05)*.08;
      const reach=Math.max(2.8,(height-cy)/lens*1.22);
      poly([[-3.7,reach*.60,-.43],[-.21,floorY,2],[3.4,.76,2],[4.2,reach*.84,-.46],[-4.1,reach,-.43]],tint(room,.61));
      poly([[-3.7,reach*.60,-.40],[-.21,floorY,2],[.14,floorY+.06,2],[-2.14,reach-.02,-.4]],'#0a0b0e',.62);
      poly([[.14,floorY+.06,2],[.60,floorY+.04,2],[-.19,reach,-.42],[-1.04,reach,-.42]],'#16151b',.77);
      line([[-2.81,reach*.68,.33],[-.21,floorY,2],[2.85,.80,2]],tint(key,.20),1.75);
      line([[-.86,reach+.2,-.43],[.33,floorY+.18,2],[1.90,floorY+.04,2]],tint(key,.21),1.75);
      line([[1.90,reach+.1,-.34],[1.67,floorY+.15,2]],tint(key,.12),1.35);
      if(p<1.31) {
        // An eclipsed O counter blocks the pale slit. As the lens approaches,
        // the fixed O lips pass out of frame, revealing the gate behind them.
        const travel=smooth((p-.10)/.92), gate=1-smooth((p-.81)/.43);
        const rx=lens*(1+travel*1.49)/zoom, ry=rx*(compact?.91:.74);
        const X=cx-lens*.07,Y=cy-lens*.09;
        const B=obs.createLinearGradient(X-rx,Y-ry,X+rx,Y+ry);
        B.addColorStop(0,'#252321');B.addColorStop(.29,'#0c0d10');B.addColorStop(.69,'#090a0d');B.addColorStop(1,'#40382e');
        obs.save();obs.translate(X,Y);obs.rotate(-.23+.25*travel);obs.globalAlpha=gate;
        obs.beginPath();obs.ellipse(rx*.025,ry*.08,rx*1.046,ry*1.05,0,0,Math.PI*2);
        obs.moveTo(rx*.77,0);obs.ellipse(0,0,rx*.77,ry*.72,0,0,Math.PI*2);
        obs.fillStyle='#08090b';obs.fill('evenodd');
        obs.beginPath();obs.ellipse(0,0,rx,ry,0,0,Math.PI*2);
        obs.moveTo(rx*.77,0);obs.ellipse(0,0,rx*.77,ry*.72,0,0,Math.PI*2);obs.fillStyle=B;obs.fill('evenodd');
        const streak=obs.createLinearGradient(-rx,-ry,rx,ry);
        streak.addColorStop(0,'#b09577');streak.addColorStop(.38,'#574637');streak.addColorStop(.72,'#151619');streak.addColorStop(1,'#80705c');
        obs.strokeStyle=streak;obs.lineWidth=Math.max(2.2,lens*.0086);obs.beginPath();
        obs.ellipse(0,0,rx*.997,ry*.997,0,Math.PI*1.15,Math.PI*2.12);obs.stroke();
        obs.beginPath();obs.ellipse(0,0,rx*.776,ry*.725,0,Math.PI*.05,Math.PI*1.82);obs.strokeStyle='#756449';obs.stroke();
        // Shader-free eclipse: grazing light sits in the negative O, not
        // behind the whole figure, so the surrounding field stays dark.
        obs.save();obs.globalAlpha=gate*.8;obs.beginPath();obs.ellipse(0,0,rx*.765,ry*.714,0,0,Math.PI*2);obs.clip();
        const slit=obs.createLinearGradient(0,-ry,0,ry);
        slit.addColorStop(0,'#090a0e');slit.addColorStop(.46,'#131217');slit.addColorStop(.53,'#654b33');slit.addColorStop(.61,'#100e13');slit.addColorStop(1,'#080a0d');
        obs.fillStyle=slit;obs.fillRect(-rx,-ry,rx*2,ry*2);
        obs.strokeStyle=tint([242,211,164],.82);obs.lineWidth=Math.max(1,lens*.008);
        const apertureY=ry*(.16-.23*travel+field.strength*(field.angle-.5)*.69);
        const pitch=(.17+field.strength*(field.angle-.5)*1.12)*ry;
        obs.beginPath();obs.moveTo(-rx,apertureY+pitch);obs.lineTo(rx,apertureY-pitch);obs.stroke();
        obs.fillStyle='#0a0a0e';obs.beginPath();
        obs.moveTo(-rx,apertureY+pitch+ry*.05);obs.lineTo(rx,apertureY-pitch+ry*.05);obs.lineTo(rx,ry);obs.lineTo(-rx,ry);obs.closePath();obs.fill();
        obs.restore();obs.restore();
      }
      const facet=smooth((p-.36)/.50)*(1-smooth((p-1.35)/.52));
      if(facet>.004) {
        const fold=smooth((p-.57)/.55);
        for(const side of [1,-1]) {
          const lip=mix(.18,.02,fold)*side, z=side*.24;
          const glass=[[lip,-.94,z],[side*1.49,-.54,z],[side*1.38,1.18,z],[lip,.46,z]];
          const echo=glass.map(([a,b,c])=>[a+side*.10,b+.10,c-.09]);
          poly(echo,'#1e302a',facet*.76);
          poly(glass,'#293630',facet*.63);line(glass.concat([glass[0]]),tint(key,.61),2.1,facet);
          line([glass[0],glass[3]],'#c1d4c1',Math.max(2.6,lens*.008),facet*.72);
          for(let i=1;i<5;i++) {
            const u=i*.13;
            line([[mix(lip,side*1.23,u),mix(-.88,-.59,u),z],[mix(lip,side*1.11,u),mix(.35,.95,u),z]],tint(key,.21),.8,facet);
          }
        }
      }
      const bench=smooth((p-1.42)/.42)*(1-smooth((p-2.36)/.42));
      if(bench>.004) {
        const a=[-1.82,.29,.34],b=[-.40,-.74,.34],c=[1.63,-.18,.34],d=[.99,1.03,.34],e=[-.71,1.36,.34];
        poly([a,e,[e[0],e[1]+.27,.29],[-1.69,.57,.29]],'#110d0e',bench);
        poly([e,d,[1.04,1.27,.26],[e[0],1.57,.26]],'#201715',bench);
        poly([a,b,c,d,e],'#3a2725',bench);
        line([a,b,c],tint(amber,.56),2.8,bench);
        line([c,d,e],tint(amber,.34),2.35,bench);
        line([[e[0],1.43,.30],[-.40,1.38,.30],[1.04,1.14,.30]],tint(amber,.19),1.6,bench);
        poly([[-1.11,.43,.33],[-.46,-.49,.33],[.46,-.32,.33],[.14,.45,.33],[-.22,.89,.33]],'#3a2927',bench);
        poly([[.14,.45,.32],[.46,-.32,.32],[.37,-.35,.32],[.02,.47,.32],[-.31,1.12,.32],[-.21,1.22,.32]],'#100e11',bench);
        glow(a,c,amber,lens*.018,bench*.40);
        line([a,[-.58,.02,.28],[-.08,.19,.28],[.14,.46,.28],d],tint(amber,.82),Math.max(2.2,lens*.0074),bench);
        for(let i=0;i<8;i++) {
          const k=i/12;
          line([[-1.26+k*.56,.55+k*.65,.29],[-.65+k*.76,.36+k*.66,.29]],tint(amber,.16),.7,bench);
        }
      }
      const gallery=smooth((p-2.45)/.38)*(1-smooth((p-3.35)/.39));
      if(gallery>.004){
        const plaza=[[-2,.64,1],[-.72,.33,1],[.54,.41,1],[1.90,.22,1],[2.25,1.38,1],[-2.36,1.52,1]];
        poly(plaza,'#1f222b',gallery);line(plaza.slice(0,4),tint(key,.40),1.5,gallery);
        line([[-1.94,.82,1],[-.26,.70,1],[2.10,.40,1]],tint(key,.23),1.1,gallery);
      }
      const ending=smooth((p-3.39)/.47);
      if(ending>.001) {
        // No tail text or lighting effects: the hero shadow narrows to the
        // cold, nearly-flat graphite seal. The handwritten cut is drawn later.
        poly([[-3.6,-2.12,.2],[1.6,-2.17,.2],[1.77,.83,.2],[-.72,1.62,.2],[-3.48,.98,.2]],'#0a0b0e',ending*.91);
        poly([[-1.68,-1.01,.31],[1.38,-1.02,.31],[1.56,-.79,.31],[1.40,.87,.31],[1.13,1.09,.31],[-1.69,1.15,.31]],'#232427',ending*.85);
        poly([[-1.62,-.97,.24],[1.31,-.98,.24],[1.47,-.76,.24],[1.33,.80,.24],[1.11,1.00,.24],[-1.62,1.02,.24]],'#0b0c0e',ending);
        line([[-1.62,-.97,.24],[1.31,-.98,.24],[1.47,-.76,.24]],'#bdbbab',2.2,ending*.47);
      }
      const relay=rimRoute[scene].map((v,i)=>jump(v,rimRoute[scene+1][i],t).concat([.87-i*.13]));
      const launch=P(...relay[0]), destination=P(...relay[relay.length-1]);
      const pathInk=obs.createLinearGradient(...launch,...destination);
      pathInk.addColorStop(0,tint(key,.015));pathInk.addColorStop(.52,tint(key,.70));pathInk.addColorStop(1,tint(key,.10));
      obs.globalAlpha=1-ending*.91;obs.strokeStyle=pathInk;obs.lineWidth=Math.max(1.1,lens*.0037);
      obs.beginPath();obs.moveTo(...launch);
      obs.quadraticCurveTo(...P(...relay[1]),registerX,registerY);
      obs.quadraticCurveTo(...P(...relay[3]),...destination);obs.stroke();obs.globalAlpha=1;
      const edge=obs.createLinearGradient(0,0,width,0);
      edge.addColorStop(0,'#07080bad');edge.addColorStop(.16,'#07080b36');edge.addColorStop(.77,'#07080b00');edge.addColorStop(1,'#07080b55');
      obs.fillStyle=edge;obs.fillRect(0,0,width,height);
    }
    ctx.globalAlpha=1;ctx.drawImage(observatorySurface,0,0,width,height);
  }

  const shutterButton=document.querySelector('#shutter-toggle');
  const shutterAngle=document.querySelector('#shutter-angle');
  const shutterControl=shutterButton?.closest('.shutter-control');
  const artifactCards=[...document.querySelectorAll('details[data-artifact]')];
  const lenses=names.map(()=>({name:'',from:'',at:-Infinity}));
  let hoverCard=null, sliderHeld=false, shutterLocked=false, shutterValue=.5;
  let restX=.5, restY=.4, fieldPower=0, fieldAngle=.5, fieldY=.43, lastCut=-Infinity, cursorIn=false;
  let clickX=.5, clickY=.45;

  function setShutter(locked) {
    shutterLocked=locked;
    if(shutterButton) shutterButton.setAttribute('aria-pressed',String(locked));
    lastCut=performance.now();
    clickX=compact?.54:.72;clickY=compact?.28:.47;
    dirty=true;request();
  }
  function requestExhibit() { dirty=true;request(); }
  if(shutterButton && shutterAngle) {
    shutterButton.addEventListener('click',()=>setShutter(!shutterLocked));
    let touchStartValue=null;
    shutterAngle.addEventListener('pointerdown',event=>{
      if(event.pointerType==='touch') touchStartValue=shutterAngle.value;
      sliderHeld=true;
      requestExhibit();
    },{passive:true});
    shutterAngle.addEventListener('pointerup',()=>{
      sliderHeld=false;
      const touched=touchStartValue!==null;
      touchStartValue=null;
      if(touched && !shutterLocked) setShutter(true);
      else requestExhibit();
    },{passive:true});
    shutterAngle.addEventListener('pointercancel',()=>{
      sliderHeld=false;
      if(touchStartValue!==null) {
        shutterAngle.value=touchStartValue;
        shutterValue=Number(touchStartValue)/100;
        shutterAngle.style.setProperty('--scan-value',touchStartValue+'%');
      }
      touchStartValue=null;
      requestExhibit();
    },{passive:true});
    shutterAngle.addEventListener('blur',()=>{sliderHeld=false;requestExhibit();},{passive:true});
    shutterAngle.addEventListener('input',()=>{
      shutterValue=Number(shutterAngle.value)/100;
      shutterAngle.style.setProperty('--scan-value',shutterAngle.value+'%');
      if(!shutterLocked && touchStartValue===null) setShutter(true);
      else requestExhibit();
    });
  }
  function markReview(card) {
    const target=exhibits[card.dataset.artifact];
    if(!target) return;
    if(card.open) {
      for(const other of artifactCards)
        if(other!==card && exhibits[other.dataset.artifact]?.beat===target.beat) other.open=false;
      clickX=target.beat===1?(compact?.50:.73):(compact?.51:.33);
      clickY=compact?.29:.48;lastCut=performance.now();
    }
    requestExhibit();
  }
  for (const card of artifactCards) {
    const trigger=card.querySelector('summary');
    trigger?.addEventListener('pointerenter',e=>{
      if(e.pointerType==='touch') return;
      hoverCard=card;requestExhibit();
    },{passive:true});
    trigger?.addEventListener('pointerleave',()=>{
      if(hoverCard===card && !trigger.matches(':focus-visible')) hoverCard=null;
      requestExhibit();
    },{passive:true});
    trigger?.addEventListener('focus',()=>{
      if(trigger.matches(':focus-visible')) {hoverCard=card;requestExhibit();}
    });
    trigger?.addEventListener('blur',()=>{
      if(hoverCard===card) hoverCard=null;
      requestExhibit();
    });
    card.addEventListener('toggle',()=>markReview(card));
  }
  function openLinkedExhibit() {
    const id=location.hash.slice(1);
    const linked=artifactCards.find(card=>card.dataset.artifact===id || card.id===id);
    if(linked) linked.open=true;
    requestExhibit();
  }
  addEventListener('hashchange',openLinkedExhibit);
  function activeFor(index) {
    const open=artifactCards.find(card=>card.open && exhibits[card.dataset.artifact]?.beat===index);
    return open?.dataset.artifact||'';
  }
  // The selected exhibit holds the camera while its own heading and proof
  // are being read. This only changes projection; scroll/snap never changes.
  function exhibitionCamera(progress,y) {
    for(const i of [1,2]) {
      const box=readingBounds[i];
      if(!box || !activeFor(i) || y<box.top-46 || y>=box.bottom-10) continue;
      const inCut=smooth((y-box.top+46)/64);
      const outCut=smooth((box.bottom-y-10)/Math.max(66,innerHeight*.15));
      return mix(progress,i,inCut*outCut);
    }
    return progress;
  }
  function inspection(now,nearest) {
    for(const i of [1,2]) {
      const key=activeFor(i) || (hoverCard && exhibits[hoverCard.dataset.artifact]?.beat===i?hoverCard.dataset.artifact:'');
      const lens=lenses[i];
      if(key!==lens.name) { lens.from=lens.name;lens.name=key;lens.at=now; }
      lens.t=reduce.matches?1:smooth((now-lens.at)/210);
    }
    const locked=shutterLocked||sliderHeld;
    const aimed=!!cursorIn || !!hoverCard;
    const a=reduce.matches?1:.26;
    const strength=locked?1:(aimed?.73:0);
    const angle=locked?shutterValue:(hoverCard?.matches('[data-artifact="librenms"],[data-artifact="frostbite"]')?.72:restX);
    const targetY=locked?mix(compact?.14:.26,compact?.43:.70,shutterValue):(hoverCard?(compact?.26:.47):restY);
    fieldPower=mix(fieldPower,strength,a);fieldAngle=mix(fieldAngle,angle,a);fieldY=mix(fieldY,targetY,a);
    const tone=activeFor(nearest) || 'none';
    if(canvas.dataset.artifact!==tone) canvas.dataset.artifact=tone;
    const preview=hoverCard?.dataset.artifact||'none';
    if(canvas.dataset.previewArtifact!==preview) canvas.dataset.previewArtifact=preview;
    const scan=shutterLocked?'locked':(fieldPower>.10?'tracking':'rest');
    if(canvas.dataset.scan!==scan) canvas.dataset.scan=scan;
    const value=(shutterValue*100).toFixed(0);
    if(canvas.dataset.shutterAngle!==value) canvas.dataset.shutterAngle=value;
    const newCut=reduce.matches?2:(now-lastCut)/285;
    const settling=!reduce.matches && (Math.abs(fieldPower-strength)>.014 ||
      (strength>.01 && (Math.abs(fieldAngle-angle)>.014 || Math.abs(fieldY-targetY)>.014)));
    return {strength:fieldPower,angle:fieldAngle,y:fieldY,x:compact?.53:.69,
      tap:newCut<1?newCut:-1,tapX:clickX,tapY:clickY,settling};
  }
  function displayedFrame(index,previous) {
    const v=lenses[index];
    return exhibits[previous?v.from:v.name]?.points||frames[index];
  }
  function renderArtifact(index,alpha) {
    const v=lenses[index];
    const old=exhibits[v.from],into=exhibits[v.name], t=v.t??1;
    if(t<1 && alpha*(1-t)>.005) {
      if(old) drawExhibit(old,alpha*(1-t));
      else structures(index,alpha*(1-t));
    }
    if(into) drawExhibit(into,alpha*t);
    else structures(index,alpha*t);
  }

  function paint(now) {
    frame=0;
    if(!width||!height||!visible||document.hidden||reduce.matches) return;
    const elapsed=now-lastPaint;
    if(!dirty && elapsed<23) { request(); return; }
    const started=performance.now();
    lastPaint=now;dirty=false;
    const travel=sceneProgress(scrollY), framed=exhibitionCamera(travel,scrollY);
    const p=reduce.matches?Math.round(framed):framed;
    const scene=Math.min(3,Math.floor(p)), local=p-scene;
    const nearest=Math.min(4,Math.round(p));
    apertureType.update(travel,now,scrollY);
    const field=inspection(now,nearest);
    const t=reduce.matches?(nearest===scene?0:1):smooth((local-.17)/.67);
    const resting=reduce.matches || p>3.90;
    const live=!resting && now-lastScroll>138;
    const elapsedScroll=now-lastScroll;
    activeX=reduce.matches?0:mix(activeX,pointerX,.1);
    activeY=reduce.matches?0:mix(activeY,pointerY,.1);
    const wv=resting?0:Math.sin(now/832)*1.3;
    const left=opts[names[scene]],right=opts[names[scene+1]];
    // On portrait the first camera dip travels above the outgoing copy,
    // rather than horizontally across an already narrow text lane.
    const firstLift=compact&&scene===0?smooth((local-.08)/.31)*(1-smooth((local-.67)/.33)):0;
    const xf=compact?.51+firstLift*.027:mix(left.x,right.x,t);
    const yf=mix(left.y,right.y,t)-(.22*firstLift);
    const scale=placeScale()*mix(left.s,right.s,t)*(1-.11*firstLift);
    const ox=width*xf+activeX*9,oy=height*(compact?.60:1)*yf+wv+activeY*6;
    const vein=parallaxVein[scene].map(([x,y],i) =>
      [mix(x,parallaxVein[scene+1][i][0],t),mix(y,parallaxVein[scene+1][i][1],t)]);
    const lean=resting?0:activeX*.018+wv*.007, bend=vein[compact?6:3];
    const registerX=ox+scale*(bend[0]*Math.cos(lean)-bend[1]*Math.sin(lean));
    const registerY=oy+scale*(bend[0]*Math.sin(lean)+bend[1]*Math.cos(lean));
    ctx.setTransform(renderDpr,0,0,renderDpr,0,0);
    ctx.globalAlpha=1;ctx.clearRect(0,0,width,height);
    observatory(scene,t,p,ox,oy,registerX,registerY,field);
    ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);ctx.rotate(lean);
    for(let i=0;i<mottles.length;i++) {
      if(resting || (compact&&i%3)) continue;
      const m=mottles[i];
      const mx=m.x*357+(reduce.matches?0:Math.sin(now/1500+m.phase)*3.6),my=m.y*191;
      ctx.globalAlpha=.08+.21*m.r;ctx.fillStyle=m.r>.84?high:moss;
      ctx.fillRect(mx,my,1+m.r,1+m.r);
    }
    renderArtifact(scene,(1-t)**1.55);
    if(scene===3) structures(scene+1,t**1.55,smooth((t-.15)/.75));
    else renderArtifact(scene+1,t**1.55);
    if(scene===0 && !reduce.matches) {
      const cue=smooth((local-.24)/.22)*(1-smooth((local-.73)/.23));
      const align=smooth((local-.26)/.52), k=bend;
      const edge=compact
        ? [k,[mix(107,-45,align),mix(-34,-62,align)],[mix(23,49,align),mix(50,141,align)]]
        : [k,[mix(121,264,align),mix(-38,16,align)],[mix(57,49,align),mix(39,141,align)]];
      if(cue>.001) {
        ctx.globalAlpha=.32*cue;ctx.fillStyle='#6b7d69';
        ctx.beginPath();ctx.moveTo(k[0],k[1]);ctx.lineTo(edge[1][0],edge[1][1]);ctx.lineTo(edge[2][0],edge[2][1]);ctx.lineTo(k[0]+2,k[1]+18);ctx.closePath();ctx.fill();
        stroke(edge.map(([x,y])=>[x,y+3.3]),'#161e18',.74*cue,5.6);
        stroke(edge,'#c4d1b8',.92*cue,2.55);
        stroke(edge.slice(0,2).map(([x,y])=>[x,y-2]),'#d6dfc5',.36*cue,.55);
      }
    }
    if(imageReady && scene===0 && t<.94) {
      const print=smooth((local-.01)/.26) * (1-t)**2 * smooth((now-mothMixSince)/480);
      const a=reduce.matches?(nearest===0?.82:0):(.51+.34*print)*(1-t)**1.85;
      if(a>.01) {
        ctx.globalAlpha=a;
        ctx.drawImage(mothImage,-370,-171);
      }
    }
    const from=displayedFrame(scene),to=displayedFrame(scene+1);
    const fromBefore=displayedFrame(scene,true),toBefore=displayedFrame(scene+1,true);
    const ta=lenses[scene].t??1,tb=lenses[scene+1].t??1;
    const air= Math.sin(t*Math.PI), skip=thin?3:compact?2:1;
    const traceInk=scene===0?'#c1a681':scene===1?moss:scene===2?amber:'#b9b5ad';
    stroke(vein,traceInk,.31+.28*air,2.2);
    stroke(vein,traceInk,.62+.20*air,.8,[2,6]);

    const highlight = resting ? .29 : clamp(.145 + .72*t + Math.sin(now/1020)*.14);
    const [vx,vy]=segment(vein,highlight);
    if(!resting) {
      const glint = scene===2 ? amber : '#e5d4ae';
      stroke([[vx-2.5,vy+1.4],[vx+2.5,vy-1.4]],glint,.72,1.5);
    }
    for(let i=0;i<count;i+=skip) {
      const a=from[i],b=to[i],previousA=fromBefore[i],previousB=toBefore[i],r=seeds[i];
      const ax=mix(previousA.x,a.x,ta),ay=mix(previousA.y,a.y,ta),bx=mix(previousB.x,b.x,tb),by=mix(previousB.y,b.y,tb);
      const j=reduce.matches?t:smooth(t + air*(r.shift-.5)*.55);
      const wave=resting?0:(live?Math.sin((now*.0026)+r.u*8)*2.8:Math.min(1,elapsedScroll/145));
      const dx=bx-ax,dy=by-ay;
      const fan=air*r.flight;
      const x=mix(ax,bx,j)+fan*dy*.15+wave*r.flight;
      const y=mix(ay,by,j)-fan*dx*.18;
      const l=mix(a.l,b.l,j);
      const column=Math.min(glyphs.length-1,Math.floor(l*glyphs.length));
      const row=j<.5?a.c:b.c;
      const size=(compact?11.7:8.9)+l*5.3+air*r.shift*2;
      const asciiHold=(scene===0&&imageReady?(1-.50*smooth(local/.3)*(1-t)):1);
      ctx.globalAlpha=clamp((.31+l*.72)*asciiHold+(r.shift>.97?.14:0));
      ctx.drawImage(atlas,column*cell,row*cell,cell,cell,x-size/2,y-size/2,size,size);
    }
    ctx.restore();ctx.globalAlpha=1;

    cameraRaster.project(width,height,dpr,field);
    if(shutterControl && shutterControl.hidden) shutterControl.hidden=false;
    if (canvas.dataset.ready!=='true') {
      canvas.dataset.ready='true';
      sequence.dataset.filmReady='true';
    }
    if (canvas.dataset.stage!==names[nearest]) canvas.dataset.stage=names[nearest];
    const quant=(p/4).toFixed(3);
    if(canvas.dataset.progress!==quant) canvas.dataset.progress=quant;
    const localQuant=local.toFixed(3);
    if(canvas.dataset.localProgress!==localQuant) canvas.dataset.localProgress=localQuant;
    const cost=performance.now()-started;
    recentCost=recentCost*.93+cost*.07;
    if(recentCost>7.5) thin=true;
    if(!resting || field.settling || field.tap>=0) request();
  }
  function request() {
    if(!frame && visible && !document.hidden && !reduce.matches) frame=requestAnimationFrame(paint);
  }
  addEventListener('scroll',() => {lastScroll=performance.now();dirty=true;request();},{passive:true});
  addEventListener('resize',scheduleGeom,{passive:true});
  addEventListener('pageshow',scheduleGeom);
  addEventListener('pointermove',e => {
    if(!fine.matches || reduce.matches || !visible || !cachedView || e.pointerType==='touch') return;
    pointerX=clamp((e.clientX-cachedView.left)/cachedView.width*2-1,-1,1);
    pointerY=clamp((e.clientY-cachedView.top)/cachedView.height*2-1,-1,1);
    restX=clamp(e.clientX/width);restY=clamp(e.clientY/height);
    cursorIn=!e.target.closest?.('.beat-inner') && restY<.86;
    dirty=true;request();
  },{passive:true});
  document.addEventListener('pointerleave',() => {
    pointerX=pointerY=activeX=activeY=0;cursorIn=false;
    dirty=true;request();
  });
  document.addEventListener('visibilitychange',request);
  reduce.addEventListener('change',scheduleGeom);
  if('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(([entry]) => {
      visible=entry.isIntersecting;dirty=true;if(visible){cachedView=stage.getBoundingClientRect();request();}
    },{rootMargin:'60px'});
    observer.observe(stage);
  }
  if('ResizeObserver' in window) {
    const sizing=new ResizeObserver(scheduleGeom);
    beats.forEach(el=>sizing.observe(el));
    sizing.observe(stage);
  }
  if(document.fonts) document.fonts.ready.then(() => {
    paintAtlas();
    cameraRaster.makeType();
    scheduleGeom();
  });
  mothImage.addEventListener('load',() => {
    const surface=offscreen(740,396),g=surface.getContext('2d',{willReadFrequently:true});
    try {
      g.drawImage(mothImage,0,0);
      const ink=sample(surface,370,171,1);
      if(ink) frames[0]=ink;
    } catch (_) { /* file:// may disallow readback; the deterministic fallback still works. */ }
    imageReady=true;mothMixSince=performance.now();dirty=true;request();
  },{once:true});
  mothImage.src = new URL('./art/hawkmoth.svg',document.currentScript.src).href;
  scheduleGeom();
  openLinkedExhibit();
})();
