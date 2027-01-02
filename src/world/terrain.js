import * as THREE from 'three';
import { BAND, BIOME_LEN } from '../core/constants.js';
import { clamp, lerp, smooth } from '../core/helpers.js';
import { BIOMES, LAKE, biomeAt } from '../data/biomes.js';
import { G } from '../game/state.js';
import { AIR, BEND_GLSL, CINE_GLSL, TERRAIN_GLSL, THREE_PROJECT, WATER_GLSL } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { LAND } from '../render/photos.js';
import { TEX, fbm, noiseTexture } from '../render/textures.js';
import { river } from './rivers.js';
import { ROWS } from './scenery.js';
import { causeway } from './causeway.js';

/* the same terrain on the CPU: scenery stores its own height once instead of the GPU working it out for every vertex */
export const _th = (x, y) => {
  x = ((x % 289) + 289) % 289;
  y = ((y % 289) + 289) % 289;
  let a = (x * 0.1031) % 1,
    b = (y * 0.1031) % 1,
    c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d;
  b += d;
  c += d;
  const v = (a + b) * c;
  return v - Math.floor(v);
};
export const _tn = (x, y) => {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  return lerp(lerp(_th(i, j), _th(i + 1, j), u), lerp(_th(i, j + 1), _th(i + 1, j + 1), u), v);
};
export function groundAt(b, x, s) {
  const k = BIOMES[b].k,
    o = BIOMES[b].o,
    ax = Math.abs(x),
    m = smooth((ax - 4.7) / k[2]);
  let n = _tn(x * k[1] + 7, s * k[1] + 7) * 0.68 + _tn(x * k[1] * 2.9, s * k[1] * 2.9) * 0.32;
  n = lerp(n, 1 - Math.abs(2 * n - 1), k[3]);
  /* no bank beside the causeway: its kerb goes straight down into the lake */
  const berm = b === LAKE ? 0 : smooth((ax - 4.3) / 0.9) * (1 - smooth((ax - 5.4) / 2.6)) * (0.18 + 0.35 * _tn(x * 0.7, s * 0.7));
  let j = 0;
  if (o[2]) {
    const a = 1 - Math.abs(2 * _tn(x * 0.36 + 19, s * 0.21 + 19) - 1);
    j = o[2] * (a * a - 0.3);
  }
  return berm + m * (k[0] * n + o[0] + j + o[1] * (Math.min(ax, 60) - 4.7)) + range(x, s, ax, BIOMES[b].m);
}
function range(x, s, ax, M) {
  if (!M || ax <= M[1]) return 0;
  const f = M[3],
    a = 1 - Math.abs(2 * _tn(x * f + 31, s * f + 31) - 1),
    b = 1 - Math.abs(2 * _tn(x * f * 2.7 + 11, s * f * 2.7 + 11) - 1);
  return (
    M[0] *
    smooth((ax - M[1]) / M[2]) *
    (1 - 0.86 * smooth((ax - 118) / 66)) *
    (a * a * 0.66 + a * b * 0.26 + _tn(x * f * 7.1, s * f * 7.1) * 0.08)
  );
}
/* How open the land is at this place: 0 closed in, 1 a clearing. Slow waves of a few hundred metres, so that a run goes from
   thick wood to open ground and back, and through narrows between rock */
