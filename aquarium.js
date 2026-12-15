(function () {
'use strict';

const $ = id => document.getElementById(id);
let canvas = $('sea');
const clamp = (n,min,max) => Math.max(min,Math.min(n,max));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scenes = [
  {
    name:'Midnight Bloom', accent:'#98ecff', sample:'#306ac4',
    deep:[.008,.082,.19], sea:[.016,.36,.55],
    ice:[.24,.87,1.], iris:[.37,.27,1.], edge:[.89,.43,1.]
  },
  {
    name:'Coral Dusk', accent:'#ffbeb1', sample:'#bd4867',
    deep:[.092,.041,.166], sea:[.45,.18,.28],
    ice:[1.,.76,.4], iris:[1.,.22,.31], edge:[1.,.5,.84]
  },
  {
    name:'Tidal Mist', accent:'#96ffe0', sample:'#029991',
    deep:[.006,.113,.157], sea:[.04,.48,.46],
    ice:[.37,1.,.91], iris:[.03,.78,.65], edge:[.63,1.,.37]
  },
  {
    name:'Amethyst', accent:'#e6c6ff', sample:'#863bad',
    deep:[.051,.029,.16], sea:[.28,.145,.5],
    ice:[.76,.54,1.], iris:[.85,.19,.75], edge:[.24,.72,1.]
  }
];
const defaults = {speed:1,current:50,light:65,dust:true};
const settings = {...defaults};
const flow = {x:0,y:0,strength:0,dx:0,dy:0};
let width, height, time=0, running=!reduced.matches, frame=0, last=0;
let slowFrames=0, quality=1;
let sceneIndex=0, palette=scenes[0], transition=null;
let stock=[], extra=[], toastTimer, hideTimer;
const limit=18;

// x, y, radius, heading, individual seed, brightness, hue shift. The
// distant shoal is drawn into the lower-resolution water pass.
const group = [
  [.105,.275,.034,.29,3.27,.20,.27],
  [.335,.19,.043,.48,5.92,.23,.08],
  [.735,.245,.057,-.39,8.47,.36,.37],
  [.664,.724,.044,-.26,1.12,.23,.46],
  [.345,.633,.056,.43,6.78,.32,.08],
  [.946,.42,.026,-.32,1.27,.2,.23],
  [.825,.575,.097,.49,9.14,.72,.54],
  [.192,.466,.104,-.36,2.84,.82,.08],
  [.54,.372,.18,.38,4.18,1.,.08]
];
const compact = [
  [.06,.35,.026,.35],[.2,.167,.039,.57],[.86,.195,.049,-.31],
  [.44,.645,.037,.42],[.92,.42,.024,.1],[.09,.638,.03,-.15],
  [.819,.54,.075,.41],[.151,.458,.067,-.41],[.571,.319,.137,.29]
];
function createRenderer(){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false});
  if(gl) {
    try {return window.createOcean(gl);}
    catch(error) {
      console.warn('Switching to the 2D aquarium.',error);
      const replacement=canvas.cloneNode(false);
      canvas.replaceWith(replacement);
      canvas=replacement;
    }
  }
  return window.createFlatOcean(canvas);
}
let render=createRenderer();
function populate(){
  stock=group.slice();
  extra=[];
  updateCount();
}
function mobileAmount(){
  return clamp((1.2-width/height)/.66,0,1);
}
function swim(data,index) {
  const [x,y,r,angle,seed,power,mix]=data;
  const spawned = data.born!==undefined;
  const narrow=mobileAmount();
  const far=!spawned && index<6;
  const layout=spawned ? [x,y,r,angle] :
    [x,y,r,angle].map((v,i)=>v+(compact[index][i]-v)*narrow);
  const [homeX,homeY,size,heading]=layout;
  const age=spawned ? time-data.born : time;
  const hero=index===8 && !spawned;
  const phase=age*(1.57+.32*Math.sin(seed)-size*.36)+seed*2.7;
  const push=.5+.5*Math.sin(phase-.71);
  const t=age*(.14+.046*Math.cos(seed));
  const wave=settings.current*.02;
  const strength=(hero ? .82 : far ? 1.32 : 1.24)*(1-.54*narrow);
  const roll=heading+wave*(.15*Math.sin(t*1.8)+.065*Math.sin(phase*.65+seed));
  const stroke=(push-.5)*size*.19;
  // A slow recirculating current keeps the original group in view.
  const rise=spawned ? Math.min(.19,homeY*.51)*(1-Math.exp(-age*.17)) : 0;
  let px=homeX*width+height*(stroke*Math.sin(roll)+wave*strength*
    (.064*Math.sin(t*1.19)*Math.cos(seed+t*.2)+.02*Math.sin(2.1*t)));
  let py=homeY*height+height*(-stroke*Math.cos(roll)-rise+
    strength*(.071*Math.sin(t*1.46)*Math.cos(seed)+.024*Math.sin(t*.8)));
  if(far){
    // These smaller animals steadily ascend. Recycle them only after
    // the trailing arms clear the frame, varying each subsequent path.
    const lap=1.28+7*size;
    const distance=age*(.0075+.004*Math.sin(seed*7))+stroke;
    const turns=Math.floor((1.14+2*size-homeY+distance)/lap);
    py+=height*(turns*lap-distance);
    px+=width*.052*Math.sin(turns*seed);
  }
  const influence=flow.strength*Math.exp(-((px-flow.x*width)**2+(py-flow.y*height)**2)/(.29*height)**2);
  px+=influence*height*flow.dx*.06;
  py+=influence*height*flow.dy*.06;
  const drift = Math.sign(heading)*.81+.34*Math.cos(seed);
  const grow=spawned ? .3+.7*(1-Math.exp(-age*4.8)):1;
  return {
    origin:[px,py],radius:height*size*grow,
    roll:roll+flow.dx*influence*.22, pitch:.255+.083*Math.cos(seed+t),
    wake:[influence*flow.dx*.65,influence*flow.dy*.65],
    power,phase,seed,mix,far,sway:drift
  };
}
function draw() {
  const jellies=stock.map(item=>swim(item,group.indexOf(item))).concat(extra.map(swim));
  render({width,height,scene:palette,flow,settings,clock:time,jellies});
}
function tick(now) {
  frame=0;
  const dt=last ? Math.min(.068,(now-last)/1000) : 0;
  last=now;
  if(running){
    time+=dt*settings.speed;
    // A sustained slow frame rate is a better signal than device type.
    if(dt>.035) slowFrames++;
    else slowFrames=Math.max(0,slowFrames-2);
    if(slowFrames>48 && quality>.65 && width*height>720000){
      quality*=.8;
      slowFrames=0;
      sizeCanvas();
    }
  }
  if(transition) {
    const p=clamp((now-transition.start)/1050,0,1);
    const weight=p*p*(3-2*p);
    const next=scenes[sceneIndex];
    palette={...next};
    for(const k of ['ice','iris','edge','sea','deep']) {
      palette[k]=transition.from[k].map((v,i)=>v+(next[k][i]-v)*weight);
    }
    if(p===1) transition=null;
  }
  flow.strength *= Math.exp(-dt*2.5);
  draw();
  if(running || transition || flow.strength>.005) request();
  else last=0;
}
function request(){
  if(!frame && !document.hidden) frame=requestAnimationFrame(tick);
}
function sizeCanvas(){
  const scale=quality*Math.min(devicePixelRatio||1,2,Math.sqrt(3150000/(innerWidth*innerHeight)));
  width=canvas.width=Math.max(1,Math.round(innerWidth*scale));
  height=canvas.height=Math.max(1,Math.round(innerHeight*scale));
}
function resize(){
  sizeCanvas();
  draw();
}
function notice(message) {
  clearTimeout(toastTimer);
  $('notice').textContent=message;
  toastTimer=setTimeout(()=>$('notice').textContent='',2800);
}
function updateCount(){
  const n=stock.length+extra.length;
  $('count').textContent=n;
  $('remove').disabled=n<=1;
  $('add').disabled=n>=limit;
}
function add(x=.28+Math.random()*.44,y=.31+Math.random()*.34) {
  if(stock.length+extra.length>=limit){
    if(extra.length) extra.shift();
    else return;
  }
  const item=[x,y,(.063+Math.random()*.047)*(1-.32*mobileAmount()),(Math.random()-.5)*1.02,Math.random()*12,.87,Math.random()*.75];
  item.born=running?time:time-1;
  extra.push(item);
  updateCount();
  request();
}
function remove(){
  if(extra.length) extra.pop();
  else if(stock.length>1) stock.shift();
  updateCount();
  request();
}
function setRunning(value) {
  running=value;
  const label=running?'Pause':'Play';
  $('play').setAttribute('aria-label',label);
  $('play').title=label+' (Space)';
  $('play').querySelector('path').setAttribute('d',running?pauseSymbol:'M6 4.8q0-1.9 1.7-1l12.1 7.3q1.5.9 0 1.8L7.7 20.2q-1.7.9-1.7-1Z');
  last=0;
  request();
}
const pauseSymbol=$('play').querySelector('path').getAttribute('d');
function select(i) {
  sceneIndex=(i+scenes.length)%scenes.length;
  const next=scenes[sceneIndex];
  if(!reduced.matches) transition={from:palette,start:performance.now()};
  else {palette=next;transition=null;}
  document.documentElement.style.setProperty('--accent',next.accent);
  $('number').textContent=String(sceneIndex+1).padStart(2,'0');
  $('name').textContent=next.name;
  $('name').classList.remove('change');
  void $('name').offsetWidth;
  $('name').classList.add('change');
  [...$('choices').children].forEach((b,n)=>b.setAttribute('aria-current',n===sceneIndex));
  closePanels();
  request();
}
function syncSettings(){
  for(const id of ['current','speed','light']){
    const el=$(id);
    el.value=settings[id];
    el.style.setProperty('--fill',(el.value-el.min)/(el.max-el.min)*100+'%');
    el.labels[0].querySelector('output').textContent=el.value+(id==='speed'?'×':'%');
  }
  $('dust').checked=settings.dust;
  request();
}
for(const id of Object.keys(settings)){
  $(id).oninput=()=>{
    settings[id]=id==='dust'?$(id).checked:Number($(id).value);
    syncSettings();
  };
}
$('reset').onclick=()=>{
  Object.assign(settings,defaults);
  time=0;
  flow.strength=0;
  populate();
  syncSettings();
};
$('remove').onclick=remove;
$('add').onclick=$('hint').onclick=()=>add();
$('play').onclick=()=>setRunning(!running);
$('next').onclick=()=>select(sceneIndex+1);
$('prev').onclick=()=>select(sceneIndex-1);
scenes.forEach((scene,i)=>{
  const b=document.createElement('button');
  b.textContent=scene.name;
  b.style.setProperty('--a',scene.accent);
  b.style.setProperty('--b',scene.sample);
  b.setAttribute('aria-current',i===sceneIndex);
  b.onclick=()=>{select(i);$('pick').focus();};
  $('choices').appendChild(b);
});
const panels={settings:'tune',scenes:'pick'};
function closePanels(focus=false){
  for(const [id,key] of Object.entries(panels)){
    if(focus && !$(id).hidden) $(key).focus();
    $(id).hidden=true;
    $(key).setAttribute('aria-expanded',false);
  }
}
for(const [id,key] of Object.entries(panels)){
  $(key).onclick=()=>{
    const open=$(id).hidden;
    closePanels();
    if(open) {
      $(id).hidden=false;
      $(key).setAttribute('aria-expanded',true);
      $(id).querySelector('.close').focus({preventScroll:true});
    }
  };
  $(id).querySelector('.close').onclick=()=>closePanels(true);
}
function wakeUI(){
  if(!$('ui').inert) return;
  $('reveal').classList.remove('idle');
  clearTimeout(hideTimer);
  canvas.style.cursor='auto';
  hideTimer=setTimeout(()=>{
    $('reveal').classList.add('idle');
    canvas.style.cursor='none';
  },2200);
}
function hideUI(value){
  closePanels();
  $('ui').inert=value;
  $('reveal').hidden=!value;
  clearTimeout(hideTimer);
  canvas.style.cursor='';
  wakeUI();
}
$('hide').onclick=()=>hideUI(true);
$('reveal').onclick=()=>hideUI(false);
document.addEventListener('pointermove',wakeUI);
$('verb').textContent=matchMedia('(pointer: coarse)').matches?'Tap':'Click';
let gesture;
canvas.onpointerdown=e=>{
  if(e.button!==0 || !e.isPrimary) return;
  wakeUI();
  if(!$('settings').hidden || !$('scenes').hidden) {closePanels();return;}
  gesture={x:e.clientX,y:e.clientY,drag:false};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!gesture || !e.isPrimary) return;
  const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
  if(!gesture.drag && Math.hypot(dx,dy)<6) return;
  gesture={x:e.clientX,y:e.clientY,drag:true};
  if(!running) return;
  flow.x=e.clientX/innerWidth;
  flow.y=e.clientY/innerHeight;
  flow.dx=flow.dx*.68+clamp(dx/9,-1,1)*.32;
  flow.dy=flow.dy*.68+clamp(dy/9,-1,1)*.32;
  flow.strength=Math.min(1,flow.strength+.08*Math.hypot(dx,dy));
};
canvas.onpointerup=e=>{
  if(!gesture || !e.isPrimary) return;
  if(!gesture.drag) add(e.clientX/innerWidth,e.clientY/innerHeight);
  gesture=null;
};
canvas.onpointercancel=()=>gesture=null;
$('expand').hidden=!document.fullscreenEnabled;
async function fullscreen(){
  if(!document.fullscreenEnabled) return;
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {notice('Fullscreen is unavailable in this browser.');}
}
$('expand').onclick=fullscreen;
document.onfullscreenchange=()=>{
  const fs=!!document.fullscreenElement;
  $('expand').setAttribute('aria-label',fs?'Exit fullscreen':'Enter fullscreen');
  $('expand').querySelector('path').setAttribute('d',fs?'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5':'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5');
};

