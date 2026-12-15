// WebGL surfaces are parametrized in units of one bell radius. Y points
// down the screen, and positive Z is toward the viewer.
(function () {
'use strict';

const preamble = `#version 300 es
precision highp float;
precision highp int;
const float TAU = 6.28318530718;
uniform vec2 resolution;
uniform float clock;
float hash(float p) {
  p = fract(p * .1031);
  p *= p + 33.33;
  return fract(p * (p + p));
}
float hash2(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031,.1030,.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x+q.y)*q.z);
}
float sq(float a) {return a*a;}
float saturated(float x) { return clamp(x, 0., 1.); }
`;

const screen = `
out vec2 uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 2. : 0., gl_VertexID == 2 ? 2. : 0.);
  uv = p;
  gl_Position = vec4(2.*p-1., 0., 1.);
}`;

const water = `
in vec2 uv;
out vec4 color;
uniform sampler2D grain;
uniform vec3 seaColor, deepColor;
uniform vec2 eddy;
uniform float stirring;
uniform float current;
float noise(vec2 p) { return texture(grain, p/256.).r; }
float cloud(vec2 p) {
  return .54*noise(p) + .26*noise(p*2.06) + .13*noise(p*4.18) + .07*noise(p*8.32);
}
void main() {
  // Sample the same moving wave field along diverging light shafts.
  float y = 1.-uv.y;
  float x = (uv.x-.53)*min(1.75, resolution.x/resolution.y);
  float t = clock*(.045+.055*current);
  float u = (x+.07*y)/(y+1.07);
  float caustic = cloud(vec2(u*16.-t, t*.6))*.54
                + cloud(vec2(u*32.+t*.6, -t*.8))*.46;
  float shaft = .9*caustic*caustic+.48*pow(caustic,5.);
  float scatter = cloud(vec2(x*3.6-t*.28, y*4.+t*.12));
  float beam = exp(-sq((u-.055)*2.85)-y*3.3);
  float light = (shaft*1.54+.41)*beam*(.8+scatter*.36);
  light += .17*exp(-sq((u+.21)*6.)-y*2.5)*shaft;
  // Small ripples of light in the distance just below the surface.
  vec2 top = vec2(8.*x/(y+.48), 22.*log(y+.17));
  float wave = cloud(top+vec2(t, .9*t)+2.6*cloud(top*.38+vec2(t,-t)));
  light += (.04+.95*pow(saturated(wave*1.43-.21), 3.))*exp(-y*22.-sq(x*2.6));
  vec3 c = mix(deepColor*.2,deepColor, (.72+scatter*.52)*exp(-y*1.4-x*x*1.25));
  c += seaColor * light * (.94-.17*scatter);
  vec2 swirl = (vec2(uv.x,y)-eddy)*resolution/resolution.y;
  c += seaColor*.41*stirring*exp(-dot(swirl,swirl)*85.);
  color = vec4(c,1.);
}`;

// All three surfaces use the same bell, orientation and wake. Their
// attachments stay together as the animal contracts and turns.
const body = `
layout(location=0) in vec2 grid;
uniform vec2 origin;
uniform float radius, roll, pitch, seed, phase, current, power, sway;
uniform vec2 wake;
out vec3 pos;
out vec2 st;
out float id;
float pulse(float p) {
  return pow(.5+.5*sin(p+.33*sin(p)),1.42);
}
vec3 cap(float a, float v) {
  float contraction = pulse(phase-.72*v);
  float angle = v*(1.51+.34*contraction);
  float skirt = v*v*v*v;
  float lobes = .74*cos(16.*a+.28*sin(5.*a+seed))+.26*cos(32.*a+seed);
  float flutes = cos(8.*a+seed+.4*v);
  float r = sin(angle)*(1.04-.148*contraction);
  r *= 1.+.024*flutes*v+.025*lobes*skirt+.009*sin(4.*a+seed)*v;
  float y = -cos(angle)*(.89+.07*contraction)-.105*contraction
          + skirt*(.048*lobes+.032*sin(5.*a+phase)+.015*cos(46.*a+2.*v+seed));
  return vec3(cos(a)*r,y,sin(a)*r);
}
vec2 project(vec3 p) {
  vec2 xy = vec2(p.x, p.y*sqrt(1.-pitch*pitch)-p.z*pitch);
  float a = roll;
  return origin + radius*mat2(cos(a),sin(a),-sin(a),cos(a))*xy;
}
void place(vec2 p) {
  gl_Position = vec4(p/resolution * vec2(2.,-2.) + vec2(-1.,1.), 0.,1.);
}
// A delayed travelling wave superimposed on the animal's course. The
// free ends turn more slowly than the bell and respond to the local flow.
vec3 downstream(float d, float offset) {
  float t = clock + seed*9.;
  float free = 1.-exp(-d*.88);
  float bend = .24+.76*current;
  float wind = free*(.35*sin(d*1.75-t*.51+seed) + .091*sin(d*3.05+t*.43));
  float trail = (.057*sway*d*d+wind)*bend;
  trail += free*.123*sin(t*.53-d*2.58+offset);
  vec3 p = vec3(trail, d, free*.28*cos(d*2.-t*.4+offset));
  p.y += .065*free*sin(d*2.8-phase);
  p.xy += wake*free*min(1.,d*.61);
  return p;
}
`;

const bell = body + `
void main() {
  id = 0.;
  st = grid;
  pos = cap(grid.x*TAU,grid.y);
  place(project(pos));
}`;

const tissue = `
in vec3 pos;
in vec2 st;
in float id;
out vec4 color;
uniform vec3 ice, iris, edge;
uniform float phase, seed, power, pitch;
uniform sampler2D grain;
float noise(vec2 p) { return texture(grain,p/256.).r; }
float fbm(vec2 p) {
  return noise(p)*.5+noise(p*2.05)*.26+noise(p*4.3)*.16+noise(p*8.5)*.08;
}
float band(float x, float w) {
  return 1.-smoothstep(0., w+fwidth(x)*.55, abs(x));
}
vec3 facing() {
  vec3 normal = normalize(cross(dFdx(pos),dFdy(pos)));
  vec3 eye = vec3(0.,pitch,sqrt(1.-pitch*pitch));
  return dot(normal,eye)<0. ? -normal : normal;
}
`;

const membrane = tissue + `
float flecks(vec2 p, float size, float chance) {
  vec2 cell = floor(p);
  float rnd = hash2(cell+seed);
  vec2 center = .18+.64*vec2(hash2(cell+.6),hash2(cell+12.4));
  float dist = length(fract(p)-center);
  return step(chance,rnd)*band(dist,size*(.32+.68*rnd));
}
void main() {
  float v=st.y, a=st.x*TAU;
  vec3 n = facing();
  vec3 eye = vec3(0.,pitch,sqrt(1.-pitch*pitch));
  float fresnel = 1.-abs(dot(n,eye));
  float rim = pow(fresnel,3.1);
  float side = smoothstep(-.28,.08,pos.z-.23*pos.y);
  float r = length(pos.xz);
  vec2 q = vec2(8.*st.x,v);
  float marbling = fbm(pos.xy*8.+pos.z*5.+seed);
  float detail = fbm(vec2(q.x*6.,v*10.)+vec2(marbling,seed));
  float cells = noise(vec2(q.x*27.,v*90.)+seed);
  float random = hash2(gl_FragCoord.xy);
  // Iridescence is stronger at grazing angles and in the skirt.
  float ir = .5+.5*cos(a*3.+seed-2.*v+marbling*3.);
  vec3 shell = mix(ice,iris,saturated(ir*.62+v*.35-.13));
  vec3 outer = mix(ice,edge,smoothstep(.3,1.,v)*.79);
  vec3 c = shell*(.084+.21*marbling+.11*detail+.21*rim);
  c += outer*(.26*rim+.11*pow(fresnel,1.4));
  c += ice*(.075+.54*rim)*(.72-v*.5);
  float shine = max(0., dot(n,normalize(vec3(-.36,-.84,.47))));
  c += ice*(.135*pow(shine,6.)+.26*pow(shine,44.))*(.36+marbling);
  // Sixteen main radial canals fork into a lacework of smaller veins.
  float s = q.x*2.+.07*sin(v*6.+a*3.+seed)+.052*sin(13.*v+a*5.)+.04*(detail-.5);
  float d = abs(fract(s+.5)-.5);
  float branch = smoothstep(.28,.86,v+.12*sin(floor(s+.5)*2.+seed));
  float canal = band(d,.029)+.4*band(d,.096);
  float forks = band(d-.39*branch,.018)*branch;
  float veins = band(fract(s*4.+.14*sin(v*20.+a*8.))-.5,.034);
  float fan = (canal*.35+.3*forks+.12*veins)*smoothstep(.06,.48,v);
  float folds = .5+.5*cos(16.*a+.26*sin(a*5.)+.4*sin(v*6.));
  c += shell*(.08*folds+fan)*(.53+marbling)*(.31+.83*v);
  // Frilled, bright, slightly irregular bell margin.
  float lace = v+.007*sin(a*32.+v*15.)+.006*sin(a*77.-v*9.);
  float line = band(v-1.,.014)+.7*band(lace-.974,.008)+.43*band(lace-.93,.006);
  float fringe = (.35+.65*sq(sin(66.*a+.43*sin(a*17.))))*smoothstep(.87,1.,v);
  c += outer*(line*.62+fringe*.44+.22*pow(v,7.));
  c += mix(ice,vec3(1.),.47)*line*(.15+.36*cells);
  float spots = flecks(q*vec2(11.,21.),.23,.72)*smoothstep(.14,.58,v)
             + flecks(q*vec2(24.,52.),.19,.63)*.52*smoothstep(.1,.5,v)
             + flecks(q*vec2(39.,20.),.22,.46)*smoothstep(.79,.98,v);
  c += mix(shell,vec3(1.),.6)*spots*(.54+.63*ir);
  c *= .61+.27*marbling+.27*detail+.14*cells+.09*random;
  c *= mix(.44,.9,side);
  // The back wall remains visible through the translucent front.
  color = vec4(c*power,(.15+.24*side+.3*rim+.17*v)*power);
}`;

const ribbons = body + `
void main() {
  id = float(gl_InstanceID);
  st = grid;
  float b = seed+id*17.3;
  float v=grid.y, u=grid.x*2.-1.;
  float t=clock*.79+b;
  float a=id*1.5708+seed;
  float length = 1.85+1.01*hash(b+.06);
  float d=v*length;
  float twist = d*(4.8+hash(b)*3.)+a+sin(4.*d-t)*.68+.65*sin(t*.53);
  float gap = .13+.13*sin(d*2.+a+t*.65)+.12*sin(v*3.14);
  vec3 center = vec3(cos(a+d*.96)*gap,-.36,sin(a+d*.96)*gap);
  center += downstream(d,b);
  center.x += .13*sin(d*4.+a+t*.46)*smoothstep(.0,.58,d);
  // A pleated ribbon has excess edge length. Increasing the amplitude
  // at either edge produces two independent undulating ruffles.
  float taper = pow(1.002-v,.62);
  float width = (.143+.041*sin(9.*d+t)+.028*sin(v*5.+b))*taper;
  float ruffle = sin(34.*d+t*1.8+u*2.8+1.27*sin(d*7.+a))+
      .51*sin(73.*d-t-u*4.)+.26*sin(133.*d+b+u*5.);
  float fold = ruffle*(.085+.92*u*u)*taper;
  vec3 across = vec3(cos(twist),0.,sin(twist));
  vec3 normal = vec3(-across.z,0.,across.x);
  pos = center+u*width*across+.062*fold*normal;
  pos.y += .031*fold;
  place(project(pos));
}`;

const lace = tissue + `
void main() {
  float v=st.y, u=abs(st.x*2.-1.);
  vec3 n=facing();
  float f = 1.-abs(dot(n,vec3(0.,pitch,sqrt(1.-pitch*pitch))));
  float ribs = sq(sin(24.*st.x+pos.y*5.+id));
  float light = pow(max(dot(n,normalize(vec3(.4,-.6,.6))),0.),4.);
  float detail = fbm(vec2(st.x*11.,st.y*48.)+id);
  vec3 silk = mix(ice,iris,.48+.4*sin(v*10.+id*4.+seed));
  silk = mix(silk,edge,.56*u*u);
  float rim = smoothstep(.74,1.,u);
  float shine = .18+.19*ribs+.48*pow(f,2.)+.48*light+.19*detail+.61*rim;
  vec3 c = silk*shine+(.15*rim+.055*light)*vec3(.8,.9,1.);
  float intensity = power*(.8+.26*pos.z)*(.43+.75*detail)*(1.08-.43*v);
  color = vec4(c*intensity,.39*intensity);
}`;

// Thin filaments are screen-aligned triangle strips, so their edges
// stay antialiased even when they are narrower than a physical pixel.
const strands = body + `
out float opacity;
uniform float strands;
vec3 filament(float k, float a, float v) {
  float h = hash(k+2.);
  float d = (.7+3.28*h)*v;
  float t = clock + seed;
  float curl = .064*sin(6.*d-t+k)+.035*sin(9.*d-t*1.4+a)+.116*sin(d*3.36+t+k);
  vec3 start = cap(a,1.);
  vec3 p = start*vec3(1.-.44*smoothstep(0.,2.4,d),1.,1.);
  p += downstream(d,k);
  p.x += (.06+.94*current)*smoothstep(0.,.51,d)*curl + .15*d*(hash(k+4.)-.45);
  p.y += .085*sin(d*4.+t+k)*min(1.,d);
  return p;
}
void main() {
  st=grid;
  id=float(gl_InstanceID);
  float k=seed+id*13.1;
  float a = TAU*(id+.34*hash(k))/strands;
  float v=grid.y;
  pos=filament(k,a,v);
  vec2 p=project(pos);
  vec2 tangent=project(filament(k,a,v+.005))-p;
  vec2 normal=normalize(vec2(tangent.y,-tangent.x));
  float weight = (.0024+.0065*pow(hash(k+.68),3.))*(1.-.84*v);
  float r = radius*weight;
  opacity = min(1., r*1.65) * (.52+.48*hash(k+1.));
  place(p+normal*(grid.x*2.-1.)*(.83+r));
}`;
const thread = tissue + `
in float opacity;
void main() {
  float d = abs(st.x*2.-1.);
  float m = .5+.5*sin(id*41.+st.y*9.+seed);
  float bead = pow(.5+.5*sin(st.y*320.+id*5.),6.);
  float shine = (.58+.52*sq(m))*(1.-.64*st.y)+.22*bead;
  vec3 c = mix(ice,iris,m);
  c=mix(c,edge,.54*hash(id+seed));
  float alpha = (1.-smoothstep(.07,.99,d))*opacity*power*(1.-smoothstep(.83,1.,st.y));
  color=vec4(c*shine*alpha,.23*alpha);
}`;

const motes = `
out float brightness, softness;
uniform float current;
uniform vec2 eddy;
uniform float stirring;
void main() {
  float index = float(gl_VertexID);
  float size = hash(index*9.36+2.);
  float depth = hash(index*4.787+11.);
  float t = clock*.036;
  float x = hash(index*17.73+.87);
  float y = hash(index*33.4+3.38);
  x += (.009+.038*depth)*current*sin(t*4.+23.*y+depth)+.05*current*t*(.6+x);
  y -= (.08+depth*.46)*t+.009*cos(t*5.+x*18.);
  vec2 p = (fract(vec2(x,y))*1.08-.04)*resolution;
  vec2 dist = p-eddy;
  p += vec2(-dist.y,dist.x)*stirring*exp(-dot(dist,dist)/sq(.16*resolution.y))*depth;
  gl_Position=vec4(p/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  float near = pow(depth,14.);
  gl_PointSize = max(1.5, (.0015+.004*size*size+.014*near*size)*resolution.y);
  brightness = (.13+.87*pow(size,3.))*(.46+.48*sq(sin(t*6.+x*57.+index)))*(.42+.58*depth);
  softness = .3+.64*near;
}`;
const sparks = `
in float brightness, softness;
out vec4 color;
uniform vec3 ice;
void main() {
  float r=length(gl_PointCoord-.5);
  float val=brightness*exp(-r*r*mix(44.,18.,softness));
  val+=brightness*.16*exp(-r*r*12.);
  color=vec4(mix(ice,vec3(1.),.45)*val*(1.-.76*softness),0.);
}`;

const blur = `
in vec2 uv;
uniform sampler2D source;
uniform vec2 stepSize;
out vec4 color;
void main() {
  color = .227027*texture(source,uv);
  color += .316216*(texture(source,uv+1.384615*stepSize)+texture(source,uv-1.384615*stepSize));
  color += .070270*(texture(source,uv+3.230769*stepSize)+texture(source,uv-3.230769*stepSize));
}`;
const composite = `
in vec2 uv;
uniform sampler2D sharp, haze, aura;
uniform float glow;
out vec4 color;
void main(){
  vec3 base=texture(sharp,uv).rgb;
  vec3 bloom=texture(haze,uv).rgb;
  vec3 cloud=texture(aura,uv).rgb;
  vec3 c=base+glow*(.68*bloom*sqrt(bloom)+.76*cloud);
  c = c*(1.+.14*glow)/(1.+.38*c);
  float vignette=1.-.36*dot(uv-.5,uv-.5)*1.7;
  c*=vignette;
  c+=.014*(hash2(gl_FragCoord.xy)-.5);
  color=vec4(c,1.);
}`;

function renderer(gl) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.disable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  function shader(type, source) {
    const s=gl.createShader(type);
    gl.shaderSource(s, preamble+source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vertex, fragment) {
    const prog=gl.createProgram();
    const vs=shader(gl.VERTEX_SHADER,vertex), fs=shader(gl.FRAGMENT_SHADER,fragment);
    gl.attachShader(prog,vs);
    gl.attachShader(prog,fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    const loc = {};
    for (let i=0; i<gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS); i++) {
      const {name}=gl.getActiveUniform(prog,i);
      loc[name]=gl.getUniformLocation(prog,name);
    }
    return function use(values) {
      gl.useProgram(prog);
      let unit=0;
      for (const key in loc) {
        const v=values[key], l=loc[key];
        if (typeof v==='number') gl.uniform1f(l,v);
        else if (v instanceof WebGLTexture) {
          gl.activeTexture(gl.TEXTURE0+unit);
          gl.bindTexture(gl.TEXTURE_2D,v);
          gl.uniform1i(l,unit++);
        } else if (v.length===2) gl.uniform2fv(l,v);
        else gl.uniform3fv(l,v);
      }
    };
  }
  const ocean=program(screen,water), dome=program(bell,membrane);
  const arms=program(ribbons,lace), hairs=program(strands,thread);
  const specks=program(motes,sparks), soften=program(screen,blur);
  const finish=program(screen,composite);

  function texture(repeat=false) {
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap);
    return tex;
  }
  const grain=texture(true);
  let rand=3253;
  const noise = Uint8Array.from({length:65536},()=> (rand=rand*16807%2147483647)&255);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,noise);

  function surface(columns, rows) {
    const vertices=[];
    for (let y=0;y<rows;y++) {
      if (y>0) vertices.push(1,y/rows,0,y/rows);
      for (let x=0;x<=columns;x++) vertices.push(x/columns,y/rows,x/columns,(y+1)/rows);
    }
    const buffer=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    return (instances=1)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,vertices.length/2,instances);
    };
  }
  const meshes = [[96,20,5,72,44],[192,36,9,144,78],[352,54,17,276,120]].map(
    ([cols,rows,u,v,h])=>({bell:surface(cols,rows), arms:surface(u,v), hairs:surface(1,h)})
  );
  function target() {
    return {tex:texture(),fbo:gl.createFramebuffer(),width:0,height:0};
  }
  const full=target(), half=target(), glowX=target(), glowY=target(), diffuse=target(), wide=target();
  function resize(target,w,h) {
    if (target.width===w && target.height===h) return;
    target.width=w; target.height=h;
    gl.bindTexture(gl.TEXTURE_2D,target.tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.tex,0);
  }
  function bind(target) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,target?.fbo || null);
    gl.viewport(0,0,target?.width || full.width,target?.height || full.height);
  }
  function quad() { gl.drawArrays(gl.TRIANGLES,0,3); }
  function smooth(dst,source,x,y) {
    bind(dst);
    soften({source:source.tex,stepSize:[x/dst.width,y/dst.height]});
    quad();
  }

  return function draw(state) {
    const {width:w,height:h,scene,jellies,clock,settings,flow}=state;
    resize(full,w,h);
    resize(half,Math.ceil(w/2),Math.ceil(h/2));
    resize(glowX,Math.ceil(w/4),Math.ceil(h/4));
    resize(glowY,glowX.width,glowX.height);
    resize(diffuse,Math.ceil(w/14),Math.ceil(h/14));
    resize(wide,diffuse.width,diffuse.height);
    const common={resolution:[w,h],clock,grain,current:settings.current/50};
    bind(half);
    ocean({...common,seaColor:scene.sea,deepColor:scene.deep,
      eddy:[flow.x,flow.y],stirring:flow.strength});
    quad();
    gl.enable(gl.BLEND);
    function jelly(animal) {
      const {radius,mix}=animal;
      const level=radius>h*.135?2:radius>h*.068?1:0;
      const mesh=meshes[level], strands=[18,32,52][level];
      const props={...common,...animal,strands,
        ice:scene.ice.map((c,i)=>c*(1-mix)+scene.iris[i]*mix),
        iris:scene.iris.map((c,i)=>c*(1-mix)+scene.edge[i]*mix),edge:scene.edge};
      hairs(props);
      mesh.hairs(strands);
      arms(props);
      mesh.arms(4);
      dome(props);
      mesh.bell();
    }
    for (const a of jellies) if(a.far) jelly(a);
    gl.disable(gl.BLEND);
    smooth(glowX,half,.31,0);
    smooth(full,glowX,0,1.5);
    gl.enable(gl.BLEND);
    for (const a of jellies) if(!a.far) jelly(a);
    if(settings.dust) {
      specks({...common,ice:scene.ice,eddy:[flow.x*w,flow.y*h],stirring:flow.strength});
      gl.drawArrays(gl.POINTS,0,Math.round(1550*w/h));
    }
    gl.disable(gl.BLEND);
    smooth(half,full,.35,.35);
    smooth(glowX,half,1,0);
    smooth(glowY,glowX,0,1);
    smooth(diffuse,glowY,1.45,0);
    smooth(wide,diffuse,0,1.45);
    bind(null);
    finish({sharp:full.tex,haze:glowY.tex,aura:wide.tex,glow:settings.light*.013});
    quad();
  };
}

window.createOcean=renderer;
}());
