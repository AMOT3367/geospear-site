/* GEOSPEAR mission simulation (draft). All flight values are simulated. */
(function(){
'use strict';
var $=function(s){return document.querySelector(s)};
var stage=$('#msStage'),base=$('#msBase'),ov=$('#msOver'),strip=$('#msStrip'),wrap=$('#msWrap');
var bctx=base.getContext('2d'),octx=ov.getContext('2d'),sctx=strip.getContext('2d');
var M,CT,N,DUR,PH;
var T=0,playing=false,speed=1,RATE=20,mode='follow',visible=true,dirty=true,started=false;
var cam={x:0,y:0,z:12},tgt={x:0,y:0,z:12};
var W=0,H=0,dpr=1,hd=-Math.PI/2,lastNow=0;
var pinned=null,cardKey='';
var contourPaths=[],planPath=null,tiles=new Map(),tileOrder=[];
var stripCache=null,stripAlt=null;
var PHZ=[16.4,15.3,13.2,14.7,16.3,13.2,15.3,16.4];
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
var stats={frames:0,ms:0,fps:0,t0:performance.now()};
window.__ms=stats;

function pad2(n){return (n<10?'0':'')+n}
function hms(s){s=Math.max(0,Math.round(s));return pad2(Math.floor(s/3600))+':'+pad2(Math.floor(s/60)%60)+':'+pad2(s%60)}
function clamp(v,a,b){return v<a?a:v>b?b:v}
function sc(){return Math.pow(2,cam.z-12)}

Promise.all([fetch('mission/mission.json').then(function(r){return r.json()}),fetch('mission/contours.json').then(function(r){return r.json()})]).then(init).catch(function(e){console.error('mission data',e)});

function init(res){
  M=res[0];CT=res[1];N=M.t.length;DUR=M.meta.duration_s;PH=M.phases;
  // contours as Path2D in z12 world px
  CT.levels.forEach(function(l){var p=new Path2D();l.rings.forEach(function(r){p.moveTo(CT.ox+r[0],CT.oy+r[1]);for(var i=2;i<r.length;i+=2)p.lineTo(CT.ox+r[i],CT.oy+r[i+1]);});contourPaths.push({p:p,major:l.major,v:l.v});});
  planPath=new Path2D();planPath.moveTo(M.x[0],M.y[0]);for(var i=1;i<N;i++)planPath.lineTo(M.x[i],M.y[i]);
  M.waypoints.forEach(function(w){if(w.poly){var p=new Path2D();p.moveTo(w.poly[0],w.poly[1]);for(var i=2;i<w.poly.length;i+=2)p.lineTo(w.poly[i],w.poly[i+1]);p.closePath();w.path=p;}});
  M.cattle.forEach(function(c,i){c.ph=i*2.399;});
  M.cattle.sort(function(a,b){return (a[2]<0?1e9:a[2])-(b[2]<0?1e9:b[2])});
  M.herd=M.cattle.length;
  $('#msRange').max=Math.round(DUR);$('#msTEnd').textContent=hms(DUR);
  buildList();resize();
  var s=state(0);cam.x=tgt.x=s.x;cam.y=tgt.y=s.y;cam.z=tgt.z=12.4;
  if('IntersectionObserver' in window){new IntersectionObserver(function(e){visible=e[0].isIntersecting;if(visible&&!started&&!reduce){started=true;setPlay(true);}},{threshold:.25}).observe(stage);}
  else{visible=true;}
  requestAnimationFrame(frame);
}

/* ---------- state interpolation ---------- */
function idx(t){var lo=0,hi=N-1;if(t<=M.t[0])return 0;if(t>=M.t[hi])return hi-1;while(hi-lo>1){var m=(lo+hi)>>1;if(M.t[m]<=t)lo=m;else hi=m;}return lo;}
function lerp(a,b,f){return a+(b-a)*f}
function state(t){var i=idx(t),j=Math.min(N-1,i+1),f=M.t[j]>M.t[i]?clamp((t-M.t[i])/(M.t[j]-M.t[i]),0,1):0,k=f<.5?i:j;
  return {i:i,f:f,x:lerp(M.x[i],M.x[j],f),y:lerp(M.y[i],M.y[j],f),agl:lerp(M.agl[i],M.agl[j],f),gnd:lerp(M.gnd[i],M.gnd[j],f),spd:lerp(M.spd[i],M.spd[j],f),bat:lerp(M.bat[i],M.bat[j],f),dist:lerp(M.dist[i],M.dist[j],f),ph:M.ph[k],task:M.tasks[M.task[k]]};}
function pos(t){var i=idx(t),j=Math.min(N-1,i+1),f=M.t[j]>M.t[i]?clamp((t-M.t[i])/(M.t[j]-M.t[i]),0,1):0;return [lerp(M.x[i],M.x[j],f),lerp(M.y[i],M.y[j],f)];}

/* ---------- waypoint list & cards ---------- */
var items=[];
function buildList(){
  var box=$('#msWps');
  var wps=M.waypoints,home=wps[0];
  var list=[{w:home,key:'H0',name:'Take-off',sub:'Home pad',t0:0,t1:60}];
  var pk=wps[1];list.push({w:pk,key:'P',name:'Paddock A',sub:'Cattle headcount',t0:pk.t0,t1:pk.t1});
  wps.slice(2).forEach(function(w){list.push({w:w,key:w.id,name:w.name,sub:'Water level check',t0:w.t0,t1:w.t1});});
  list.push({w:home,key:'H1',name:'Landing',sub:'Home pad',t0:DUR-150,t1:DUR});
  list.forEach(function(it){var b=document.createElement('button');b.className='ms-wp';b.type='button';
    b.innerHTML='<span class="d"></span><span class="n">'+it.name+'<span class="s">'+it.sub+'</span></span><span class="t">'+hms(it.t0).slice(0,5)+'</span>';
    b.addEventListener('click',function(){jumpTo(it)});box.appendChild(b);it.el=b;items.push(it);});
}
function jumpTo(it){T=clamp(it.key==='H1'?DUR-150:it.key==='H0'?0:it.t0-8,0,DUR);pinned=it;setMode('follow');dirty=true;updateUI(true);}
function counted(t){var n=0;for(var i=0;i<M.cattle.length;i++){var d=M.cattle[i][2];if(d>=0&&d<=t)n++;else if(d>t)break;}return n;}
function cardHTML(it,t){
  var w=it.w,h='';
  if(w.kind==='dam'){
    var s=w.sim,prog=clamp((t-w.t0)/(w.t1-w.t0),0,1),done=t>=w.t1,st;
    if(t<w.t0)st='Scheduled · ETA T+'+hms(w.t0);else if(!done)st='Loitering · scanning '+Math.round(prog*100)+'%';else st='Checked at T+'+hms(w.t1);
    var show=done||prog>.55;
    h+='<h5>'+w.name+' · Water level check <span class="ms-sim" style="margin-left:6px">Sim</span></h5><h3>'+(show?s.level_pct+'% full':'Level —')+'</h3><div class="st">'+st+'</div>';
    h+='<div class="lvl"><i style="width:'+(show?s.level_pct:0)+'%"></i></div>';
    h+='<dl><dt>Depth at gauge</dt><dd>'+(show?s.depth_m.toFixed(2)+' m':'—')+'</dd><dt>Est. volume</dt><dd>'+(show?s.vol_ml+' ML':'—')+'</dd><dt>Trend</dt><dd>'+(show?s.trend:'—')+'</dd><dt>Turbidity</dt><dd>'+(show?s.turbidity:'—')+'</dd><dt>Trough</dt><dd>'+(show?s.trough:'—')+'</dd></dl>';
    h+='<p class="src">Readings are simulated. Real reference: mapped extent '+(w.area_m2/10000).toFixed(2)+' ha, last wet observation '+w.dt_wetobs+' (DEA Waterbodies, Landsat). '+Math.abs(w.ll[1]).toFixed(4)+'°S '+w.ll[0].toFixed(4)+'°E</p>';
  }else if(w.kind==='paddock'){
    var n=counted(t),st2=t<w.t0?'Scheduled · ETA T+'+hms(w.t0):t<=w.t1?'Lawnmower survey in progress':'Survey complete';
    h+='<h5>Paddock A · Cattle headcount <span class="ms-sim" style="margin-left:6px">Sim</span></h5><h3>'+n+' head</h3><div class="st">'+st2+'</div>';
    h+='<dl><dt>Pattern</dt><dd>6 passes · 180 m</dd><dt>Survey alt</dt><dd>80 m AGL</dd><dt>Area</dt><dd>~1.7 km²</dd><dt>Counted</dt><dd>'+n+' / '+M.herd+'</dd></dl>';
    h+='<p class="src">Cattle positions and count are simulated for illustration.</p>';
  }else{
    var ll=M.meta.home_ll;
    h+='<h5>Home pad</h5><h3>'+(it.key==='H0'?'Vertical take-off':'Vertical landing')+'</h3><div class="st">'+(it.key==='H0'?'Climb to 40 m, then transition':'Back-transition, hover, settle on tail')+'</div>';
    h+='<dl><dt>Hover climb</dt><dd>3 m/s</dd><dt>Hover descent</dt><dd>1.5 m/s</dd><dt>Battery at landing</dt><dd>~'+Math.round(M.bat[N-1])+'%</dd><dt>Route</dt><dd>'+(M.meta.total_m/1000).toFixed(1)+' km</dd></dl>';
    h+='<p class="src">Values Est. · '+Math.abs(ll[1]).toFixed(4)+'°S '+ll[0].toFixed(4)+'°E</p>';
  }
  return h;
}
$('#msCardX').addEventListener('click',function(){pinned=null;closedKey=autoKey;$('#msCard').classList.remove('on');});
var autoKey='',closedKey='';

/* ---------- UI ---------- */
var lastUI=0,lastSel='';
function updateUI(force){
  var s=state(T);
  $('#msPh').textContent=PH[s.ph];$('#msPhn').textContent='Phase '+(s.ph+1)+' / '+PH.length;$('#msTask').textContent=s.task;
  $('#msAlt').innerHTML=Math.round(s.agl)+'<small>m</small>';
  $('#msSpd').innerHTML=Math.round(s.spd)+'<small>m/s</small>';
  $('#msDist').innerHTML=s.dist.toFixed(1)+'<small>/ 150 km</small>';
  $('#msEl').textContent=hms(T);
  $('#msBat').innerHTML=Math.round(s.bat)+'<small>%</small>';
  var bb=$('#msBatBar');bb.firstChild.style.width=s.bat+'%';bb.classList.toggle('low',s.bat<30);
  $('#msGnd').innerHTML=Math.round(s.gnd)+'<small>m AMSL</small>';
  $('#msTNow').textContent='T+'+hms(T);
  if(!scrubbing)$('#msRange').value=Math.round(T);
  // extra row
  var ex=$('#msExtra'),act=null;
  items.forEach(function(it){var a=T>=it.t0&&T<=it.t1,d=T>it.t1;it.el.classList.toggle('active',a);it.el.classList.toggle('done',d&&!a);if(a&&it.w.kind!=='home')act=it;});
  if(act&&act.w.kind==='paddock'){ex.classList.add('on');$('#msExL').textContent='Head counted';$('#msExV').textContent=counted(T);$('#msExP').style.width=clamp((T-act.t0)/(act.t1-act.t0),0,1)*100+'%';}
  else if(act){ex.classList.add('on');$('#msExL').textContent='Level check · '+act.name;var p=clamp((T-act.t0)/(act.t1-act.t0),0,1);$('#msExV').textContent=Math.round(p*100)+'%';$('#msExP').style.width=p*100+'%';}
  else ex.classList.remove('on');
  // card
  autoKey=act?act.key:'';
  if(!act)closedKey='';
  var it=pinned||(act&&closedKey!==act.key?act:null),card=$('#msCard');
  if(it){var h=cardHTML(it,T);if(h!==cardKey){$('#msCardB').innerHTML=h;cardKey=h;}card.classList.add('on');}
  else{card.classList.remove('on');}
  var sel=it?it.key:'';if(sel!==lastSel){items.forEach(function(x){x.el.classList.toggle('sel',x.key===sel)});lastSel=sel;}
}

/* ---------- controls ---------- */
var playBtn=$('#msPlay');
function setPlay(p){playing=p;if(p&&T>=DUR-0.5){T=0;pinned=null;}playBtn.setAttribute('aria-label',p?'Pause':'Play');
  $('#msPlayI').innerHTML=p?'<path d="M4 2.5h3v11H4zM9 2.5h3v11H9z" fill="currentColor"/>':'<path d="M4 2.5v11l9-5.5z" fill="currentColor"/>';}
playBtn.addEventListener('click',function(){started=true;setPlay(!playing)});
document.querySelectorAll('[data-spd]').forEach(function(b){b.addEventListener('click',function(){speed=+b.dataset.spd;document.querySelectorAll('[data-spd]').forEach(function(x){x.classList.toggle('on',x===b)});});});
document.querySelectorAll('[data-cam]').forEach(function(b){b.addEventListener('click',function(){setMode(b.dataset.cam)});});
function setMode(m){mode=m;document.querySelectorAll('[data-cam]').forEach(function(x){x.classList.toggle('on',x.dataset.cam===m)});dirty=true;}
var scrubbing=false,rng=$('#msRange');
rng.addEventListener('input',function(){scrubbing=true;T=+rng.value;dirty=true;updateUI(true);});
rng.addEventListener('change',function(){scrubbing=false});
function stripSeek(e){var r=strip.getBoundingClientRect();T=clamp((e.clientX-r.left)/r.width,0,1)*DUR;dirty=true;updateUI(true);}
strip.addEventListener('pointerdown',function(e){strip.setPointerCapture(e.pointerId);stripSeek(e);strip.onpointermove=stripSeek;});
strip.addEventListener('pointerup',function(){strip.onpointermove=null;});
stage.addEventListener('keydown',function(e){if(e.code==='Space'){e.preventDefault();setPlay(!playing);}});

/* ---------- map interaction ---------- */
var ptrs=new Map(),pinch=0,moved=0;
stage.addEventListener('pointerdown',function(e){stage.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);moved=0;stage.classList.add('drag');if(ptrs.size===2)pinch=pdist();});
stage.addEventListener('pointermove',function(e){if(!ptrs.has(e.pointerId))return;var p=ptrs.get(e.pointerId),dx=e.clientX-p[0],dy=e.clientY-p[1];ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size===1){moved+=Math.abs(dx)+Math.abs(dy);if(moved>4){if(mode!=='free')freeMode();var s=sc();cam.x-=dx/s;cam.y-=dy/s;tgt.x=cam.x;tgt.y=cam.y;dirty=true;}}
  else if(ptrs.size===2){var d=pdist();if(pinch>0){freeMode();cam.z=tgt.z=clamp(cam.z+Math.log2(d/pinch),10,17.5);dirty=true;}pinch=d;moved=99;}});
