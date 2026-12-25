// States: 0 tree, 1 scatter, 2 heart. Everything morphs on the GPU.
const common = /* glsl */ `
uniform float uTime, uRot, uHeartRot, uP, uStagger;
uniform int uFrom, uTo, uBurst;
vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }
float ease(float p, float lag){
  p = clamp(p*(1.+uStagger) - lag*uStagger, 0., 1.);
  return uBurst==1 ? 1.-pow(1.-p, 4.) : (p<.5 ? 4.*p*p*p : 1.-pow(-2.*p+2., 3.)*.5);
}
vec3 drift(vec3 p, float s){
  return rotY(p + .28*vec3(sin(uTime*.5+s*40.), cos(uTime*.4+s*70.), sin(uTime*.3+s*90.)), uRot*.35);
}
`;

export const dustVert = /* glsl */ `
${common}
attribute vec3 aTree, aScatter, aHeart, aCol, aHeartCol;
attribute vec4 aInfo; // seed, size, kind (0 sparkle, 1 garland, 2 star, 3 ambient), garland position
uniform float uBeat, uScale, uNote;
#ifdef STREAK
attribute float aEnd;
uniform float uPLag, uBeatLag;
#endif
varying vec3 vCol; varying float vA;
vec3 at(int s, float beat){
  if(s==0) return rotY(aTree, uRot);
  if(s==1) return drift(aScatter, aInfo.x);
  vec3 h = aHeart; h.xy *= 1.+beat*.1; h.z *= 1.+beat*.25;
  h += .035*vec3(sin(uTime*1.7+aInfo.x*60.), cos(uTime*1.4+aInfo.x*80.), 0.);
  return rotY(h, uHeartRot) + vec3(0., 5.9, 0.);
}
vec3 place(float p, float beat, out float e){
  e = ease(p, aInfo.x);
  vec3 q = mix(at(uFrom, beat), at(uTo, beat), e);
  if(uBurst==0) q = rotY(q, sin(e*3.14159)*(uTo==0 ? 1.5 : .7));
  return q;
}
float w(int s, float e){ return (uFrom==s ? 1.-e : 0.) + (uTo==s ? e : 0.); }
void main(){
  float e; vec3 p = place(uP, uBeat, e);
  float tree = w(0,e), heart = w(2,e), sc = w(1,e), k = aInfo.z;
  float tw = .55 + .45*sin(uTime*(1.5+aInfo.x*4.) + aInfo.x*300.);
  float run = k==1. ? .45 + 1.9*pow(.5+.5*sin(aInfo.w*26. - uTime*2.2), 10.) : 1.;
  float starry = k==2. ? 1.+uNote*.7 : 1.;
  vCol = aCol*tree*run*starry + mix(vec3(.72,.95,.92), aCol, .25)*sc*(.55+.8*tw) + aHeartCol*heart*(.8+.55*tw+uBeat*.8);
  float vis = k==0. ? mix(1., tw*1.3, .75) : (k==3. ? .4+.6*tw : 1.);
  vA = tree*vis + sc*.9 + heart;
  float size = aInfo.y * (tree + sc*(1.15 + step(.965, fract(aInfo.x*37.))*2.2) + heart*(k==3. ? .8 : 1.02));
  if(k==1.) size *= mix(1., .62, tree);
#ifdef STREAK
  float e2; vec3 q = place(uPLag, uBeatLag, e2);
  float len = length(p-q);
  vA = clamp((len-.03)*3., 0., 1.) * (.2+.3*heart) * (1.-aEnd);
  p = mix(p, p+(q-p)*min(1., .75/max(len,.001)), aEnd);
#endif
  vec4 mv = viewMatrix*vec4(p,1.);
  float d = -mv.z;
  vA *= smoothstep(1.5, 4., d);
#ifndef STREAK
  gl_PointSize = clamp(size*uScale/d, 1.4, 44.);
#endif
  gl_Position = projectionMatrix*mv;
}`;

export const dustFrag = /* glsl */ `
varying vec3 vCol; varying float vA;
void main(){
#ifdef STREAK
  gl_FragColor = vec4(vCol*vA, 1.);
#else
  float r = length(gl_PointCoord-.5)*2.;
  if(r>1.) discard;
  float a = smoothstep(1., .0, r); a = a*a*.75 + smoothstep(.55,.3,r)*.75;
  gl_FragColor = vec4(vCol*vA*a, 1.);
#endif
}`;

