(() => {
  'use strict';
  const canvas = document.querySelector('#film-canvas');
  const stage = canvas && canvas.closest('.film-stage');
  const names = ['moth', 'boundary', 'checkpoint', 'arena', 'signature'];
  const beats = names.map(name => document.querySelector('.beat[data-beat="' + name + '"]'));
  if (!canvas || !stage || beats.some(beat => !beat)) return;
  const ctx = canvas.getContext('2d', {alpha:true});
  if (!ctx) return;

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine) and (hover: hover)');
  const compactQuery = matchMedia('(max-width: 780px)');
  const high = '#e4f4c0', moss = '#94aa79', amber = '#e5b684';
  const colors = [high, '#b8d19b', moss, '#647e5c', amber, '#e6e1d1', '#a3a29a'];
  const glyphs = ['·', ':', '+', '=', '×', '%', '#', 'M'];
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
  atlasCtx.font = '700 18px ui-monospace, Consolas, "Liberation Mono", monospace';
  atlasCtx.textAlign = 'center';
  atlasCtx.textBaseline = 'middle';
  colors.forEach((ink,i) => {
    atlasCtx.fillStyle = ink;
    glyphs.forEach((glyph,j) => atlasCtx.fillText(glyph,j*cell+cell/2,i*cell+cell/2+1));
  });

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
      return {x:pt[0],y:pt[1],l:pt[2],c:0};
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
    {x:-175,y:-20,w:78,h:151,n:'10'},
    {x:0,y:37,w:66,h:94,n:'22'},
    {x:175,y:73,w:58,h:58,n:'46'},
  ];
  const signature = [[-276,59],[-258,20],[-231,-31],[-242,39],[-200,-11],[-215,40],[-173,5],[-160,33],
    [-142,11],[-122,-2],[-130,29],[-110,40],[-80,10],[-61,18],[-34,-4],[-46,45],[-13,19],[9,36],
    [28,16],[40,-58],[67,-105],[79,-72],[61,-19],[32,41],[79,8],[96,39],[128,22],[149,40],
    [177,27],[193,14],[202,29],[223,16],[246,31],[267,11],[284,18]];
  const parallaxVein = [
    [[-301,13],[-220,-11],[-153,-19],[-73,-7],[0,25],[91,-1],[189,-33],[298,-88]],
    [[-295,42],[-219,32],[-134,-9],[-45,-62],[41,-39],[139,-13],[228,8],[290,-26]],
    [[-286,35],[-202,35],[-172,-53],[-61,73],[43,73],[87,8],[219,8],[275,-81]],
    [[-303,131],[-252,131],[-175,-20],[-80,131],[0,37],[92,131],[175,73],[290,131]],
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
    const xy=id%5===0?point([-274,131],[274,131],r.u,r.flight*3):
      id%6===1?oval(n.x,n.y,36+r.v*18,36+r.v*18,r.u):
        [n.x+(id%4===0?r.flight*n.w:s*(n.w/2+r.flight*3)), n.y+n.h*r.u];
    return {x:xy[0],y:xy[1],l:.49+r.shift*.45,c:id%3?1:0};
  }));
  const pointsSignature=mk(seeds.map((r,id) => {
    const xy=id%7===0?point([-283,-109],[280,-99],r.u,r.flight*4):id%5===0?segment(parallaxVein[4],r.u,r.flight*5):
      segment(signature,r.u,r.flight*6);
    return {x:xy[0],y:xy[1],l:.49+r.shift*.42,c:id%4?5:6};
  }));
  let pointsMoth=fallbackMoth();
  const frames = [pointsMoth,pointsBoundary,pointsCheckpoint,pointsArena,pointsSignature];
  if (!pointsMoth) return;

  let width=0,height=0,dpr=1, compact=false, anchors=[], visible=true, frame=0, dirty=true;
  let lastPaint=0, lastScroll=0, recentCost=0, thin=false, pointerX=0,pointerY=0, activeX=0,activeY=0;
  let cachedView=null;
  function geom() {
    const rect=canvas.getBoundingClientRect();
    if (rect.width<2 || rect.height<2) return;
    width=rect.width; height=rect.height; compact=compactQuery.matches;
    dpr=Math.min(window.devicePixelRatio||1,compact?1.45:1.65);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    const pageTop=scrollY;
    const maxScroll=Math.max(1,document.documentElement.scrollHeight-innerHeight);
    anchors=beats.map((el,i) => {
      const r=el.getBoundingClientRect();
      return clamp(pageTop+r.top+Math.min(r.height*.24,innerHeight*.24)-innerHeight*(compact?.39:.51),0,maxScroll);
    });
    for(let i=1;i<anchors.length;i++) anchors[i]=Math.max(anchors[i],anchors[i-1]+1);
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
    ctx.globalAlpha=a;ctx.fillStyle=c;ctx.font='500 '+size+'px ui-monospace, Consolas, monospace';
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
      label('PUBLIC VIEW',63,-102,high,.88*a);
      label('PRIVATE METADATA',115,113,high,.88*a);
    } else if(id===2) {
      stroke(handoff,amber,.83*a,1.8,[6,4]);
      const words=['BRIEF','EVIDENCE','CHECKPOINT','RESUME'];
      checkpointNodes.forEach(([x,y],i) => {
        ctx.globalAlpha=.53*a;ctx.fillStyle='#100f0e';ctx.beginPath();ctx.ellipse(x,y+4,36,24,-.10,0,Math.PI*2);ctx.fill();
        ellipse(x,y,34,20,amber,.79*a,1.25);
        ellipse(x,y,25,13,'#b18562',.43*a,1);
        label(words[i],x,y+(i%2?-57:54),amber,.96*a,12);
      });
    } else if(id===3) {
      ctx.globalAlpha=.58*a;ctx.fillStyle='#171611';ctx.beginPath();
      [[-297,131],[278,131],[302,139],[288,144],[-312,144]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
      stroke([[-287,131],[285,131]],'#9a9e83',.53*a,1.15);
      podiums.forEach(({x,y,w,n}) => {
        const L=x-w*.52,R=x+w*.52;
        ctx.globalAlpha=.67*a;ctx.fillStyle='#302f26';ctx.beginPath();
        [[L,131],[L,y],[R,y],[R,131]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        ctx.globalAlpha=.54*a;ctx.fillStyle='#424137';ctx.beginPath();
        [[L,y],[L+16,y-9],[R+16,y-9],[R,y]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        ctx.globalAlpha=.67*a;ctx.fillStyle='#24241e';ctx.beginPath();
        [[R,131],[R+16,122],[R+16,y-9],[R,y]].forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
        stroke([[L,131],[L,y],[R,y],[R,131]],moss,.65*a,1.2);
        stroke([[R,131],[R+16,122],[R+16,y-9],[R,y]],moss,.50*a,.9);
        label(n,x,y-1,high,.97*a,33);
      });
    } else {
      const exitFace=[[-307,-122],[295,-112],[313,-88],[306,107],[285,124],[-300,128],[-314,111],[-316,-109],[-307,-122]];
      ctx.globalAlpha=.87*a;ctx.fillStyle='#11110f';ctx.beginPath();
      exitFace.forEach(([X,Y],i)=>i?ctx.lineTo(X,Y):ctx.moveTo(X,Y));ctx.closePath();ctx.fill();
      stroke(exitFace.map(([x,y])=>[x,y+7]),'#10100e',.80*a,6.3);
      stroke(exitFace,'#a6a291',.61*a,1.2);
      stroke([[-299,-116],[295,-105],[304,-89]],'#dfdbca',.64*a,1.0);
      const end=Math.max(1,Math.floor((signature.length-1)*inkProgress));
      const trace=signature.slice(0,end);
      trace.push(segment(signature,inkProgress));
      stroke(trace.map(([x,y])=>[x,y+2.6]),'#0c0d0b',.75*a,3);
      stroke(trace,'#dedaca',.85*a,1.32);
      label('N I C E T R Y K I D D O',0,104,'#c6c5b7',.84*a,13);
    }
  }

  // THE SERVICE CUT. One continuous world in tunnel coordinates; only the
  // camera and the inspection light change between subjects.
  const cutSurface=offscreen(2,2);
  const cut=cutSurface.getContext('2d',{alpha:false});
  const cameraStops=[
    // world depth, lateral staging, eye height, falloff colour
    {z:.6,x:-.54,y:1.38,light:[174,177,148]},
    {z:7.8,x:-.34,y:1.49,light:[151,178,152]},
    {z:15.4,x:.49,y:1.41,light:[203,144,96]},
    {z:23.7,x:-.28,y:1.52,light:[176,178,143]},
    {z:31.4,x:-.12,y:1.62,light:[220,215,196]},
  ];
  const cutCross=[0,4.8,9.7,15.1,20.6,27,33.6,39.5,46.5,54,64,78,102,140];
  const cutPortal=[
    {z:6.1,l:3.25,r:3.7,h:3.96,d:.33,kind:0},
    {z:13.6,l:3.18,r:3.25,h:3.81,d:.38,kind:1},
    {z:21.7,l:3.70,r:3.45,h:4.39,d:.32,kind:2},
    {z:29.7,l:3.42,r:3.92,h:4.11,d:.35,kind:3},
    {z:38.2,l:3.23,r:3.45,h:4.08,d:.39,kind:4},
    {z:47.5,l:3.36,r:3.28,h:4.02,d:.28,kind:5},
    {z:60.5,l:3.73,r:3.70,h:4.18,d:.24,kind:6},
  ];
  let cutCache={k:'',w:0,h:0};
  const cutColor=(r,g,b)=>'rgb('+Math.round(r)+','+Math.round(g)+','+Math.round(b)+')';
  function serviceCut(scene, blend, p, targetX, targetY, registerX, registerY) {
    if(!cut) return;
    const c0=cameraStops[scene],c1=cameraStops[scene+1], physical=smooth(p-scene);
    const x=mix(c0.x,c1.x,physical)+activeX*.035;
    const y=mix(c0.y,c1.y,physical)+activeY*.022;
    const z=mix(c0.z,c1.z,physical);
    const lamp=c0.light.map((v,i)=>mix(v,c1.light[i],blend));
    const vw=compact?.52:mix(.53,targetX/width,.79), vh=compact?.515:.46;
    const vx=vw*width, vy=vh*height;
    const focal=Math.max(width*(compact?.93:.69),height*.85);
    const sampleScale=compact?.84:.73;
    const cw=Math.ceil(width*sampleScale),ch=Math.ceil(height*sampleScale);
    const key=[Math.round(z*21),Math.round(x*24),Math.round(y*24),Math.round(vx/2),Math.round(blend*22),Math.round(registerX/4),Math.round(registerY/4),cw,ch].join(':');
    if(cutCache.k!==key) {
      if(cutCache.w!==cw||cutCache.h!==ch){cutSurface.width=cw;cutSurface.height=ch;}
      cutCache={k:key,w:cw,h:ch};
      cut.setTransform(sampleScale,0,0,sampleScale,0,0);
      const horizon=cut.createLinearGradient(0,0,0,height);
      horizon.addColorStop(0,'#0d0d0b');
      horizon.addColorStop(.44,'#1b1c15');
      horizon.addColorStop(.67,'#100f0c');
      horizon.addColorStop(1,'#0a0908');
      cut.fillStyle=horizon;cut.fillRect(0,0,width,height);
      const P=([a,b,d])=>{
        const k=focal/Math.max(.76,d-z);
        return [vx+(a-x)*k,vy+(y-b)*k];
      };
      const poly=(coords,color) => {
        cut.fillStyle=color;cut.beginPath();
        coords.forEach((a,i)=>{const [X,Y]=P(a);i?cut.lineTo(X,Y):cut.moveTo(X,Y);});
        cut.closePath();cut.fill();
      };
      const line=(coords,color,breadth=1)=>{
        cut.strokeStyle=color;cut.lineWidth=breadth;cut.beginPath();
        coords.forEach((a,i)=>{const [X,Y]=P(a);i?cut.lineTo(X,Y):cut.moveTo(X,Y);});
        cut.stroke();
      };
      const tone=(v,tint=.073,zd=15)=>{
        const veil=Math.min(.6,Math.max(0,zd-z-14)*.016);
        return cutColor(v*(1-veil)+lamp[0]*tint+10*veil,
          (v-1)*(1-veil)+lamp[1]*tint+11*veil,
          (v-3)*(1-veil)+lamp[2]*tint+8*veil);
      };
      const slab=(n) => {
        const bay=n===5||n===6 ? .93 : n===4||n===7 ? .29 : 0;
        return [3.97+random(n+580)*.57+bay,4.6+random(n+642)*.73+bay,4.86+random(n+691)*.6+bay*.64];
      };
      for(let i=cutCross.length-2;i>=0;i--) {
        const start=cutCross[i], far=cutCross[i+1], near=Math.max(start,z+.78);
        if(far<near+.01) continue;
        const [L,R,H]=slab(i), [FL,FR,FH]=slab(i+1);
        const v=22+random(i+20)*3.4, q=far-z;
        const s=Math.max(0,1-Math.abs(near-z-9)/21);
        // Tight warm-black rock floor and broad broken strata. Y=0 and a
        // fixed central groove remain continuous even when side cuts widen.
        poly([[-L,0,near],[R,0,near],[FR,0,far],[-FL,0,far]],tone(v+3+s*3,.035,far));
        poly([[-L,0,near],[-1.47,0,near],[-1.42,0,far],[-FL,0,far]],tone(v+1+s*2,.031,far));
        poly([[1.12,0,near],[R,0,near],[FR,0,far],[1.25,0,far]],tone(v+1+s*2,.036,far));
        poly([[-L,H,near],[R,H,near],[FR,FH,far],[-FL,FH,far]],tone(v-9,.026,far));
        poly([[-L,0,near],[-FL,0,far],[-FL,FH,far],[-L,H,near]],tone(v-2+s*3,.041,far));
        poly([[R,0,near],[FR,0,far],[FR,FH,far],[R,H,near]],tone(v+6+s*7,.059,far));
        poly([[-L-.018,0,near],[-FL-.018,0,far],[-FL-.018,1.01,far],[-L-.018,.81,near]],tone(v-9,.04,far));
        poly([[R-.02,0,near],[FR-.02,0,far],[FR-.02,.87,far],[R-.02,1.19,near]],tone(v+1,.054,far));
        // Split cuts and contact shadow, not a perspective HUD mesh.
        poly([[R-.31,4.05,near],[FR-.31,3.9,far],[FR-.31,FH,far],[R-.31,H,near]],tone(v-8,.02,far));
        for(let j=0;j<4;j++) {
          const A=near+(far-near)*(.16+j*.185),B=near+(far-near)*(.32+j*.175);
          const yy=.33+j*.895+random(i*12+j+390)*.46;
          const rj=8+random(i*7+j+180)*11;
          poly([[R-.04,yy,near],[R-.04,yy+.23,near],[FR-.04,yy+.43,B],[FR-.04,yy+.12,far]],tone(v+rj*.27,.032,far));
          line([[-L+.015,yy+.16,near],[-(L+FL)/2+.015,yy-.12,A],[-FL+.015,yy+.04,far]],tone(v-4+rj*.23,.036,far),.8);
        }
        if(q<49) {
          line([[-L+.10,0,far],[FR-.12,0,far]],tone(v-8,.024,far),.86);
          line([[-L+.19,.002,far-.075],[FR-.22,.003,far-.075]],tone(v+9,.048,far),.69);
          line([[R-.12,.72,near],[FR-.10,.71,far]],tone(v+15,.064,far),.87);
          line([[R-.074,.66,near],[FR-.06,.67,far]],tone(v-7,.014,far),1.1);
        }
        poly([[-.26,.001,near],[.19,.001,near],[.19,.001,far],[-.26,.001,far]],tone(v-12,.015,far));
        line([[.16,.004,near],[.16,.004,far]],tone(v+16,.11,far),1.18);
        line([[-.26,.004,near],[-.26,.004,far]],tone(v+3,.028,far),1);
      }
      // Lit inspection surfaces are built from the same world projection as
      // the jambs. Their feet meet Y=0; the camera must actually pass them.
      const bench=(x0,x1,z0,z1,h,scheme)=>{
        if(z1<z+.94 || z0>z+24) return;
        const n=Math.max(z+.94,z0),d=z1, warm=scheme==='work', shade=warm?9:0;
        const walls=[tone(17+shade,.039,d),tone(29+shade,.077,d)];
        poly([[x0-.12,.006,n],[x1+.19,.006,n],[x1+.38,.006,d+.55],[x0-.29,.006,d+.64]],tone(10,.014,d));
        for(const A of [x0+.13,x1-.32]) {
          poly([[A,0,n+.38],[A+.23,0,n+.38],[A+.23,h-.14,n+.38],[A,h-.14,n+.38]],walls[0]);
          poly([[A,.002,n+.38],[A,.002,d-.31],[A,h-.14,d-.31],[A,h-.14,n+.38]],tone(18+shade,.053,d));
        }
        poly([[x1,h-.19,n],[x1,h,n],[x1,h,d],[x1,h-.19,d]],tone(33+shade,.09,d));
        poly([[x0,h-.19,n],[x1,h-.19,n],[x1,h,n],[x0,h,n]],walls[0]);
        poly([[x0,h,n],[x1,h,n],[x1,h,d],[x0,h,d]],walls[1]);
        const lip=.027;
        line([[x0+lip,h+.002,n+.022],[x1-lip,h+.002,n+.022],[x1-lip,h+.002,d-.055]],tone(53+shade,.15,d),1.2);
        poly([[x0+.22,h+.003,n+.23],[x1-.19,h+.003,n+.25],[x1-.30,h+.003,d-.24],[x0+.24,h+.003,d-.31]],tone(15+shade,.069,d));
        // The dark patch reads as a contact shadow, not a floating ring.
        poly([[x0+.29,h+.005,n+.32],[x1-.28,h+.005,n+.32],[x1-.55,h+.005,d-.34],[x0+.50,h+.005,d-.32]],tone(13+shade,.02,d));
        if(!warm) {
          // Practical light at the back right of the inspection table.
          const armX=x1-.36,armZ=d-.2,lampTop=h+.85;
          line([[armX,h+.01,armZ],[armX,lampTop,armZ],[armX-.54,lampTop+.08,armZ-.29]],tone(40,.10,d),2.4);
          line([[armX-.58,lampTop+.08,armZ-.32],[armX-.97,lampTop+.115,armZ-.52]],tone(96,.45,d),2.65);
          cut.save();
          cut.beginPath();[[x0,h,n],[x1,h,n],[x1,h,d],[x0,h,d]].map(P).forEach(([X,Y],i)=>i?cut.lineTo(X,Y):cut.moveTo(X,Y));cut.closePath();cut.clip();
          const [lx,ly]=P([armX-.85,h+.003,armZ-.54]), spread=Math.max(34,focal/(d-z)*.8);
          const lampTable=cut.createRadialGradient(lx,ly,1,lx,ly,spread);
          lampTable.addColorStop(0,'rgba('+lamp.map(Math.round).join(',')+',.22)');
          lampTable.addColorStop(1,'rgba('+lamp.map(Math.round).join(',')+',0)');
          cut.fillStyle=lampTable;cut.fillRect(lx-spread,ly-spread,spread*2,spread*2);cut.restore();
        }
        if(warm) {
          const cardX=mix(x0,x1,.28), cardZ=mix(n,d,.57);
          poly([[cardX,h+.006,cardZ],[cardX+.56,h+.006,cardZ-.07],[cardX+.69,h+.006,cardZ+.67],[cardX+.029,h+.006,cardZ+.72]],tone(55,.61,d));
          for(let row=0;row<4;row++) line([[cardX+.095,h+.007,cardZ+.18+row*.11],[cardX+.44,h+.007,cardZ+.14+row*.11]],tone(31,.22,d),1);
        }
      };
      bench(-1.67,1.77,3.55,6.23,.85,'moth');
      bench(-2.62,1.63,18.2,21.65,1.04,'work');
      // Chamfered thresholds occlude the room beyond. The one lamp currently
      // nearest the inspection is mounted to the lower face of the right jamb.
      const lampZ=mix(9.7,44,clamp(p/4));
      const exitDepth=43.2;
      const exitSeverity=smooth((p-3.12)/.66);
      if(exitSeverity>.01) {
        const [EL,ER,EH]=slab(7);
        const endwall=[[-EL,0,exitDepth],[ER,0,exitDepth],[ER,EH,exitDepth],[-EL,EH,exitDepth]];
        cut.globalAlpha=exitSeverity;
        poly(endwall,tone(25,.044,exitDepth));
        poly([[-EL,.19,exitDepth],[-EL+1.28,.19,exitDepth],[-EL+1.28,EH,exitDepth],[-EL,EH,exitDepth]],tone(19,.022,exitDepth));
        line([[ER-.32,.22,exitDepth],[ER-.32,EH-.35,exitDepth]],tone(55,.08,exitDepth),.85);
        cut.globalAlpha=1;
      }
      for(const gate of [...cutPortal].reverse()) {
        if(gate.z-z<1.22 || (exitSeverity>.92 && gate.z>exitDepth)) continue;
        const {z:g,l,r,h,d}=gate;
        const depth=g-z, active=Math.exp(-Math.abs(g-lampZ)*.12);
        const highInner=h-.47;
        const leftJamb=[[-l-.72,0,g],[-l+.36,0,g],[-l+.36,highInner-.62,g],[-l+1.02,highInner,g],[-l-.85,h+.18,g]];
        const rightJamb=[[r-.52,0,g],[r+1.26,0,g],[r+1.20,h+.22,g],[r-1.15,highInner,g],[r-.52,highInner-.62,g]];
        const lintel=[[-l-.85,h+.18,g],[-l+1.02,highInner,g],[r-1.15,highInner,g],[r+1.2,h+.22,g]];
        poly([[-l-.9,0,g+.04],[-l+.62,0,g+.04],[-l+.62,highInner-.75,g+.04],[-l+1.18,highInner-.14,g+.04],[-l-1,h+.26,g+.04]],tone(9,.024,g));
        poly(leftJamb,tone(15+3*active,.04,g));
        poly(rightJamb,tone(12+12*active,.054,g));
        poly(lintel,tone(14+4*active,.023,g));
        poly([[-l+.36,0,g],[-l+.36,highInner-.62,g],[-l+1.02,highInner,g],[-l+1.02,highInner,g+d],[-l+.36,highInner-.62,g+d],[-l+.36,0,g+d]],tone(28+9*active,.064,g));
        poly([[r-.52,0,g],[r-.52,highInner-.62,g],[r-1.15,highInner,g],[r-1.15,highInner,g+d],[r-.52,highInner-.62,g+d],[r-.52,0,g+d]],tone(24+18*active,.075,g));
        poly([[-l+1.02,highInner,g],[r-1.15,highInner,g],[r-1.15,highInner,g+d],[-l+1.02,highInner,g+d]],tone(24+7*active,.052,g));
        if(depth>9.6) {
          poly([[-l+.36,0,g],[r-.52,0,g],[r-.49,0,g+.15],[-l+.33,0,g+.15]],tone(20,.014,g));
          line([[-l+.35,.007,g],[r-.51,.007,g]],tone(40,.054,g),.8);
        }
        line([[-l+.35,0,g],[-l+.35,highInner-.61,g],[-l+1.02,highInner,g],[r-1.15,highInner,g]],tone(36+20*active,.086,g),.9);
        if(depth<28 && active>.47) {
          const ly=highInner-.51, from=[r-.66,ly,g+d*.31], to=[r-.94,ly+.33,g+d*.33];
          const [lx,sy]=P(to), rad=Math.max(16,Math.min(width*.18,focal/depth*.85));
          cut.save();
          // The lamp's wedge ends at the stone face and can't brighten the
          // other side of the portal.
          const shell=[[r-.48,1.04,g+d],[r-.47,ly+.38,g+d],[r-1.08,ly+.49,g+d],[r-2.12,highInner-.51,g+d],[r-1.88,.37,g+d]];
          cut.beginPath();shell.map(P).forEach(([X,Y],i)=>i?cut.lineTo(X,Y):cut.moveTo(X,Y));cut.closePath();cut.clip();
          const haze=cut.createRadialGradient(lx,sy,1,lx,sy,rad);
          haze.addColorStop(0,'rgba('+lamp.map(Math.round).join(',')+',.34)');
          haze.addColorStop(.32,'rgba('+lamp.map(Math.round).join(',')+',.13)');
          haze.addColorStop(1,'rgba('+lamp.map(Math.round).join(',')+',0)');
          cut.fillStyle=haze;cut.fillRect(lx-rad,sy-rad,rad*2,rad*2);cut.restore();
          line([from,to],tone(88+51*active,.32,g),Math.max(1,2.7-depth*.09));
          line([[r-.646,ly-.058,g+d*.33],[r-.96,ly+.305,g+d*.31]],tone(44,.21,g),.82);
        }
      }
      // The pulse rides the groove already cut into the basalt; only the
      // camera-side tip branches into the inspected surface.
      const railStart=z+Math.max(2.3,y*focal/(height-vy+10));
      const [aX,aY]=P([.16,.006,railStart]),[bX,bY]=P([.16,.006,z+27]);
      const conduit=cut.createLinearGradient(aX,aY,bX,bY);
      conduit.addColorStop(0,'rgba('+lamp.map(Math.round).join(',')+',0)');
      conduit.addColorStop(.50,'rgba('+lamp.map(Math.round).join(',')+',.35)');
      conduit.addColorStop(1,'rgba('+lamp.map(Math.round).join(',')+',.48)');
      cut.strokeStyle=conduit;cut.lineWidth=1.55;cut.beginPath();cut.moveTo(aX,aY);cut.lineTo(bX,bY);cut.stroke();
      const engage=scene===0 ? smooth((p-.15)/.32) : 1;
      const branchX=mix(mix(vx,targetX,compact?.46:.61),registerX,engage);
      const branchY=mix(Math.min(height*.87,targetY+height*(compact?.15:.19)),registerY,engage);
      cut.strokeStyle='rgba('+lamp.map(Math.round).join(',')+','+(.35+.20*engage)*(1-exitSeverity*.78)+')';
      cut.lineWidth=1.24;cut.beginPath();cut.moveTo(bX,bY);
      cut.bezierCurveTo(bX,branchY+height*.06,branchX-22,branchY+height*.023,branchX,branchY);cut.stroke();
      const edgeFade=cut.createRadialGradient(vx,vy,Math.min(width,height)*.31,vx,vy,Math.max(width,height)*.83);
      edgeFade.addColorStop(0,'rgba(6,5,4,0)');
      edgeFade.addColorStop(.60,'rgba(6,5,4,.24)');
      edgeFade.addColorStop(1,'rgba(5,5,4,.76)');
      cut.fillStyle=edgeFade;cut.fillRect(0,0,width,height);
    }
    ctx.globalAlpha=1;ctx.drawImage(cutSurface,0,0,width,height);
  }

  function paint(now) {
    frame=0;
    if(!width||!height||!visible||document.hidden) return;
    const elapsed=now-lastPaint;
    if(!dirty && elapsed<23) { request(); return; }
    const started=performance.now();
    lastPaint=now;dirty=false;
    const p=sceneProgress(scrollY), scene=Math.min(3,Math.floor(p)), local=p-scene;
    const nearest=Math.min(4,Math.round(p));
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
    const ox=width*xf+activeX*9,oy=height*yf+wv+activeY*6;
    const vein=parallaxVein[scene].map(([x,y],i) =>
      [mix(x,parallaxVein[scene+1][i][0],t),mix(y,parallaxVein[scene+1][i][1],t)]);
    const lean=resting?0:activeX*.018+wv*.007, bend=vein[compact?6:3];
    const registerX=ox+scale*(bend[0]*Math.cos(lean)-bend[1]*Math.sin(lean));
    const registerY=oy+scale*(bend[0]*Math.sin(lean)+bend[1]*Math.cos(lean));
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.globalAlpha=1;ctx.clearRect(0,0,width,height);
    serviceCut(scene,t,p,ox,oy,registerX,registerY);
    ctx.save();ctx.translate(ox,oy);ctx.scale(scale,scale);ctx.rotate(lean);
    for(let i=0;i<mottles.length;i++) {
      if(resting || (compact&&i%3)) continue;
      const m=mottles[i];
      const mx=m.x*357+(reduce.matches?0:Math.sin(now/1500+m.phase)*3.6),my=m.y*191;
      ctx.globalAlpha=.08+.21*m.r;ctx.fillStyle=m.r>.84?high:moss;
      ctx.fillRect(mx,my,1+m.r,1+m.r);
    }
    structures(scene,(1-t)**1.55);
    structures(scene+1,t**1.55,scene===3?smooth((t-.15)/.75):1);
    if(scene===0 && !reduce.matches) {
      const cue=smooth((local-.24)/.22)*(1-smooth((local-.73)/.23));
      const align=smooth((local-.26)/.52), k=bend;
      const edge=compact
        ? [k,[mix(107,-45,align),mix(-34,-62,align)],[mix(23,49,align),mix(50,141,align)]]
        : [k,[mix(121,264,align),mix(-38,16,align)],[mix(57,49,align),mix(39,141,align)]];
      if(cue>.001) {
        ctx.globalAlpha=.22*cue;ctx.fillStyle='#6b7d69';
        ctx.beginPath();ctx.moveTo(k[0],k[1]);ctx.lineTo(edge[1][0],edge[1][1]);ctx.lineTo(edge[2][0],edge[2][1]);ctx.lineTo(k[0]+2,k[1]+18);ctx.closePath();ctx.fill();
        stroke(edge.map(([x,y])=>[x,y+3.3]),'#161e18',.74*cue,5.6);
        stroke(edge,'#b5c5a9',.85*cue,2.35);
        stroke(edge.slice(0,2).map(([x,y])=>[x,y-2]),'#d6dfc5',.36*cue,.55);
      }
    }
    if(imageReady && scene===0 && t<.94) {
      const print=smooth((local-.01)/.26) * (1-t)**2 * smooth((now-mothMixSince)/480);
      const a=reduce.matches?(nearest===0?.9:0):(.12+.74*print)*(1-t)**1.85;
      if(a>.01) {
        ctx.globalAlpha=a;
        ctx.drawImage(mothImage,-370,-171);
      }
    }
    const from=frames[scene],to=frames[scene+1];
    const air= Math.sin(t*Math.PI), skip=thin?3:compact?2:1;
    stroke(vein, scene===2 ? amber : moss,.31+.28*air,2.2);
    stroke(vein, scene===2 ? amber : high,.62+.20*air,.8,[2,6]);

    const highlight = resting ? .29 : clamp(.145 + .72*t + Math.sin(now/1020)*.14);
    const [vx,vy]=segment(vein,highlight);
    if(!resting) ellipse(vx,vy,3,3,high,.68,1.1);
    for(let i=0;i<count;i+=skip) {
      const a=from[i],b=to[i],r=seeds[i];
      const j=reduce.matches?t:smooth(t + air*(r.shift-.5)*.55);
      const wave=resting?0:(live?Math.sin((now*.0026)+r.u*8)*2.8:Math.min(1,elapsedScroll/145));
      const dx=(b.x-a.x),dy=(b.y-a.y);
      const fan=air*r.flight;
      const x=mix(a.x,b.x,j)+fan*dy*.15+wave*r.flight;
      const y=mix(a.y,b.y,j)-fan*dx*.18;
      const l=mix(a.l,b.l,j);
      const column=Math.min(glyphs.length-1,Math.floor(l*glyphs.length));
      const row=j<.5?a.c:b.c;
      const size=(compact?9.2:7.5)+l*4.2+air*r.shift*2;
      const asciiHold=(scene===0&&imageReady?(1-.50*smooth(local/.3)*(1-t)):1);
      ctx.globalAlpha=clamp((.31+l*.72)*asciiHold+(r.shift>.97?.14:0));
      ctx.drawImage(atlas,column*cell,row*cell,cell,cell,x-size/2,y-size/2,size,size);
    }
    ctx.restore();ctx.globalAlpha=1;

    if (canvas.dataset.ready!=='true') canvas.dataset.ready='true';
    if (canvas.dataset.stage!==names[nearest]) canvas.dataset.stage=names[nearest];
    const quant=(p/4).toFixed(3);
    if(canvas.dataset.progress!==quant) canvas.dataset.progress=quant;
    const localQuant=local.toFixed(3);
    if(canvas.dataset.localProgress!==localQuant) canvas.dataset.localProgress=localQuant;
    const cost=performance.now()-started;
    recentCost=recentCost*.93+cost*.07;
    if(recentCost>7.5) thin=true;
    if(!resting) request();
  }
  function request() {
    if(!frame && visible && !document.hidden) frame=requestAnimationFrame(paint);
  }
  addEventListener('scroll',() => {lastScroll=performance.now();dirty=true;request();},{passive:true});
  addEventListener('resize',scheduleGeom,{passive:true});
  addEventListener('pageshow',scheduleGeom);
  addEventListener('pointermove',e => {
    if(!fine.matches || reduce.matches || !visible || !cachedView || e.pointerType==='touch') return;
    pointerX=clamp((e.clientX-cachedView.left)/cachedView.width*2-1,-1,1);
    pointerY=clamp((e.clientY-cachedView.top)/cachedView.height*2-1,-1,1);
    dirty=true;request();
  },{passive:true});
  document.addEventListener('pointerleave',() => {
    pointerX=pointerY=activeX=activeY=0;
    dirty=true;request();
  });
  document.addEventListener('visibilitychange',request);
  reduce.addEventListener('change',() => {dirty=true;request();});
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
  if(document.fonts) document.fonts.ready.then(scheduleGeom);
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
})();