function endPtr(e){if(ptrs.size===1&&moved<5)clickMap(e);ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=0;if(!ptrs.size)stage.classList.remove('drag');}
stage.addEventListener('pointerup',endPtr);stage.addEventListener('pointercancel',function(e){ptrs.delete(e.pointerId);stage.classList.remove('drag');});
function pdist(){var a=Array.from(ptrs.values());return Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);}
stage.addEventListener('wheel',function(e){e.preventDefault();freeMode();var r=stage.getBoundingClientRect(),mx=e.clientX-r.left-W/2,my=e.clientY-r.top-H/2,s0=sc();
  var wx=cam.x+mx/s0,wy=cam.y+my/s0;cam.z=clamp(cam.z-e.deltaY*0.0022,10,17.5);var s1=sc();cam.x=wx-mx/s1;cam.y=wy-my/s1;tgt.x=cam.x;tgt.y=cam.y;tgt.z=cam.z;dirty=true;},{passive:false});
function freeMode(){if(mode!=='free'){mode='free';document.querySelectorAll('[data-cam]').forEach(function(x){x.classList.remove('on')});}tgt.x=cam.x;tgt.y=cam.y;tgt.z=cam.z;}
function clickMap(e){var r=stage.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,best=null,bd=22;
  items.forEach(function(it){if(it.key==='H1')return;var p=w2s(it.w.x,it.w.y),d=Math.hypot(p[0]-mx,p[1]-my);if(d<bd){bd=d;best=it;}});
  if(best)jumpTo(best);}