// The optional underwater soundscape is synthesized locally. Slow,
// independent amplitude envelopes keep the overtones moving.
let sound, enabled=false;
function makeSound() {
  const ctx=new AudioContext();
  const master=ctx.createGain();
  master.gain.value=0;
  master.connect(ctx.destination);
  function swell(target,frequency,amount) {
    const lfo=ctx.createOscillator(), g=ctx.createGain();
    lfo.frequency.value=frequency;
    g.gain.value=amount;
    lfo.connect(g).connect(target);
    lfo.start();
  }
  const noise=ctx.createBuffer(2,ctx.sampleRate*7,ctx.sampleRate);
  for(let k=0;k<2;k++) {
    const data=noise.getChannelData(k);
    for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
  }
  const sea=ctx.createBufferSource(), filter=ctx.createBiquadFilter();
  filter.frequency.value=390;
  filter.Q.value=.42;
  swell(filter.frequency,.061,140);
  sea.buffer=noise;
  sea.loop=true;
  sea.connect(filter).connect(master);
  sea.start();
  [73.42,110,146.83,220.3,277.18,329.63,440].forEach((frequency,i)=>{
    const osc=ctx.createOscillator(), gain=ctx.createGain(), pan=ctx.createStereoPanner();
    osc.frequency.value=frequency;
    const volume=.043/(1+i*.85);
    gain.gain.value=volume;
    pan.pan.value=Math.sin(i*11)*.65;
    swell(gain.gain,.029+.0053*i,volume*.98);
    swell(osc.detune,.056+.02*i,3.);
    osc.connect(gain).connect(pan).connect(master);
    osc.start();
  });
  return {ctx,master};
}
let muteTimer;
$('audio').onclick=async()=>{
  try {
    sound??=makeSound();
    const {ctx,master}=sound;
    enabled=!enabled;
    clearTimeout(muteTimer);
    if(enabled) await ctx.resume();
    master.gain.setTargetAtTime(enabled ? .65 : 0,ctx.currentTime,enabled ? .45 : .07);
    if(!enabled) muteTimer=setTimeout(()=>ctx.suspend(),450);
    $('soundText').textContent=enabled?'Sound on':'Sound off';
    $('audio').setAttribute('aria-pressed',enabled);
  } catch {
    enabled=false;
    notice('Sound is unavailable in this browser.');
  }
};
document.addEventListener('keydown',e=>{
  if(e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
  if(e.key==='Escape') {
    closePanels(true);
    if($('ui').inert) hideUI(false);
    return;
  }
  if(e.target instanceof HTMLInputElement) return;
  if(e.code==='Space' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return;
  switch(e.key.toLowerCase()){
    case ' ': setRunning(!running); break;
    case 'arrowleft': select(sceneIndex-1);break;
    case 'arrowright': select(sceneIndex+1);break;
    case 'f': fullscreen();break;
    case 'm': $('audio').click();break;
    case 'h': hideUI(!$('ui').inert);break;
    default: return;
  }
  e.preventDefault();
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden) {
    cancelAnimationFrame(frame); frame=0; last=0;
  } else request();
});
window.addEventListener('resize',resize);
reduced.addEventListener('change',()=>setRunning(!reduced.matches));

canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(frame);frame=0;});
canvas.addEventListener('webglcontextrestored',()=>{
  render=createRenderer();
  resize();
  request();
});
populate();
resize();
setRunning(running);
syncSettings();
}());