export const open = (b, s) => smooth((_tn(s / 118 + b * 17.3, b * 3.7) - 0.36) * 2.6);
/* which biomes meet near track distance s, and how far across the border it is (0..1) */
export const zone = { a: 0, b: 0, t: 0, bd: 0, on: false, key: '' };
export function zoneAt(s) {
  const r = s - G.start,
    k = Math.round(r / BIOME_LEN);
  if (k < 1 || Math.abs(r - k * BIOME_LEN) > BAND) {
    const b = biomeAt(r);
    return [b, b, 0];
  }
  return [biomeAt((k - 0.5) * BIOME_LEN), biomeAt((k + 0.5) * BIOME_LEN), smooth(((r - k * BIOME_LEN) / BAND) * 0.5 + 0.5)];
}
export function terrainAt(x, s) {
  const [a, b, t] = zoneAt(s);
  return river.carve(x, s, t > 0 ? lerp(groundAt(a, x, s), groundAt(b, x, s), t) : groundAt(a, x, s));
}
/* the same picture of damp hollows the ground shader reads, so that a foot knows when it lands in water */
export function puddle(x, s) {
  if (U.uWet.value < 0.3) return 0;
  const f = (v) => v - Math.floor(v),
    sharp = (n) => clamp((n - 0.5) * 2.1 + 0.5, 0, 1),
    u = x / 8,
    v = s / 8,
    big = sharp(fbm(f(u * 0.0625), f(-v * 0.0625), 4, 5, 201));
  if (big < 0.45) return 0;
  return smooth((sharp(fbm(f(u * 0.3125 + 0.37), f(-(v * 0.3125 + 0.37)), 5, 5, 211)) - 0.7) / 0.04) * smooth((big - 0.42) / 0.18);
}
/* a place kept free of plants, for something that has to be seen (world/landmarks.js): track distance, side, half length */
export const clearing = { s: -1e9, side: 0, r: 0 };
export let groundMesh,
  groundMats = [],
  silMeshes = [],
  scenery = [];