/* ---------- layout ---------- */
function insets(){var mob=innerWidth<=760;return mob?{l:0,r:0,t:170,b:150}:{l:320,r:innerWidth<=1100?230:270,t:20,b:130};}
function resize(){var r=stage.getBoundingClientRect();dpr=Math.min(window.devicePixelRatio||1,2);W=r.width;H=r.height;
  [base,ov].forEach(function(c){c.width=Math.round(W*dpr);c.height=Math.round(H*dpr);});
  var sr=strip.getBoundingClientRect();strip.width=Math.max(1,Math.round(sr.width*dpr));strip.height=Math.max(1,Math.round(sr.height*dpr));stripCache=null;dirty=true;}
if('ResizeObserver' in window)new ResizeObserver(function(){resize()}).observe(wrap);else addEventListener('resize',resize);
function w2s(x,y){var s=sc();return [(x-cam.x)*s+W/2,(y-cam.y)*s+H/2];}

/* ---------- camera ---------- */
var bounds=null;
function overview(){if(!bounds){var a=1e18,b=1e18,c=-1e18,d=-1e18;for(var i=0;i<N;i++){a=Math.min(a,M.x[i]);b=Math.min(b,M.y[i]);c=Math.max(c,M.x[i]);d=Math.max(d,M.y[i]);}bounds=[a,b,c,d];}
  var I=insets(),aw=Math.max(200,W-I.l-I.r-40),ah=Math.max(200,H-I.t-I.b-40),bw=bounds[2]-bounds[0],bh=bounds[3]-bounds[1];
  var z=12+Math.log2(Math.min(aw/bw,ah/bh)),s=Math.pow(2,z-12);
  return {x:(bounds[0]+bounds[2])/2-((I.l-I.r)/2)/s,y:(bounds[1]+bounds[3])/2-((I.t-I.b)/2)/s,z:z};}
