(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)}, $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
document.documentElement.classList.remove('no-js');
$('#yr').textContent=new Date().getFullYear();

/* nav */
var nav=$('#nav');
function onScroll(){nav.classList.toggle('scrolled',scrollY>30)}
addEventListener('scroll',onScroll,{passive:true});onScroll();
$('#navToggle').addEventListener('click',function(){var o=nav.classList.toggle('open');this.setAttribute('aria-expanded',o)});
$$('#navLinks a').forEach(function(a){a.addEventListener('click',function(){nav.classList.remove('open')})});
var links=$$('#navLinks a'), secs=links.map(function(a){return $(a.getAttribute('href'))});
if('IntersectionObserver' in window){
  var so=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){links.forEach(function(a){a.classList.toggle('active',a.getAttribute('href')==='#'+e.target.id)})}})},{rootMargin:'-45% 0px -50% 0px'});
  secs.forEach(function(s){s&&so.observe(s)});
  var ro=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');ro.unobserve(e.target)}})},{rootMargin:'0px 0px -8% 0px',threshold:.06});
  $$('.reveal').forEach(function(el){ro.observe(el)});
} else $$('.reveal').forEach(function(el){el.classList.add('in')});

/* gallery + lightbox */
var gSeg=$('#galSeg');
gSeg.addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;$$('button',gSeg).forEach(function(x){x.classList.toggle('on',x===b)});
  $$('.g-item').forEach(function(it){var show=it.dataset.env===b.dataset.env;it.hidden=!show;if(show){it.classList.remove('in');requestAnimationFrame(function(){requestAnimationFrame(function(){it.classList.add('in')})})}})});