// Gifts, baubles, cones, cubes and pine needles share one instanced shader.
export const propVert = /* glsl */ `
${common}
attribute float aPart;
attribute vec3 iTree, iScatter, iColA, iColB, iScale;
attribute vec4 iQuat, iSpin; // iSpin: axis, speed
attribute float iSeed;
uniform float uGrow, uClear;
varying vec3 vN, vCol, vV; varying float vGloss, vH;
vec3 qrot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v)+q.w*v); }
vec3 arot(vec3 k, float a, vec3 v){ float c=cos(a); return v*c + cross(k,v)*sin(a) + k*dot(k,v)*(1.-c); }
void main(){
  vec3 N = normal, L = position*iScale, c;
#ifdef NEEDLE
  // uGrow 0..1 sweeps bottom to top as the tree regrows.
  float g = clamp(uGrow*2.2 - iTree.y*.12 - iSeed*.15, 0., 1.); g = g*g*(3.-2.*g);
  float sway = sin(uTime*1.1 + iTree.y*.8 + iSeed*6.)*.02;
  vec3 tw = vec3(iTree.x, 0., iTree.z);
  c = rotY(iTree - tw*(1.-g)*.7, uRot + sway - (1.-g)*1.2);
  L = rotY(qrot(iQuat, L*g), uRot + sway);
  N = rotY(normalize(qrot(iQuat, N/max(iScale,vec3(.001)))), uRot);
#else
  int a = uFrom==0 ? 0 : 1, b = uTo==0 ? 0 : 1;
  float lag = uBurst==1 ? iSeed : clamp(iTree.y*.1, 0., 1.)*.7 + iSeed*.3;
  float e = a==b ? 1. : ease(uP, lag);
  float tree = (a==0 ? 1.-e : 0.) + (b==0 ? e : 0.);
  if(a==b) tree = float(1-a);
  vec3 pt = rotY(iTree, uRot), ps = drift(iScatter, iSeed);
  c = mix(ps, pt, tree);
  float ang = (1.-tree)*(iSeed*6.28 + uTime*iSpin.w);
  float big = smoothstep(.6, 1.2, iScale.x);
  L *= mix(mix(1.2, .55, big), 1., tree);
  L = rotY(arot(iSpin.xyz, ang, qrot(iQuat, L)), uRot);
  N = rotY(arot(iSpin.xyz, ang, qrot(iQuat, N)), uRot);
  if(uBurst==0 && a!=b) c = rotY(c, sin(e*3.14159)*.9);
#endif
  vec4 mv = viewMatrix*vec4(c,1.);
  L *= smoothstep(4., 9., -mv.z);
  L *= 1.-uClear*.6*smoothstep(6.5, 3.5, length(mv.xy/(-mv.z)*22.))*smoothstep(-2., 1., c.z); // keep the heart readable
  vec4 wp = vec4(c+L, 1.);
  vN = normalize(N); vV = normalize(cameraPosition-wp.xyz);
  vCol = mix(iColA, iColB, aPart);
  vH = wp.y;
#ifdef NEEDLE
  vCol *= .35 + .9*smoothstep(-.5, .5, position.y);
#endif
  vGloss = GLOSS;
  gl_Position = projectionMatrix*viewMatrix*wp;
}`;

export const propFrag = /* glsl */ `
varying vec3 vN, vCol, vV; varying float vGloss, vH;
uniform float uWarm;
void main(){
  vec3 n = normalize(vN), v = normalize(vV);
  float key = max(dot(n, normalize(vec3(-.45,.75,.7))), 0.);
  float fill = max(dot(n, normalize(vec3(.8,.1,.5))), 0.);
  float rim = pow(1.-max(dot(n,v),0.), 3.);
  vec3 light = vec3(.30,.27,.38) + vec3(1.,.88,.74)*key*.95 + vec3(.55,.35,.75)*fill*.35;
  light += vec3(1.,.4,.2)*uWarm*.22*max(-n.z*.5+.5, 0.);
#ifdef NEEDLE
  light = vec3(.42,.5,.62) + vec3(.75,.85,.95)*key*1.1;
#endif
  vec3 col = vCol*light + vCol*rim*.35;
  vec3 h = normalize(normalize(vec3(-.45,.75,.7))+v);
  col += vec3(1.,.85,.7)*pow(max(dot(n,h),0.), 48.)*vGloss;
  gl_FragColor = vec4(col, 1.);
}`;

export const snowVert = /* glsl */ `
attribute vec4 aS; // seed, size, speed, tint
uniform float uTime, uScale;
varying float vA, vTint;
void main(){
  vec3 p = position;
  p.y = mod(p.y - uTime*aS.z, 26.) - 7.;
  p.x += sin(uTime*.5+aS.x*50.)*.6; p.z += cos(uTime*.4+aS.x*70.)*.5;
  vec4 mv = viewMatrix*vec4(p,1.); float d = -mv.z;
  vA = smoothstep(2.,5.,d)*smoothstep(-7.,-4.,p.y)*(.5+.5*sin(uTime*.8+aS.x*90.)*.5+.2);
  vTint = aS.w;
  gl_PointSize = clamp(aS.y*uScale/d, 1.4, 60.);
  gl_Position = projectionMatrix*mv;
}`;
export const snowFrag = /* glsl */ `
varying float vA, vTint;
void main(){
  vec2 q = gl_PointCoord-.5; q.x *= 1.25;
  float r = length(q)*2.;
  float a = smoothstep(1.,.25,r)*vA;
  gl_FragColor = vec4(mix(vec3(.62,.42,.27), vec3(.5,.62,.6), vTint)*a*.8, 1.);
}`;