function camStep(dt,s){
  if(mode==='follow'){var I=insets(),z=PHZ[s.ph];if(innerWidth<=760)z-=0.6;var k=Math.pow(2,z-12);tgt.z=z;tgt.x=s.x-((I.l-I.r)/2)/k;tgt.y=s.y-((I.t-I.b)/2)/k;}
  else if(mode==='overview'){var o=overview();tgt.x=o.x;tgt.y=o.y;tgt.z=o.z;}
  else return false;
  var kz=1-Math.exp(-dt*1.6),kp=1-Math.exp(-dt*(mode==='follow'?4.5:2.5));
  var dz=tgt.z-cam.z;cam.z+=dz*kz;
  var s1=sc(),dx=(tgt.x-cam.x)*s1,dy=(tgt.y-cam.y)*s1;
  // far jumps: move faster
  if(Math.hypot(dx,dy)>W*1.5)kp=Math.max(kp,0.25);
  cam.x+=(tgt.x-cam.x)*kp;cam.y+=(tgt.y-cam.y)*kp;
  return Math.abs(dz)>0.002||Math.hypot(dx,dy)>0.3;
}

/* ---------- tiles ---------- */
function getTile(z,x,y,load){var k=z+'/'+x+'/'+y,t=tiles.get(k);
  if(!t&&load){t={img:new Image(),ok:false};t.img.decoding='async';t.img.onload=function(){t.ok=true;dirty=true;};t.img.onerror=function(){t.bad=true;};
    t.img.src='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/'+z+'/'+y+'/'+x;tiles.set(k,t);tileOrder.push(k);
    if(tileOrder.length>500){var o=tileOrder.shift();tiles.delete(o);}}
  return t;}