export function setGround(slot, b) {
  const s = BIOMES[b],
    B = slot === 'B';
  LAND[b].slice(0, 3).forEach((n, i) => {
    U['uT' + slot + (i * 2 + 1)].value = TEX[n].map;
    U['uT' + slot + (i * 2 + 2)].value = TEX[n].normal;
  });
  U['uK' + slot].value.set(...s.k);
  U['uO' + slot].value.set(s.o[0], s.o[1], s.o[2] || 0);
  U['uM' + slot].value.set(...(s.m || [0, 30, 80, 0.012]));
  U['uSnow' + slot].value = s.snowline || 1e4;
  U['uCrag' + slot].value = s.crag || 0;
  U['uGlow' + slot].value.set(s.glow);
  U['uLava' + slot].value = s.lava;
  U['uWat' + slot].value = s.water || 0;
  /* how the photographs are tinted in this land */
  (B ? U.uPathB : U.uPath).value.set(...(s.tint ? s.tint[0] : [1, 1, 1]));
  (B ? U.uStrCB : U.uStrC).value.set(...(s.tint ? s.tint[2] : [1, 1, 1]));
  (B ? U.uVergeB : U.uVerge).value.set(...(s.tint ? s.tint[1] : [1, 1, 1]));
  (B ? U.uRipB : U.uRip).value.set(...s.rip);
}
export function buildGround() {
  U.uNoise.value = noiseTexture();
  U.uGrit.value = TEX.grit.map;
  const xs = [],
    N = 32;
  for (let i = -N; i <= N; i++) {
    const t = i / N;
    xs.push(Math.sign(t) * (Math.abs(t) * 16 + Math.pow(Math.abs(t), 3) * 176));
  }
  /* rows are close together near the runner and sparse towards the horizon, yet every one sits on a fixed place in the
     world, because the mesh only ever moves by a whole number of the widest rows */
  const rows = ROWS.length - 1,
    pos = [],
    idx = [],
    n = xs.length;
  for (let r = 0; r <= rows; r++) for (const x of xs) pos.push(x, 0, ROWS[r]);
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < n - 1; i++) {
      const a = r * n + i,
        b = a + n;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  const g = new THREE.BufferGeometry(),
    P = new Float32Array(pos);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(P.length), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  g.setIndex(idx);
  /* four builds of the ground shader: plain, weaving two biomes near a border, and both again with holes cut out.
     Cutting costs speed on phones, so it is only used while a hole is in view */
  groundMats = [0, 1, 2, 3].map((i) => {
    const blend = i & 1,
      holes = i > 1;
    const gm = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    gm.defines = Object.assign(gm.defines || {}, blend ? { BLEND: 1 } : {}, holes ? { HOLES: 1 } : {});
    gm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${BEND_GLSL}${TERRAIN_GLSL}\nuniform float uBase,uUvS; varying vec2 vG; varying vec2 vT; varying float vSl,vBm;`
        )
        .replace(
          '#include <beginnormal_vertex>',
          `vec2 gp=vec2(position.x,uBase-position.z); float h0=terrain(gp), ne=0.7+max(0.0,abs(position.x)-14.0)*0.05;
        vec3 objectNormal=normalize(vec3(h0-terrain(gp+vec2(ne,0.0)),ne,terrain(gp+vec2(0.0,ne))-h0)); vSl=objectNormal.y;`
        )
        .replace(
          '#include <begin_vertex>',
          `float lv=mix(uLavaA2,uLavaB2,bmix(gp.y)); float hh=mix(h0,max(h0,-1.35),lv); float sea=clamp(mix(uWatA2,uWatB2,bmix(gp.y))-1.0,0.0,1.0); if(sea>0.0){ float ax=abs(gp.x); hh+=sea*smoothstep(-1.1,-1.5,h0)*(sin(gp.x*0.31+uTime*1.25+gp.y*0.05)*0.6+sin(gp.y*0.24-uTime*1.05+gp.x*0.17)*0.8+sin(gp.x*0.83+gp.y*0.61+uTime*2.0)*0.3)*mix(0.08,0.42,smoothstep(6.0,26.0,ax)); } vec3 transformed=vec3(position.x,hh,position.z); vBm=bmix(gp.y); vG=vec2(position.x/8.0,uUvS-position.z/8.0); vT=vec2(position.x,h0);`
        )
        .replace('varying vec2 vG;', 'uniform float uLavaA2,uLavaB2,uWatA2,uWatB2,uTime; varying vec2 vG;')
        .replace('#include <project_vertex>', THREE_PROJECT);
      s.uniforms.uLavaA2 = U.uLavaA;
      s.uniforms.uLavaB2 = U.uLavaB;
      s.uniforms.uWatA2 = U.uWatA;
      s.uniforms.uWatB2 = U.uWatB;
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
uniform sampler2D uTA1,uTA2,uTA3,uTA4,uTA5,uTA6;
#ifdef BLEND
uniform sampler2D uTB1,uTB2,uTB3,uTB4,uTB5,uTB6;
#endif
uniform float uCragA,uCragB,uCalm,uTime,uIce,uLavaA,uLavaB,uWatA,uWatB,uSnowA,uSnowB,uWet,uWind,uDet; uniform vec2 uRip,uRipB; uniform vec3 uPath,uPathB,uStrC,uStrCB,uVerge,uVergeB,uGlowA,uGlowB,uSplash; uniform sampler2D uNoise;
varying vec2 vG; varying vec2 vT; varying float vSl,vBm; ${CINE_GLSL}${WATER_GLSL}
#ifdef HOLES
uniform vec4 uPits[4];
#endif
#ifdef BLEND
#define MIX2(a,b) mix(a,b,mx)
#else
#define MIX2(a,b) (a)
#endif
/* one kind of ground: the photograph, and in patches the same one turned and larger, so that nothing seems to repeat.
   x, y of q: slope, z: roughness, w: glow */
void ground(sampler2D m,sampler2D n,vec2 g,vec2 dx,vec2 dy,float k,float w,vec3 tint,inout vec3 C,inout vec4 Q){
  vec3 c=vec3(0.0); vec4 q=vec4(0.0);
  if(k<0.99){ c=textureGrad(m,g*1.5,dx*1.5,dy*1.5).rgb*(1.0-k); q=(textureGrad(n,g*1.5,dx*1.5,dy*1.5)*vec4(2.0,2.0,1.0,1.0)-vec4(1.0,1.0,0.0,0.0))*(1.0-k); }
  if(k>0.01){ vec2 h=g.yx*1.25+vec2(0.37,0.11); c+=textureGrad(m,h,dx.yx*1.25,dy.yx*1.25).rgb*k; q+=(textureGrad(n,h,dx.yx*1.25,dy.yx*1.25)*vec4(2.0,2.0,1.0,1.0)-vec4(1.0,1.0,0.0,0.0)).yxzw*k; }
  C+=c*tint*w; Q+=q*w;
}
`
        )
        .replace('#include <opaque_fragment>', AIR)
        .replace('#include <fog_fragment>', '')
        /* dry earth has no gloss against the light; wet earth and ice do */
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\nreflectedLight.directSpecular*=mix(1.0,0.32,uIce); reflectedLight.directDiffuse*=1.0-uIce*0.6*(1.0-clamp(gq.z*1.3,0.0,1.0));'
        )
        .replace(
          '#include <lights_physical_fragment>',
          '#include <lights_physical_fragment>\nmaterial.specularF90=mix(0.1,0.32,clamp(wet+(1.0-gq.z)*uIce,0.0,1.0));'
        )
        .replace(
          '#include <map_fragment>',
          `
        #ifdef HOLES
        { float rag=(texture2D(uNoise,vG*0.6875).g-0.5)*0.5; for(int i=0;i<4;i++){ vec4 q=uPits[i]; float ds=abs(mod(vG.y*8.0-q.x+256.0,512.0)-256.0); if(ds<q.y+rag*0.6&&abs(vT.x-q.z)<q.w+rag) discard; } }
        #endif
        vec3 nz=texture2D(uNoise,vG*0.0625).rgb, nf=texture2D(uNoise,vG*0.6875).rgb;
        float far=length(vViewPosition);
        vec2 gx=dFdx(vG), gy=dFdy(vG);
        #ifdef BLEND
        /* the new land arrives in patches that grow and join up, not as a line */
        float mx=vBm; if(mx>0.0&&mx<1.0){ float pn=texture2D(uNoise,vG*0.1875).r*0.5+nz.g*0.3+nf.b*0.2; mx=smoothstep(-0.1,0.1,mx*1.2-0.1-pn); }
        #endif
        float lavaK=MIX2(uLavaA,uLavaB), watK=MIX2(uWatA,uWatB); vec2 rip=MIX2(uRip,uRipB);
        float ax=abs(vT.x)+(nz.b-0.5)*1.5+(nf.g-0.5)*1.7, pm=1.0-smoothstep(3.7,4.7,ax);
        /* steep faces show bare rock instead of ground cover */
        float cliff=smoothstep(0.84,0.62,vSl-MIX2(uCragA,uCragB)+(nz.b-0.5)*0.24+(nf.r-0.5)*0.16);
        float turned=smoothstep(0.4,0.6,texture2D(uNoise,vG*0.140625+0.3).b);
        vec3 gc=vec3(0.0); vec4 gq=vec4(0.0);
        float wP=pm*(1.0-cliff), wV=(1.0-pm)*(1.0-cliff);
        /* a face far away is seen whole, one close by in detail */
        float big=step(70.0,far); vec2 ru=vec2(vG.y+vG.x*0.3,vT.y*0.125)*mix(1.0,0.21875,big), rx=dFdx(vec2(vG.y+vG.x*0.3,vT.y*0.125)), ry=dFdy(vec2(vG.y+vG.x*0.3,vT.y*0.125)); rx*=mix(1.0,0.21875,big); ry*=mix(1.0,0.21875,big);
        #ifdef BLEND
        float wa=1.0-mx;
        if(mx>0.004){
          if(wP>0.004) ground(uTB1,uTB2,vG,gx,gy,turned,wP*mx,uPathB,gc,gq);
          if(wV>0.004) ground(uTB3,uTB4,vG,gx,gy,turned,wV*mx,uVergeB,gc,gq);
          if(cliff>0.004) ground(uTB5,uTB6,ru,rx,ry,0.0,cliff*mx,uStrCB,gc,gq);
        }
        #else
        float wa=1.0;
        #endif
        if(wa>0.004){
          if(wP>0.004) ground(uTA1,uTA2,vG,gx,gy,turned,wP*wa,uPath,gc,gq);
          if(wV>0.004) ground(uTA3,uTA4,vG,gx,gy,turned,wV*wa,uVerge,gc,gq);
          if(cliff>0.004) ground(uTA5,uTA6,ru,rx,ry,0.0,cliff*wa,uStrC,gc,gq);
        }
        gq.xy*=1.0+0.9*cliff;
        /* no field is one colour: warmer here, cooler there, bleached on the high spots */
        gc*=mix(vec3(1.07,1.0,0.9),vec3(0.93,1.0,1.07),smoothstep(0.3,0.7,nz.g))*mix(0.78,1.16,smoothstep(0.2,0.8,nz.b*0.7+nf.b*0.3));
        /* wind-combed ripples on open sand and snow */
        float near=smoothstep(60.0,8.0,far), off=wV*rip.x*near; if(off>0.01){ float ph=(vG.y*8.0*0.55+vT.x*0.85+(nz.r-0.5)*13.0+(nz.b-0.5)*5.0)*2.6, cr=0.5+0.5*sin(ph); gc*=1.0+(cr*cr-0.42)*rip.y*0.8*off; gq.xy+=vec2(0.85,1.0)*cos(ph)*rip.y*off*0.7; }
        /* snow lies on the heights, wherever it is not too steep to hold */
        float sl=MIX2(uSnowA,uSnowB), sno=(1.0-pm*0.55)*smoothstep(sl-5.0,sl+5.0,vT.y+(nz.g-0.5)*16.0+(nz.b-0.5)*7.0)*smoothstep(0.42,0.72,vSl+(nz.r-0.5)*0.3+(nf.r-0.5)*0.25); gc=mix(gc,vec3(0.80,0.85,0.92)*(0.88+0.2*nf.g),sno); gq.z=mix(gq.z,0.8,sno);
        /* slow cloud shadows sweep over the land */
        float cs=smoothstep(0.38,0.66,texture2D(uNoise,vG*0.03125+vec2(uTime*0.004,uTime*0.009)).g); gc*=mix(0.6,1.06,cs);
        /* feet have packed the three lanes a little darker; the trail lies a hand deeper than the land beside it */
        gc=mix(gc,max(gc,vec3(0.11,0.18,0.27)*(0.8+0.5*nf.g)),uIce*0.85*wP); /* thick ice scatters light: it is never black */ gc*=1.0-0.1*(0.5+0.5*cos(vT.x*2.5133))*wP; gc*=1.0-0.22*smoothstep(0.8,0.0,abs(ax-4.2));
        /* damp ground, and in its hollows standing water */
        float wet=uWet*smoothstep(0.5,0.68,nz.r)*smoothstep(0.93,0.985,vSl)*mix(1.0,0.75,pm);
        float pool=smoothstep(0.7,0.755,texture2D(uNoise,vG*0.3125+0.37).g+(nf.r-0.5)*0.16+(nf.b-0.5)*0.06)*smoothstep(0.42,0.6,nz.r)*smoothstep(0.2,0.5,uWet)*smoothstep(0.95,0.99,vSl);
        wet=max(wet,uWet*0.8*smoothstep(0.62,0.72,texture2D(uNoise,vG*0.3125+0.37).g)*smoothstep(0.36,0.5,nz.r)*smoothstep(0.93,0.985,vSl)); gc*=1.0-0.5*wet; gc*=1.0-0.6*pool; diffuseColor.rgb*=gc;`
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(mix(clamp(gq.z,0.0,1.0),0.72,wet),mix(0.66,0.4,uIce));')
        .replace(
          '#include <normal_fragment_maps>',
          `vec3 mapN=vec3(gq.xy*mix(1.25,0.7,uIce)*(0.35+0.65*smoothstep(90.0,12.0,far))*(1.0-0.95*pool),1.0);
{ /* rings spreading from his last splash */
  vec2 sd=vec2(vT.x-uSplash.x,mod(vG.y*8.0-uSplash.y+256.0,512.0)-256.0); float sr=length(sd); mapN.xy+=pool*sd/max(sr,0.05)*sin(sr*17.0-uSplash.z*15.0)*exp(-sr*0.9-uSplash.z*2.0)*step(sr,uSplash.z*3.2+0.3)*0.4; } if(pool>0.01) mapN.xy+=pool*0.05*uWind*(texture2D(uNoise,vG*3.0+vec2(uTime*0.05,uTime*0.07)).rg+texture2D(uNoise,vG.yx*5.0-vec2(uTime*0.06,0.0)).gb-1.0);
normal=normalize(normal+(viewMatrix*vec4(mapN.x,0.0,-mapN.y,0.0)).xyz);`
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        float pulse=0.75+0.25*sin(uTime*1.6+vG.y*3.0+vG.x*2.0);
        totalEmissiveRadiance+=MIX2(uGlowA,uGlowB)*uCalm*(gq.w*pulse*2.2+diffuseColor.rgb*wV*0.9*smoothstep(0.42,0.75,nf.b*0.6+nz.r*0.4));
        float lv=lavaK*smoothstep(-0.75,-1.25,vT.y);
        if(lv>0.0){ float l1=texture2D(uNoise,vG*0.6875+vec2(uTime*0.012,uTime*0.03)).r, l2=texture2D(uNoise,vG.yx*1.625+l1*0.35-vec2(uTime*0.02,0.0)).g, crust=smoothstep(0.42,0.58,l2*0.6+l1*0.4); vec3 lc=mix(mix(vec3(3.4,1.25,0.2),vec3(1.5,0.22,0.02),smoothstep(0.25,0.45,l2)),vec3(0.03,0.018,0.016)*(0.5+l2),crust); float wt=min(watK*2.0,1.0), open=clamp(watK-1.0,0.0,1.0); if(wt>0.0){ vec2 wv=(texture2D(uNoise,vG*0.6875+vec2(uTime*0.03,-uTime*0.02)).rg+texture2D(uNoise,vG.yx*1.3125-vec2(uTime*0.025,uTime*0.03)).gb-1.0)*0.16; vec3 vd=normalize(vViewPosition), wn=normalize((viewMatrix*vec4(wv.x,1.0,wv.y,0.0)).xyz); vec3 wr=inverseTransformDirection(reflect(-vd,wn),viewMatrix); wr.y=abs(wr.y); float wf=0.05+0.95*pow(1.0-saturate(dot(wn,vd)),4.0); float still=clamp(1.0-watK,0.0,1.0)*step(0.001,watK); vec3 wc=mix(mix(vec3(0.02,0.11,0.10),vec3(0.10,0.24,0.16),smoothstep(-1.5,-0.9,vT.y)),mix(vec3(0.004,0.045,0.036),vec3(0.03,0.11,0.07),smoothstep(-2.4,-1.3,vT.y)),still*2.0)+mirror(-vViewPosition,reflect(-vd,wn))*(wf+still*0.18); if(open>0.0){ float n1=texture2D(uNoise,vG*0.42+vec2(uTime*0.012,-uTime*0.021)).r, n2=texture2D(uNoise,vG.yx*1.05-vec2(uTime*0.03,uTime*0.018)).g, n3=texture2D(uNoise,vG*2.3+vec2(-uTime*0.05,uTime*0.06)).b; float shal=smoothstep(-4.2,-1.3,vT.y); vec3 sc=mix(vec3(0.003,0.045,0.085),vec3(0.02,0.24,0.25),clamp(shal*0.95+(n1-0.5)*0.35,0.0,1.0))+mix(envSky(wr),uTopC*1.1,0.65)*(0.03+0.42*wf); float lap=0.5+0.5*sin(uTime*1.4+vT.y*9.0+n2*7.0); float foam=smoothstep(-1.75-0.35*lap,-1.25,vT.y)*smoothstep(0.30,0.62,n3+0.25*lap)+smoothstep(0.76,0.86,n1*0.55+n2*0.45)*smoothstep(0.5,0.75,n3)*0.8*smoothstep(75.0,20.0,length(vViewPosition)); sc=mix(sc,vec3(0.86,0.97,1.0)*(0.55+0.45*uCalm),clamp(foam,0.0,1.0)); wc=mix(wc,sc,open); roughnessFactor=mix(roughnessFactor,1.0,open*lv); metalnessFactor=mix(metalnessFactor,1.0,open*lv*0.9); } lc=mix(lc,wc,wt); } totalEmissiveRadiance=mix(totalEmissiveRadiance,lc,lv); diffuseColor.rgb*=1.0-lv; }
        float fr=pow(1.0-saturate(dot(normal,normalize(vViewPosition))),4.0);
        vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); rw.y=abs(rw.y);
        float mir=max(max(pool,wet*0.16),(1.0-clamp(gq.z,0.0,1.0))*(0.06+uIce*0.55)*mix(1.0,0.6,smoothstep(8.0,40.0,far))); mir*=1.0-0.85*lv*clamp(watK-1.0,0.0,1.0); vec3 seen=envSky(rw);
        if(pool>0.02) seen=mix(seen,mirror(-vViewPosition,reflect(-normalize(vViewPosition),normal))*0.72,pool);
        totalEmissiveRadiance+=seen*(0.04+0.96*fr+0.1*pool)*mir*uRefK;`
        );
    };
    return gm;
  });
  groundMats.push(causeway());
  groundMesh = new THREE.Mesh(g, groundMats[0]);
  groundMesh.frustumCulled = false;
  groundMesh.renderOrder = 1;
  groundMesh.receiveShadow = true;
  stage.scene.add(groundMesh);
}