var lb=$('#lb'),lbImg=$('#lbImg'),lbCap=$('#lbCap'),cur=0,list=[];
function openLb(i){list=$$('.g-item:not([hidden]) .g-btn');cur=i;showLb();lb.hidden=false;requestAnimationFrame(function(){lb.classList.add('show')});document.body.style.overflow='hidden';$('#lbClose').focus()}
function showLb(){var b=list[cur];lbImg.style.opacity=0;var im=new Image();im.onload=function(){lbImg.src=im.src;lbImg.alt=b.querySelector('img').alt;lbImg.style.opacity=1};im.src=b.dataset.full;lbCap.textContent=(cur+1)+' / '+list.length+' · '+b.dataset.caption}
function closeLb(){lb.classList.remove('show');setTimeout(function(){lb.hidden=true},350);document.body.style.overflow=''}
function step(d){cur=(cur+d+list.length)%list.length;showLb()}
$('#gGrid').addEventListener('click',function(e){var b=e.target.closest('.g-btn');if(!b)return;openLb($$('.g-item:not([hidden]) .g-btn').indexOf(b))});
$('#lbClose').onclick=closeLb;$('#lbPrev').onclick=function(){step(-1)};$('#lbNext').onclick=function(){step(1)};
lb.addEventListener('click',function(e){if(e.target===lb)closeLb()});
addEventListener('keydown',function(e){if(lb.hidden)return;if(e.key==='Escape')closeLb();if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
var tx=0;lb.addEventListener('touchstart',function(e){tx=e.touches[0].clientX},{passive:true});
lb.addEventListener('touchend',function(e){var dx=e.changedTouches[0].clientX-tx;if(Math.abs(dx)>50)step(dx<0?1:-1)});

/* ===== 360 viewer ===== */
var wrap=$('#viewer'),canvas=$('#vcanvas'),vLoad=$('#vLoad'),vBar=$('#vBar'),vTxt=$('#vLoadTxt');
var mode='3d',studio='dark',three=null,spinObj=null,visible=false,autoOn=true,size='proto';
var MODELS={proto:'model/geospear.glb',full:'model/geospear_fullscale.glb'},SPINDIR={proto:'spin/',full:'spin-fullscale/'},SIZEBYTES={proto:6061028,full:6479844};
var SIZENOTE={proto:'Prototype P1 · 1.79 m span · as designed',full:'Full-size C1 · 1.97 m span · concept model (Est.), not yet built'};
function progress(p,label){vBar.style.width=Math.round(p*100)+'%';vTxt.textContent=label+' · '+Math.round(p*100)+'%'}
function hasGL(){try{var c=document.createElement('canvas');return !!(window.WebGLRenderingContext&&(c.getContext('webgl2')||c.getContext('webgl')))}catch(e){return false}}

function init3D(){
  if(three||!window.THREE)return;
  var T=THREE, mobile=matchMedia('(max-width: 900px)').matches;
  var renderer=new T.WebGLRenderer({canvas:canvas,antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputEncoding=T.sRGBEncoding;renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.physicallyCorrectLights=true;
  var scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,0.01,100);
  var controls=new T.OrbitControls(camera,canvas);
  controls.enableDamping=true;controls.dampingFactor=0.06;controls.rotateSpeed=0.7;controls.zoomSpeed=0.8;controls.autoRotate=true;controls.autoRotateSpeed=1.1;controls.minDistance=0.35;controls.maxDistance=8;
  var resumeT;
  controls.addEventListener('start',function(){controls.autoRotate=false;clearTimeout(resumeT);hint(false)});
  controls.addEventListener('end',function(){clearTimeout(resumeT);resumeT=setTimeout(function(){if(autoOn)controls.autoRotate=true},4000)});
  var pmrem=new T.PMREMGenerator(renderer);
  var envTex=pmrem.fromScene(new T.RoomEnvironment(),0.04).texture;
  var dScene=new T.Scene();dScene.background=new T.Color(0x000000);
  function strip(w,h,x,y,z,c,k){var m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(k),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);dScene.add(m)}
  strip(0.5,5,-5,2,-5,0xd8e6ff,1.2);strip(0.5,5,5,2,-5,0xd8e6ff,1.2);strip(2,1.5,-4,4,4,0xfff4e8,0.7);strip(4,0.3,0,7,0,0xffffff,0.25);
  var darkEnvTex=pmrem.fromScene(dScene,0.02).texture;
  var key=new T.DirectionalLight(0xffffff,2.2);key.castShadow=true;var sm=mobile?2048:4096;key.shadow.mapSize.set(sm,sm);key.shadow.radius=6;key.shadow.bias=-0.0004;
  var sc=key.shadow.camera;sc.left=-1.4;sc.right=1.4;sc.top=1.4;sc.bottom=-1.4;sc.near=0.1;sc.far=10;
  scene.add(key);scene.add(key.target);
  var rimA=new T.DirectionalLight(0xd8e6ff,0),rimB=new T.DirectionalLight(0xd8e6ff,0),kick=new T.DirectionalLight(0xff7766,0);scene.add(rimA,rimB,kick);
  var hemi=new T.HemisphereLight(0xffffff,0x888888,0.6);scene.add(hemi);
  var groundMat=new T.ShadowMaterial({opacity:0.16});
  var ground=new T.Mesh(new T.PlaneGeometry(40,40),groundMat);ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
  var darkFloorMat=new T.MeshStandardMaterial({color:0x010101,roughness:0.55,metalness:0});darkFloorMat.envMapIntensity=0.3;
  var darkFloor=new T.Mesh(new T.CircleGeometry(8,96),darkFloorMat);darkFloor.rotation.x=-Math.PI/2;darkFloor.receiveShadow=true;scene.add(darkFloor);
  /* soft contact shadow under the drone (dark studio) */
  var cs=document.createElement('canvas');cs.width=cs.height=256;var g=cs.getContext('2d'),gr=g.createRadialGradient(128,128,0,128,128,128);gr.addColorStop(0,'rgba(0,0,0,.85)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);
  var blob=new T.Mesh(new T.PlaneGeometry(1.6,1.6),new T.MeshBasicMaterial({map:new T.CanvasTexture(cs),transparent:true,depthWrite:false}));blob.rotation.x=-Math.PI/2;scene.add(blob);
  var model=null,home={pos:new T.Vector3(),tgt:new T.Vector3()};
  function applyEnv(){var dark=studio==='dark',tex=dark?darkEnvTex:envTex;darkFloorMat.envMap=tex;darkFloorMat.needsUpdate=true;
    if(model)model.traverse(function(o){if(o.isMesh){(Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){if(m.envMapIntensity!==undefined){m.envMap=tex;m.envMapIntensity=1;m.needsUpdate=true}})}})}
  function setStudio(){var dark=studio==='dark';
    if(!dark){scene.background=new T.Color(0xf3f3f3);scene.environment=envTex;key.intensity=2.0;key.color.set(0xffffff);hemi.intensity=0.7;rimA.intensity=rimB.intensity=kick.intensity=0;ground.visible=true;darkFloor.visible=false;blob.visible=false;scene.fog=null}
    else{scene.background=new T.Color(0x060607);scene.environment=darkEnvTex;key.intensity=1.3;key.color.set(0xfff4e8);hemi.intensity=0.04;rimA.intensity=1.8;rimB.intensity=1.8;kick.intensity=0.4;ground.visible=false;darkFloor.visible=true;blob.visible=true;scene.fog=new T.Fog(0x060607,3,9)}
    applyEnv()}
  function reset(){camera.position.copy(home.pos);controls.target.copy(home.tgt);controls.update()}
  var draco=new T.DRACOLoader();draco.setDecoderPath('lib/draco/');draco.setDecoderConfig({type:'wasm'});
  var loader=new T.GLTFLoader();loader.setDRACOLoader(draco);
  progress(0,'Loading model');
  var cache={},framed=false;
  function loadModel(sz){
    if(model){scene.remove(model);model=null}
    if(cache[sz]){placeModel(cache[sz]);return}
    vLoad.classList.remove('done');progress(0,'Loading model');
  loader.load(MODELS[sz],function(gltf){
    var mdl=gltf.scene;cache[sz]=mdl;if(sz!==size)return;placeModel(mdl,true);
  },function(xhr){var tot=xhr.total||SIZEBYTES[sz];progress(Math.min(xhr.loaded/tot,0.99)*0.95,'Loading model')},function(err){vTxt.textContent='Could not load the 3D model. Showing the photoreal spin instead.';console.warn(err);setTimeout(function(){setMode('spin')},1200)});
  }
  function placeModel(mdl,fresh){
    model=mdl;var aniso=renderer.capabilities.getMaxAnisotropy();
    if(fresh){model.traverse(function(o){if(o.isMesh){o.castShadow=true;o.receiveShadow=false;(Array.isArray(o.material)?o.material:[o.material]).forEach(function(m){if(m.map)m.map.anisotropy=Math.min(8,aniso);if(m.normalMap)m.normalMap.anisotropy=Math.min(8,aniso);m.side=T.DoubleSide})}});
      var box=new T.Box3().setFromObject(model),c=box.getCenter(new T.Vector3());model.position.sub(c);model.userData.size=box.getSize(new T.Vector3())}
    scene.add(model);
    var s=model.userData.size,radius=s.length()/2;
    var fy=-s.y/2-0.3;ground.position.y=fy;darkFloor.position.y=fy;blob.position.y=fy+0.002;blob.scale.setScalar(Math.max(s.x,s.z)*0.9);
    key.position.set(-1.2,3.2,1.6);rimA.position.set(-2.5,0.25,-2.6);rimB.position.set(2.5,0.35,-2.4);kick.position.set(2.2,0.2,2.0);
    if(!framed){framed=true;var r0=radius*1.1;var dist=r0*(camera.aspect<1?4.4:3.0);home.pos.set(-1.55,1.05,2.05).normalize().multiplyScalar(dist);
    controls.maxDistance=r0*7;controls.minDistance=r0*0.4;reset()}
    setStudio();renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
    progress(1,'Ready');vLoad.classList.add('done');wrap.dataset.loaded='1';wrap.dataset.loadedSize=size;window.__geospearLoaded=true;
  }
  loadModel(size);
  function resize(){var w=wrap.clientWidth,h=wrap.clientHeight;if(!w||!h)return;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()}
  new ResizeObserver(resize).observe(wrap);resize();
  renderer.setAnimationLoop(function(){if(!visible||mode!=='3d'||document.hidden)return;controls.update();renderer.render(scene,camera)});
  three={setStudio:setStudio,reset:reset,controls:controls,renderer:renderer,loadModel:loadModel};window.__geospear=three;
}

/* photoreal spin (pre-rendered frames) */
function initSpin(){
  if(spinObj)return spinObj;
  var N=72,cv=$('#spinCanvas'),ctx=cv.getContext('2d'),big=(wrap.clientWidth*(window.devicePixelRatio||1))>1100,res=big?'1920/':'960/';
  var sets={},frames=null,loaded=0,f=0,auto=true,dragging=false,lastX=0,acc=0,vel=0,resumeT;
  function draw(){var im=frames[Math.round(f)%N];if(!im||!im.complete)return;var w=cv.clientWidth,h=cv.clientHeight,d=Math.min(window.devicePixelRatio||1,2);
    if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
    var s=Math.max(cv.width/im.naturalWidth,cv.height/im.naturalHeight)*0.98,iw=im.naturalWidth*s,ih=im.naturalHeight*s;
    if(cv.width/cv.height<1.2){s=cv.width/im.naturalWidth*1.35;iw=im.naturalWidth*s;ih=im.naturalHeight*s}
    ctx.fillStyle='#000';ctx.fillRect(0,0,cv.width,cv.height);ctx.imageSmoothingQuality='high';ctx.drawImage(im,(cv.width-iw)/2,(cv.height-ih)/2,iw,ih);if(ih<cv.height-2){var y1=(cv.height+ih)/2,gb=ctx.createLinearGradient(0,y1-ih*0.3,0,y1);gb.addColorStop(0,'rgba(0,0,0,0)');gb.addColorStop(1,'#000');ctx.fillStyle=gb;ctx.fillRect(0,y1-ih*0.3,cv.width,ih*0.3+1)}}
  function loadSet(sz){
    if(sets[sz]){frames=sets[sz].frames;if(sets[sz].n===N){vLoad.classList.add('done');wrap.dataset.spinLoaded=sz}else vLoad.classList.remove('done');if(spinObj)spinObj.shown=-1;draw();return}
    var st0={frames:new Array(N),n:0};sets[sz]=st0;frames=st0.frames;progress(0,'Loading spin');vLoad.classList.remove('done');delete wrap.dataset.spinLoaded;
    var order=[];for(var st=12;st>=1;st=st/2|0){for(var i=0;i<N;i+=st)if(order.indexOf(i)<0)order.push(i);if(st===1)break}
    order.forEach(function(i){var im=new Image();im.decoding='async';im.onload=function(){st0.n++;if(frames===st0.frames){progress(st0.n/N,'Loading spin');if(spinObj)spinObj.shown=-1}if(st0.n===N&&frames===st0.frames){vLoad.classList.add('done');wrap.dataset.spinLoaded=sz}};im.src=SPINDIR[sz]+res+(i<10?'0':'')+i+'.webp';st0.frames[i]=im});
  }
  loadSet(size);
  function nearestLoaded(x){x=((Math.round(x)%N)+N)%N;for(var k=0;k<N;k++){var a=(x+k)%N,b=(x-k+N)%N;if(frames[a].complete&&frames[a].naturalWidth)return a;if(frames[b].complete&&frames[b].naturalWidth)return b}return 0}
  var last=performance.now();
  function loop(t){var dt=Math.min(t-last,50);last=t;if(visible&&mode==='spin'&&!document.hidden){
      if(!dragging){if(Math.abs(vel)>0.002){f+=vel*dt;vel*=Math.pow(0.94,dt/16)}else if(auto&&autoOn){f+=dt*0.012}}
      f=((f%N)+N)%N;var want=nearestLoaded(f);if(want!==spinObj.shown){spinObj.shown=want;var keep=f;f=want;draw();f=keep}}
    requestAnimationFrame(loop)}
  cv.addEventListener('pointerdown',function(e){dragging=true;auto=false;lastX=e.clientX;vel=0;cv.setPointerCapture(e.pointerId);clearTimeout(resumeT);hint(false)});
  cv.addEventListener('pointermove',function(e){if(!dragging)return;var dx=e.clientX-lastX;lastX=e.clientX;var df=-dx/(cv.clientWidth/N*0.9);f+=df;vel=df/16});
  function up(){if(!dragging)return;dragging=false;resumeT=setTimeout(function(){auto=true},4000)}
  cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  addEventListener('resize',function(){spinObj.shown=-1});
  spinObj={shown:-1,loadSet:loadSet};requestAnimationFrame(loop);return spinObj;
}
function hint(on){$('#vHint').style.opacity=on?1:0}
function setMode(m){mode=m;$$('.vt').forEach(function(b){var on=b.dataset.mode===m;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  $('#spin').hidden=m!=='spin';wrap.classList.toggle('spinmode',m==='spin');if(spinObj)spinObj.shown=-1;canvas.style.visibility=m==='3d'?'visible':'hidden';$('#studioSeg').style.display=m==='3d'?'':'none';$('#vReset').style.display=m==='3d'?'':'none';
  if(m==='spin'){wrap.classList.add('dark');wrap.classList.remove('white');$('#vHint').textContent='Drag to spin';initSpin();if(wrap.dataset.spinLoaded)vLoad.classList.add('done')}
  else{wrap.classList.toggle('white',studio==='white');wrap.classList.toggle('dark',studio==='dark');$('#vHint').textContent='Drag · Zoom · Right-drag to pan';if(wrap.dataset.loaded)vLoad.classList.add('done');else if(three)vLoad.classList.remove('done');start3D()}}
function start3D(){if(!three){if(hasGL()&&window.THREE)init3D();else{vTxt.textContent='3D needs WebGL. Showing the photoreal spin.';setMode('spin')}}}
$$('.vt').forEach(function(b){b.addEventListener('click',function(){setMode(b.dataset.mode)})});
$('#studioSeg').addEventListener('click',function(e){var b=e.target.closest('button');if(!b)return;studio=b.dataset.studio;$$('#studioSeg button').forEach(function(x){x.classList.toggle('on',x===b)});wrap.classList.toggle('white',studio==='white');wrap.classList.toggle('dark',studio==='dark');if(three){three.setStudio();three.renderer.shadowMap.needsUpdate=true}});
$('#sizeSeg').addEventListener('click',function(e){var b=e.target.closest('button');if(!b||b.dataset.size===size)return;size=b.dataset.size;
  $$('#sizeSeg button').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});$('#sizeNote').textContent=SIZENOTE[size];
  if(three)three.loadModel(size);if(spinObj)spinObj.loadSet(size)});
$('#vRot').addEventListener('click',function(){autoOn=!autoOn;this.setAttribute('aria-pressed',autoOn);if(three)three.controls.autoRotate=autoOn});
$('#vReset').addEventListener('click',function(){three&&three.reset()});
$('#vFs').addEventListener('click',function(){
  var fsEl=document.fullscreenElement||document.webkitFullscreenElement;
  if(fsEl){(document.exitFullscreen||document.webkitExitFullscreen).call(document);return}
  if(wrap.classList.contains('pseudo-fs')){wrap.classList.remove('pseudo-fs');document.body.style.overflow='';return}
  var rq=wrap.requestFullscreen||wrap.webkitRequestFullscreen;
  if(rq){try{var p=rq.call(wrap);if(p&&p.catch)p.catch(function(){wrap.classList.add('pseudo-fs')})}catch(e){wrap.classList.add('pseudo-fs')}}else{wrap.classList.add('pseudo-fs');document.body.style.overflow='hidden'}});
addEventListener('keydown',function(e){if(e.key==='Escape'&&wrap.classList.contains('pseudo-fs')){wrap.classList.remove('pseudo-fs');document.body.style.overflow=''}});
if('IntersectionObserver' in window){
  new IntersectionObserver(function(es){visible=es[0].isIntersecting;if(visible&&mode==='3d')start3D()},{rootMargin:'400px 0px'}).observe(wrap);
}else{visible=true;start3D()}
})();
/* specs: prototype P1 / full-size tabs */
(function(){var seg=document.getElementById('specSeg');if(!seg)return;var note=document.getElementById('stageNote');
seg.addEventListener('click',function(ev){var b=ev.target.closest('button');if(!b)return;var st=b.dataset.stage;
seg.querySelectorAll('button').forEach(function(x){var on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-selected',on?'true':'false')});
document.querySelectorAll('.spec-grid[data-stage]').forEach(function(g){var show=g.dataset.stage===st;g.hidden=!show;if(show){g.querySelectorAll('.reveal').forEach(function(r){r.classList.add('in')})}});
if(note)note.textContent=note.dataset[st];});})();