function drawTiles(){
  var s=sc();bctx.setTransform(dpr,0,0,dpr,0,0);bctx.fillStyle='#0b0d11';bctx.fillRect(0,0,W,H);
  var tz=clamp(Math.ceil(cam.z-0.25),6,16),f=Math.pow(2,tz-12),ts=256/f;// tile size in z12 px
  var x0=cam.x-W/2/s,y0=cam.y-H/2/s,x1=cam.x+W/2/s,y1=cam.y+H/2/s;
  var tx0=Math.floor(x0/ts),ty0=Math.floor(y0/ts),tx1=Math.floor(x1/ts),ty1=Math.floor(y1/ts);
  for(var tx=tx0;tx<=tx1;tx++)for(var ty=ty0;ty<=ty1;ty++){
    var sx=(tx*ts-cam.x)*s+W/2,sy=(ty*ts-cam.y)*s+H/2,sz=ts*s;
    var t=getTile(tz,tx,ty,true);
    if(t&&t.ok){bctx.drawImage(t.img,sx,sy,sz+0.6,sz+0.6);continue;}
    // fall back to a loaded parent
    for(var up=1;up<=5;up++){var pz=tz-up,px=tx>>up,py=ty>>up,pt=getTile(pz,px,py,false);
      if(pt&&pt.ok){var n=1<<up,sub=256/n;bctx.drawImage(pt.img,(tx-px*n)*sub,(ty-py*n)*sub,sub,sub,sx,sy,sz+0.6,sz+0.6);break;}}
  }
}
function prefetchParents(){var z=clamp(Math.ceil(cam.z-0.25),6,16)-3;if(z<6)return;var f=Math.pow(2,z-12),ts=256/f,s=sc();
  var x0=Math.floor((cam.x-W/2/s)/ts),x1=Math.floor((cam.x+W/2/s)/ts),y0=Math.floor((cam.y-H/2/s)/ts),y1=Math.floor((cam.y+H/2/s)/ts);
  for(var x=x0;x<=x1;x++)for(var y=y0;y<=y1;y++)getTile(z,x,y,true);}

