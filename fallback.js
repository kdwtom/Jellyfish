// Lower-cost renderer for browsers with WebGL 2 disabled. It uses the
// same animated poses, palettes, and user controls as the 3D scene.
(function(){
'use strict';
const {sin,cos,PI}=Math;
const rgba=(rgb,alpha)=>'rgba('+rgb.map(v=>Math.round(v*255)).join(',')+','+alpha+')';
const mix=(a,b,u)=>a.map((c,i)=>c*(1-u)+b[i]*u);
const white=[1,1,1];
function rand(i) {
  const n=sin(i*32.76)*4278.19;
  return n-Math.floor(n);
}
window.createFlatOcean=function(canvas) {
  const ctx=canvas.getContext('2d',{alpha:false});

  function glow(x,y,r,rgb,opacity) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,rgba(rgb,opacity));
    g.addColorStop(.45,rgba(rgb,.41*opacity));
    g.addColorStop(1,rgba(rgb,0));
    ctx.fillStyle=g;
    ctx.fillRect(x-r,y-r,2*r,2*r);
  }

  function swim(a,scene,t,settings) {
    const {origin,radius,phase,seed,pitch,far}=a;
    const ice=mix(scene.ice,scene.iris,a.mix);
    const tint=mix(scene.iris,scene.edge,a.mix);
    const glint=mix(ice,white,.56);
    const contract=(.5+.5*sin(phase-.55))**1.65;
    const rx=1.04-.18*contract, ry=.87+.16*contract;
    const count=far?10:28;
    ctx.save();
    ctx.translate(...origin);
    ctx.rotate(a.roll);
    ctx.scale(radius,radius);
    ctx.globalAlpha=a.power;
    ctx.globalCompositeOperation='lighter';
    glow(0,-.27,1.87,ice,settings.light*.0033);
    glow(.08,.22,1.38,tint,settings.light*.0031);
    for(let j=0;j<count+4;j++){
      const b=seed+j*2.71;
      const inner=j>=count;
      const steps=far?18:inner?96:54;
      const length=inner ? 1.7+rand(b)*1.2 : .72+rand(b)*3;
      const x=inner?.25*cos(b):rx*cos(j*2*PI/count);
      const y=inner?-.27:pitch*sin(j*2*PI/count);
      const color=inner ? mix(ice,tint,.64) : mix(ice,scene.edge,rand(j));
      const fade=ctx.createLinearGradient(0,y,0,length+y);
      fade.addColorStop(0,rgba(color,inner?.28:.58));
      fade.addColorStop(.64,rgba(color,inner?.19:.24));
      fade.addColorStop(1,rgba(color,0));
      ctx.beginPath();
      for(let i=0;i<=(inner?2:1)*steps;i++){
        const v=1-Math.abs(i/steps-1), d=v*length;
        const drift=(1-Math.exp(-d))*settings.current/50;
        const s=sin(2*d-t*.53+seed*4.);
        let u=x*(1-.5*v)+drift*(.42*s+.15*sin(4*d+b-t*.74)+.052*d*d*a.sway);
        u+=a.wake[0]*v+.13*sin(d*3.3+b+t*.54)*v;
        if(inner) u+=(i>steps?1:-1)*(.13+.06*sin(43*d+b+t)+.03*cos(95*d+b))*(1-v);
        ctx.lineTo(u,y+d+.055*sin(3*d-phase)*v+a.wake[1]*v);
      }
      ctx.strokeStyle=fade;
      ctx.lineWidth=inner?.012:.004+rand(j)*.009;
      if(inner){ctx.fillStyle=fade;ctx.fill();}
      ctx.stroke();
    }

    ctx.scale(rx,ry);
    function margin(back) {
      for(let i=0;i<=100;i++){
        const v=PI*i/100;
        const y=(back?1:-1)*pitch*sin(v)+.039*cos(16*v)+.018*sin(33*v+seed+t);
        ctx.lineTo(cos(v),y);
      }
    }
    ctx.beginPath();
    ctx.ellipse(0,0,1,1,0,PI,2*PI);
    margin(true);
    ctx.closePath();
    const shell=ctx.createLinearGradient(0,-1,0,.24);
    shell.addColorStop(0,rgba(glint,.68));
    shell.addColorStop(.38,rgba(ice,.34));
    shell.addColorStop(.8,rgba(tint,.36));
    shell.addColorStop(1,rgba(scene.edge,.2));
    ctx.fillStyle=shell;
    ctx.fill();
    ctx.strokeStyle=rgba(glint,.77);
    ctx.lineWidth=.011;
    ctx.stroke();
    ctx.save();
    ctx.clip();
    for(let i=0;i<28;i++){
      const v=i*PI/27, x=cos(v);
      ctx.beginPath();
      ctx.moveTo(0,-1);
      ctx.bezierCurveTo(.31*x,-.94,1.03*x,-.69,x,-pitch*sin(v));
      ctx.strokeStyle=rgba(glint,.15+.08*cos(i*3));
      ctx.lineWidth=i%3===0?.011:.004;
      ctx.stroke();
    }
    if(!far) {
      ctx.fillStyle=rgba(glint,.56);
      for(let j=0;j<580;j++){
        const x=rand(j+seed)*2-1, y=1.24*rand(j+22.1)-1;
        const s=.003+.013*rand(j+17)**3;
        ctx.fillRect(x,y,s,s);
      }
    }
    ctx.restore();
    ctx.beginPath();
    margin(false);
    ctx.lineWidth=.024;
    ctx.strokeStyle=rgba(white,.82);
    ctx.stroke();
    ctx.restore();
  }
  return ({width:w,height:h,scene,clock,jellies,settings})=>{
    ctx.fillStyle=rgba(scene.deep.map(c=>c*.24),1);
    ctx.fillRect(0,0,w,h);
    glow(w*.51,h*.13,Math.max(w*.65,h),scene.deep,.96);
    glow(w*.55,0,h*.84,scene.sea,.79);
    const shaft=ctx.createLinearGradient(0,0,0,h*.76);
    shaft.addColorStop(0,rgba(scene.ice,.051));
    shaft.addColorStop(1,rgba(scene.ice,0));
    ctx.fillStyle=shaft;
    for(let i=0;i<25;i++){
      const u=.53+.18*sin(i*4+clock*.046);
      ctx.beginPath();
      ctx.moveTo(u*w,0);
      ctx.lineTo((u+.032)*w,0);
      ctx.lineTo((u*1.7-.35)*w,h*.76);
      ctx.lineTo((u*1.7-.45)*w,h*.76);
      ctx.fill();
    }
    for(const a of jellies) swim(a,scene,clock,settings);
    if(settings.dust){
      ctx.fillStyle=rgba(mix(scene.ice,white,.47),.75);
      for(let i=0;i<1150;i++){
        const x=rand(i)*w+sin(i+clock*.15)*w*.02;
        const y=(1-(rand(i+12.5)+clock*.005*(.31+rand(i)))%1)*h;
        const r=.0007*h*(1+rand(i+13)**4*3.1);
        ctx.globalAlpha=.52+.38*sin(clock*.4+i);
        ctx.fillRect(x,y,r,r);
      }
      ctx.globalAlpha=1;
    }
  };
};
}());