export const glowVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
export const glowFrag = /* glsl */ `
varying vec2 vUv; uniform vec3 uColor; uniform float uPow;
void main(){ float r=clamp(1.-length(vUv-.5)*2.,0.,1.); gl_FragColor=vec4(uColor*pow(r,uPow),1.); }`;
// Night sky with aurora curtains: a bright lower hem, and rays that fade upward from green to violet.
export const skyVert = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`;
export const skyFrag = /* glsl */ `
varying vec2 vUv; uniform float uTime, uAspect, uAurora; uniform vec2 uShift;
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float noise(float x){ float i=floor(x), f=fract(x); f=f*f*(3.-2.*f); return mix(hash(i), hash(i+1.), f); }
vec3 curtain(vec2 p, float id, float base, float amp, float freq, float reach){
  float t = uTime, x = p.x;
  float hem = base + amp*sin(x*freq + id*2.1 + t*.11) + amp*.45*sin(x*freq*2.3 - id*1.7 - t*.17) + .012*sin(x*11. + t*.5 + id);
  float d = p.y - hem;
  // Rays: slow broad folds times fine streaks, both sliding along the curtain.
  float folds = noise(x*3.2 + id*17. + t*.12);
  float rays = .35*noise(x*26. + id*31. - t*.35) + .65*noise(x*70. + id*53. + t*.5);
  float ray = smoothstep(.3, .85, rays);
  float len = reach*(.12 + .75*folds*folds + 1.5*ray*folds);
  float up = max(d, 0.);
  float body = exp(-up/len*2.2)*smoothstep(-.016, .006, d);
  float line = exp(-abs(d)*130.) + .16*exp(-abs(d)*34.);
  float along = smoothstep(.2, .8, noise(x*1.9 + id*9. - t*.07))*.93 + .07;
  vec3 col = mix(vec3(.02,.80,.42), vec3(.02,.24,.62), smoothstep(.05, .6, up/len));
  col = mix(col, vec3(.17,.05,.66), smoothstep(.4, 1.2, up/len));
  return (col*body*(.06 + 1.25*ray) + vec3(.03,.80,.45)*line*(.22 + .6*ray))*along;
}
void main(){
  vec2 p = vec2((vUv.x-.5)*max(uAspect, .95), vUv.y - .05*smoothstep(1.1, .6, uAspect)) + uShift;
  vec3 c = mix(vec3(.0012,.0018,.0045), vec3(.0016,.0045,.0105), smoothstep(0., .9, p.y));
  vec3 a = curtain(p, 1., .70, .095, 3.6, .24);
  a += curtain(p, 2., .78, .080, 4.6, .20)*.8;
  a += curtain(p, 3., .58, .050, 3.0, .16)*.45;
  a += vec3(.001,.009,.010)*exp(-pow((p.y-.74)*4., 2.));   // light spilled into the air
  gl_FragColor = vec4(c + a*uAurora, 1.);
}`;

export const meteorFrag = /* glsl */ `
varying vec2 vUv; uniform vec3 uColor; uniform float uA;
void main(){
  float x=vUv.x, y=abs(vUv.y-.5)*2.;
  float tail=pow(x,3.)*smoothstep(x*.5+.03,0.,y);
  float head=smoothstep(1.,0.,length(vec2((x-.95)*16.,y*1.1)));
  gl_FragColor=vec4(uColor*(tail*.8+head*1.6)*uA*smoothstep(1.,.97,x),1.);
}`;

// Final grade: warm, slightly faded highlights, vignette, fine grain, sRGB output.
export const gradeFrag = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uTime, uAspect; varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 d = vUv-.5;
  float ab = dot(d,d)*.0022;
  vec3 c = vec3(texture2D(tDiffuse, vUv+d*ab).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv-d*ab).b);
  c = c/(1.+max(max(c.r,c.g),c.b)*.22);           // keep hue while rolling off
  c = pow(max(c,0.), vec3(1./2.2));
  c *= vec3(1.,.945,.9);
  c = c*.965 + vec3(.012,.010,.016);
  vec2 q = d*vec2(min(uAspect,1.4),1.);
  c *= 1.-smoothstep(.35,1.05,length(q))*.55;
  c += (hash(vUv*vec2(1913.,1171.)+fract(uTime)*7.)-.5)*.022;
  gl_FragColor = vec4(c,1.);
}`;