/* ---------- overlay ---------- */
var RED='#e1262f';
function drawOverlay(now,s0){
  var c=octx,s=sc();c.setTransform(dpr,0,0,dpr,0,0);c.clearRect(0,0,W,H);
  c.setTransform(dpr*s,0,0,dpr*s,dpr*(W/2-cam.x*s),dpr*(H/2-cam.y*s));
  c.lineJoin='round';c.lineCap='round';
  // contours
  var minorA=clamp((cam.z-11)/1.2,0,1)*0.2;
  for(var i=0;i<contourPaths.length;i++){var cp=contourPaths[i];
    if(cp.major){c.strokeStyle='rgba(233,235,238,.42)';c.lineWidth=1.1/s;}else{if(minorA<=0.01)continue;c.strokeStyle='rgba(233,235,238,'+minorA.toFixed(3)+')';c.lineWidth=0.7/s;}
    c.stroke(cp.p);}
  // dams
  M.waypoints.forEach(function(w){if(!w.path)return;c.fillStyle='rgba(90,169,230,.30)';c.strokeStyle='rgba(159,211,255,.9)';c.lineWidth=1.3/s;c.fill(w.path);c.stroke(w.path);
    c.setLineDash([3/s,4/s]);c.strokeStyle='rgba(233,235,238,.35)';c.lineWidth=1/s;c.beginPath();c.arc(w.x,w.y,M.meta.orbit_r/M.meta.mpp,0,7);c.stroke();c.setLineDash([]);});
  // paddock
  var pd=M.paddock;c.beginPath();c.moveTo(pd[0],pd[1]);for(var k=2;k<8;k+=2)c.lineTo(pd[k],pd[k+1]);c.closePath();
  c.fillStyle='rgba(255,181,71,.05)';c.fill();c.setLineDash([5/s,5/s]);c.strokeStyle='rgba(255,181,71,.55)';c.lineWidth=1/s;c.stroke();c.setLineDash([]);
  // planned route (dim dashed, flowing like the flight-profile line)
  c.setLineDash([6/s,6/s]);c.lineDashOffset=-(now*0.012)/s;c.strokeStyle='rgba(225,38,47,.5)';c.lineWidth=1.5/s;c.stroke(planPath);c.setLineDash([]);c.lineDashOffset=0;
  // flown path
  var st=s0,p=new Path2D();p.moveTo(M.x[0],M.y[0]);for(var j=1;j<=st.i;j++)p.lineTo(M.x[j],M.y[j]);p.lineTo(st.x,st.y);
  c.strokeStyle='rgba(225,38,47,.28)';c.lineWidth=6/s;c.stroke(p);c.strokeStyle=RED;c.lineWidth=2.2/s;c.stroke(p);
  // cattle
  if(cam.z>12.6){var r0=clamp(s/4,1.2,2.4)/s;
    for(var q=0;q<M.cattle.length;q++){var cw=M.cattle[q],wx=cw[0]+Math.sin(T*0.004+cw.ph)*0.12,wy=cw[1]+Math.cos(T*0.003+cw.ph*1.3)*0.12,det=cw[2]>=0&&cw[2]<=T;
      c.beginPath();c.arc(wx,wy,r0,0,7);c.fillStyle=det?'#fff':'rgba(233,235,238,.5)';c.fill();
      if(det){c.strokeStyle=RED;c.lineWidth=1.4/s;c.beginPath();c.arc(wx,wy,r0+2.2/s,0,7);c.stroke();}}}
  // sensor footprint during tasks
  if(st.ph===3||st.ph===4){var fr=(st.ph===3?104:70)/M.meta.mpp;var g=c.createRadialGradient(st.x,st.y,0,st.x,st.y,fr);g.addColorStop(0,'rgba(225,38,47,.20)');g.addColorStop(1,'rgba(225,38,47,0)');c.fillStyle=g;c.beginPath();c.arc(st.x,st.y,fr,0,7);c.fill();
    c.strokeStyle='rgba(255,74,82,.35)';c.lineWidth=1/s;c.beginPath();c.arc(st.x,st.y,fr,0,7);c.stroke();}
  // screen-space markers
  c.setTransform(dpr,0,0,dpr,0,0);
  c.font='600 10px ui-monospace,SFMono-Regular,Menlo,monospace';c.textBaseline='middle';
  items.forEach(function(it){if(it.key==='H1')return;var w=it.w,sp=w2s(w.x,w.y),done=T>it.t1,act=T>=it.t0&&T<=it.t1;
    if(sp[0]<-40||sp[1]<-40||sp[0]>W+40||sp[1]>H+40)return;
    var lab=w.kind==='home'?'H':w.kind==='paddock'?'P':w.id.slice(1);
    c.beginPath();if(w.kind==='home'){c.rect(sp[0]-8,sp[1]-8,16,16);}else c.arc(sp[0],sp[1],8,0,7);
    c.fillStyle=act?RED:done?'rgba(233,235,238,.85)':'rgba(9,10,13,.8)';c.fill();c.lineWidth=1.3;c.strokeStyle=act?'#ff8a90':'rgba(233,235,238,.85)';c.stroke();
    c.fillStyle=done&&!act?'#07080a':'#e9ebee';c.textAlign='center';c.fillText(lab,sp[0],sp[1]+.5);
    if(cam.z>11.2){c.textAlign='left';c.fillStyle='rgba(233,235,238,.8)';c.fillText(w.kind==='home'?'HOME PAD':w.name.toUpperCase(),sp[0]+13,sp[1]+.5);}});
  // aircraft
  var a=w2s(st.x,st.y),agl=st.agl,vert=(st.ph===0||st.ph===7),scl=1+agl/700;
  c.save();c.translate(a[0]+agl*0.07,a[1]+agl*0.11);c.rotate(hd+Math.PI/2);c.scale(scl,scl);c.fillStyle='rgba(0,0,0,.45)';plane(c);c.fill();c.restore();
  if(vert||st.spd<8){var pr=(now/900)%1;c.strokeStyle='rgba(255,74,82,'+(0.6*(1-pr)).toFixed(3)+')';c.lineWidth=1.5;c.beginPath();c.arc(a[0],a[1],14+pr*26,0,7);c.stroke();}
  c.save();c.translate(a[0],a[1]);c.rotate(hd+Math.PI/2);c.scale(scl,scl);
  c.shadowColor='rgba(225,38,47,.6)';c.shadowBlur=10;c.fillStyle='#eef0f3';plane(c);c.fill();c.shadowBlur=0;c.lineWidth=0.8;c.strokeStyle='rgba(7,8,10,.8)';c.stroke();
  c.fillStyle=RED;c.beginPath();c.arc(-5.5,-1,1.6,0,7);c.arc(5.5,-1,1.6,0,7);c.fill();c.restore();
  if(vert){c.font='500 10px ui-monospace,Menlo,monospace';c.textAlign='left';c.fillStyle='rgba(233,235,238,.85)';c.fillText((st.ph===0?'VTOL ▲ ':'VTOL ▼ ')+Math.round(agl)+' m',a[0]+22,a[1]-30);}
}
function plane(c){c.beginPath();c.moveTo(0,-12);c.lineTo(3,-6);c.lineTo(17,4);c.lineTo(17,7);c.lineTo(5,5);c.lineTo(3,9);c.lineTo(-3,9);c.lineTo(-5,5);c.lineTo(-17,7);c.lineTo(-17,4);c.lineTo(-3,-6);c.closePath();}

/* ---------- altitude strip ---------- */
var yr=null;
function buildStrip(){
  var w=strip.width,h=strip.height;if(w<4)return;
  var cv=document.createElement('canvas');cv.width=w;cv.height=h;var c=cv.getContext('2d');
  if(!yr){var lo=1e9,hi=-1e9;for(var i=0;i<N;i++){lo=Math.min(lo,M.gnd[i]);hi=Math.max(hi,M.gnd[i]+M.agl[i]);}yr=[lo-15,hi+15];}
  var X=function(t){return t/DUR*w},Y=function(v){return h-(v-yr[0])/(yr[1]-yr[0])*(h-6*dpr)-2*dpr};
  // waypoint windows
  items.forEach(function(it){if(it.w.kind==='home')return;c.fillStyle=it.w.kind==='paddock'?'rgba(255,181,71,.12)':'rgba(90,169,230,.13)';c.fillRect(X(it.t0),0,Math.max(1,X(it.t1)-X(it.t0)),h);
    c.fillStyle='rgba(233,235,238,.5)';c.font=(9*dpr)+'px ui-monospace,Menlo,monospace';c.textAlign='center';c.fillText(it.w.kind==='paddock'?'P':it.w.id.slice(1),X((it.t0+it.t1)/2),10*dpr);});
  c.beginPath();c.moveTo(0,h);for(var j=0;j<N;j+=2)c.lineTo(X(M.t[j]),Y(M.gnd[j]));c.lineTo(w,h);c.closePath();c.fillStyle='rgba(233,235,238,.07)';c.fill();
  c.strokeStyle='rgba(233,235,238,.25)';c.lineWidth=dpr;c.beginPath();for(j=0;j<N;j+=2)c.lineTo(X(M.t[j]),Y(M.gnd[j]));c.stroke();
  stripAlt=new Path2D();stripAlt.moveTo(0,Y(M.gnd[0]));for(j=1;j<N;j++)stripAlt.lineTo(X(M.t[j]),Y(M.gnd[j]+M.agl[j]));
  c.setLineDash([6*dpr,6*dpr]);c.strokeStyle='rgba(225,38,47,.5)';c.lineWidth=1.5*dpr;c.stroke(stripAlt);c.setLineDash([]);
  stripCache={cv:cv,X:X,Y:Y};
}
function drawStrip(st){
  if(!stripCache)buildStrip();if(!stripCache)return;var c=sctx,w=strip.width,h=strip.height,x=stripCache.X(T);
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,w,h);c.drawImage(stripCache.cv,0,0);
  c.save();c.beginPath();c.rect(0,0,x,h);c.clip();c.strokeStyle=RED;c.lineWidth=2*dpr;c.stroke(stripAlt);c.restore();
  c.strokeStyle='rgba(233,235,238,.4)';c.lineWidth=dpr;c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();
  var y=stripCache.Y(st.gnd+st.agl);c.fillStyle=RED;c.beginPath();c.arc(x,y,3.5*dpr,0,7);c.fill();c.strokeStyle='#fff';c.lineWidth=1.2*dpr;c.stroke();
}

/* ---------- loop ---------- */
var lastT=-1,uiAcc=0;
function frame(now){
  requestAnimationFrame(frame);
  var dt=lastNow?Math.min(0.1,(now-lastNow)/1000):0.016;lastNow=now;
  if(!visible||document.hidden||!M)return;
  var f0=performance.now();
  if(playing){T+=dt*RATE*speed;if(T>=DUR){T=DUR;setPlay(false);}}
  var s=state(T);
  // heading from motion
  var a=pos(T-6),b=pos(T+6),dx=b[0]-a[0],dy=b[1]-a[1];
  if(Math.hypot(dx,dy)>0.15){var th=Math.atan2(dy,dx),d=Math.atan2(Math.sin(th-hd),Math.cos(th-hd));hd+=d*Math.min(1,dt*8);}
  var moving=camStep(dt,s);
  var tchg=T!==lastT;
  if(dirty||moving||tchg||playing){drawTiles();drawOverlay(now,s);if(moving)prefetchParents();}
  else{drawOverlay(now,s);} // keep dash flow alive (overlay only)
  if(tchg||!stripCache)drawStrip(s);
  uiAcc+=dt;if(tchg&&uiAcc>0.06||dirty){updateUI();uiAcc=0;}
  lastT=T;dirty=false;
  stats.frames++;stats.ms+=performance.now()-f0;var el=now-stats.t0;if(el>1000){stats.fps=Math.round(stats.frames*1000/el);stats.avgMs=+(stats.ms/stats.frames).toFixed(2);stats.frames=0;stats.ms=0;stats.t0=now;}
}
// hooks for testing / capture
window.__msCtl={seek:function(t){T=clamp(t,0,DUR);dirty=true;updateUI(true);},play:setPlay,mode:setMode,speed:function(v){speed=v},get T(){return T},get dur(){return DUR},snap:function(){var s=state(T);camStep(10,s);camStep(10,s);camStep(10,s);dirty=true;}};
})();
