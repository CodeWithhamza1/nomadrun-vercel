import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { BAND, BIOME_LEN } from '../core/constants.js';
import { clamp, lerp, smooth } from '../core/helpers.js';
import { BIOMES, biomeAt } from '../data/biomes.js';
import { G } from '../game/state.js';
import { AIR, BEND_GLSL, CINE_GLSL, TERRAIN_GLSL, THREE_PROJECT, WATER_GLSL } from '../render/shaders.js';
import { U, stage } from '../render/stage.js';
import { TEX, fbm, noiseTexture } from '../render/textures.js';
import { river } from './rivers.js';
import { ROWS } from './scenery.js';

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
  const berm = smooth((ax - 4.3) / 0.9) * (1 - smooth((ax - 5.4) / 2.6)) * (0.18 + 0.35 * _tn(x * 0.7, s * 0.7));
  return berm + m * (k[0] * n + o[0] + o[1] * (Math.min(ax, 60) - 4.7)) + range(x, s, ax, BIOMES[b].m);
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
  return smooth((sharp(fbm(f(u * 0.31 + 0.37), f(-(v * 0.31 + 0.37)), 5, 5, 211)) - 0.665) / 0.035) * smooth((big - 0.42) / 0.18);
}
export let groundMesh,
  groundMats = [],
  silMeshes = [],
  scenery = [];
export const GROUND_TEX = ['salt', 'moss', 'ice', 'basalt', 'marsh', 'geode', 'slate', 'slate', 'litter', 'meadow', 'granite', 'snow'];
export function setGround(slot, b) {
  const t = TEX[GROUND_TEX[b]],
    s = BIOMES[b],
    B = slot === 'B';
  if (B) {
    U.uMapB.value = t.map;
    U.uNrmB.value = t.normal;
    U.uOrmB.value = t.orm;
  } else
    for (const m of groundMats) {
      m.map = t.map;
      m.normalMap = t.normal;
      m.roughnessMap = t.orm;
    }
  U['uMean' + slot].value.copy(t.mean);
  U['uK' + slot].value.set(...s.k);
  U['uO' + slot].value.set(...s.o);
  U['uM' + slot].value.set(...(s.m || [0, 30, 80, 0.012]));
  U['uSnow' + slot].value = s.snowline || 1e4;
  U['uDirt' + slot].value = s.dirt || 0;
  U['uGlow' + slot].value.set(s.glow);
  U['uLava' + slot].value = s.lava;
  U['uWat' + slot].value = s.water || 0;
  (B ? U.uPathB : U.uPath).value.set(s.path).multiplyScalar(s.lit || 1);
  (B ? U.uStrCB : U.uStrC).value.set(s.strata);
  (B ? U.uDustB : U.uDustC).value.set(s.dust);
  (B ? U.uVergeB : U.uVerge).value.set(s.verge || 0xffffff);
  (B ? U.uRipB : U.uRip).value.set(...s.rip);
}
export function buildGround() {
  U.uNoise.value = noiseTexture();
  U.uStrata.value = TEX.strata.map;
  U.uGrit.value = TEX.grit.map;
  U.uGritN.value = TEX.grit.normal;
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
  const t = TEX.salt;
  /* four builds of the ground shader: plain, weaving two biomes near a border, and both again with holes cut out.
     Cutting costs speed on phones, so it is only used while a hole is in view */
  groundMats = [0, 1, 2, 3].map((i) => {
    const blend = i & 1,
      holes = i > 1;
    const gm = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, roughness: 1, metalness: 0 });
    gm.defines = Object.assign(gm.defines || {}, TOUCH ? {} : { FINE: 1 }, blend ? { BLEND: 1 } : {}, holes ? { HOLES: 1 } : {});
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
      uniform float uCalm; uniform sampler2D uMapB,uNrmB,uOrmB; uniform vec3 uPathB,uStrCB,uDustB; uniform vec2 uRipB; uniform float uTime,uIce,uLavaA,uLavaB,uWatA,uWatB,uSnowA,uSnowB,uDirtA,uDirtB; uniform vec3 uGlowA,uGlowB,uPath,uStrC,uVerge,uVergeB; uniform sampler2D uNoise,uStrata,uGrit,uGritN; uniform float uWet,uWind,uDet; uniform vec2 uRip; uniform vec3 uDustC,uSplash,uMeanA,uMeanB; varying vec2 vG; varying vec2 vT; varying float vSl,vBm; ${CINE_GLSL}${WATER_GLSL}
#ifdef HOLES
uniform vec4 uPits[4];
#endif
#ifdef BLEND
#define MIX2(a,b) mix(a,b,mx)
#else
#define MIX2(a,b) (a)
#endif
`
        )
        .replace('#include <opaque_fragment>', AIR)
        .replace('#include <fog_fragment>', '')
        .replace(
          '#include <map_fragment>',
          `
        #ifdef HOLES
        { float rag=(texture2D(uGrit,vG*0.5).g-0.5)*0.35; for(int i=0;i<4;i++){ vec4 q=uPits[i]; float ds=abs(mod(vG.y*8.0-q.x+256.0,512.0)-256.0); if(ds<q.y+rag*0.6&&abs(vT.x-q.z)<q.w+rag) discard; } }
        #endif
        vec3 nz=texture2D(uNoise,vG*0.0625).rgb;
        vec2 gu=vG;
        float reach=uDet*smoothstep(28.0,12.0,length(vViewPosition));
        #ifdef BLEND
        /* the new land arrives in patches that grow and join up, not as a line */
        float mx=vBm; if(mx>0.0&&mx<1.0){ float pn=texture2D(uNoise,vG*0.21).r*0.6+nz.g*0.4; mx=smoothstep(-0.14,0.14,mx*1.28-0.14-pn); }
        #endif
        vec3 orm=MIX2(texture2D(roughnessMap,gu).rgb,texture2D(uOrmB,gu).rgb);
        vec3 gc=MIX2(texture2D(map,gu).rgb,texture2D(uMapB,gu).rgb);
        vec3 pathC=MIX2(uPath,uPathB), strC=MIX2(uStrC,uStrCB), dustC=MIX2(uDustC,uDustB); vec2 rip=MIX2(uRip,uRipB); float lavaK=MIX2(uLavaA,uLavaB), watK=MIX2(uWatA,uWatB);
        float mac=MIX2(texture2D(roughnessMap,vG*0.125).g,texture2D(uOrmB,vG*0.125).g);
        gc*=0.72+0.42*mac;
        /* close up, the ground is painted a second time at a quarter of the size, so it stays sharp at his feet */
        if(reach>0.003){ vec2 fu=gu.yx*3.7+0.31, fx=dFdx(vG).yx*3.7, fy=dFdy(vG).yx*3.7;
          vec3 fine=MIX2(textureGrad(map,fu,fx,fy).rgb/uMeanA,textureGrad(uMapB,fu,fx,fy).rgb/uMeanB);
          fine=(fine-1.0)*1.35+1.0; gc*=mix(vec3(1.0),clamp(fine,0.3,2.1),reach*0.8); }
        /* steep faces show bedded rock instead of ground cover */
        float cliff=smoothstep(0.86,0.6,vSl+(nz.b-0.5)*0.22);
        vec2 sx=dFdx(vG), sy=dFdy(vG); vec2 su=vec2(vG.y*1.0+vG.x*0.3,vT.y*0.11), sux=dFdx(su), suy=dFdy(su); if(cliff>0.004){ vec3 st=textureGrad(uStrata,su,sux,suy).rgb; gc=mix(gc,st*strC*1.25,cliff*0.85); }
        float near=uDet*smoothstep(60.0,8.0,length(vViewPosition)), rp=0.0, rq=0.0, gh=0.5; vec2 rn=vec2(0.0);
        if(uDet>0.01){
          /* three grain scales so the land holds up from the horizon to the runner's feet */
          float g1=0.5; if(near>0.003) g1=textureGrad(uGrit,gu*1.75,sx*1.75,sy*1.75).g; gh=mix(0.5,g1,near); gc*=mix(1.0,0.42+1.16*gh,uDet);
          #ifdef FINE
          float g2=texture2D(uGrit,vec2(vG.y,-vG.x)*0.875+0.21).g, g3=texture2D(uGrit,vG*0.25+0.4).g; gc*=(0.55+0.9*g2)*(0.7+0.6*g3);
          /* sand grains, needles, frost: the scale of a shoe, only where a shoe could be seen */
          if(reach>0.003){ float g4=textureGrad(uGrit,gu.yx*5.3+0.13,sx.yx*5.3,sy.yx*5.3).g; gc*=mix(1.0,0.4+1.2*g4,reach*0.8); gh=mix(gh,g4,reach*0.35); }
          /* no field is one colour: warmer here, cooler there, bleached on the high spots */
          gc*=mix(vec3(1.09,1.0,0.88),vec3(0.9,1.0,1.1),smoothstep(0.3,0.7,nz.g))*mix(0.86,1.12,smoothstep(0.25,0.75,nz.b));
          #endif
          /* wind-combed ripples and drifts on the open ground */
          float off=smoothstep(4.2,6.5,abs(vT.x)+(nz.g-0.5)*2.5)*(1.0-cliff); float ph=(vG.y*8.0*0.55+vT.x*0.85+(nz.r-0.5)*13.0+(nz.b-0.5)*5.0)*2.6; float cr=0.5+0.5*sin(ph); cr*=cr;
          rp=off*rip.x*near; gc*=1.0+(cr-0.42)*rip.y*2.0*rp; rq=cos(ph)*rp*rip.y; rn=vec2(0.85,1.0)*rq;
          /* loose dust gathers along the edges of the path and in the hollows */
          float dr=smoothstep(0.45,0.75,nz.b+(1.0-gh)*0.25)*smoothstep(2.2,4.6,abs(vT.x))*(1.0-smoothstep(5.0,8.0,abs(vT.x))); gc=mix(gc,dustC*(0.55+0.5*gh),dr*0.55*uDet);
          /* gravel patches */
          float gv=smoothstep(0.62,0.74,nz.g)*(1.0-cliff)*smoothstep(1.0,3.6,abs(vT.x)); gc=mix(gc,strC*(0.35+1.1*g1),gv*0.6*near);
        }
        float ax=abs(vT.x)+(mac-0.6)*1.1+(nz.b-0.5)*1.3, pm=1.0-smoothstep(3.75,4.5,ax);
        /* snow lies on the heights, wherever it is not too steep to hold */
        float sl=MIX2(uSnowA,uSnowB), sno=(1.0-pm*0.55)*smoothstep(sl-5.0,sl+5.0,vT.y+(nz.g-0.5)*16.0+(nz.b-0.5)*7.0)*smoothstep(0.42,0.72,vSl+(nz.r-0.5)*0.3); gc=mix(gc,vec3(0.86,0.92,1.0)*(0.8+0.25*gh),sno);
        /* slow cloud shadows sweep over the land */
        float cs=smoothstep(0.38,0.66,texture2D(uNoise,vG*0.03125+vec2(uTime*0.004,uTime*0.009)).g); gc*=mix(0.55,1.08,cs);
        float worn=0.5+0.5*cos(vT.x*2.5133);
        float dk=MIX2(uDirtA,uDirtB)*pm; gc=mix(gc,vec3(dot(gc,vec3(0.3,0.5,0.2)))*0.8+0.07*(0.6+0.8*gh),dk);
        gc*=mix(MIX2(uVerge,uVergeB),pathC*(0.86+0.2*worn),pm);
        gc*=1.0-0.2*smoothstep(0.3,0.0,abs(abs(vT.x)-1.25+(nz.g-0.5)*0.3))*pm;
        gc*=1.0-0.3*smoothstep(0.7,0.0,abs(ax-4.1));
        /* damp ground, and in its hollows standing water */
        float wet=uWet*smoothstep(0.5,0.68,nz.r)*smoothstep(0.93,0.985,vSl)*mix(1.0,0.75,pm);
        float pool=smoothstep(0.665,0.7,texture2D(uNoise,vG*0.31+0.37).g+(0.5-gh)*0.08)*smoothstep(0.42,0.6,nz.r)*smoothstep(0.2,0.5,uWet)*smoothstep(0.95,0.99,vSl);
        gc*=1.0-0.55*wet; gc*=1.0-0.35*pool; wet=max(wet,pool*0.96); diffuseColor.rgb*=gc;`
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor=mix(mix(orm.g,min(1.0,orm.g+0.18),pm),0.7,wet); roughnessFactor=max(roughnessFactor,0.58);'
        )
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN=MIX2(texture2D(normalMap,gu).xyz,texture2D(uNrmB,gu).xyz)*2.0-1.0; float nd=smoothstep(26.0,5.0,length(vViewPosition)); \nif(near>0.003) mapN.xy+=(textureGrad(uGritN,gu*1.75,sx*1.75,sy*1.75).xy*2.0-1.0)*1.15*max(nd,near*0.5); mapN.xy+=rn*1.5;\nif(reach>0.003){ vec2 fu=gu.yx*3.7+0.31, fx=sx.yx*3.7, fy=sy.yx*3.7; mapN.xy+=(MIX2(textureGrad(normalMap,fu,fx,fy).yx,textureGrad(uNrmB,fu,fx,fy).yx)*2.0-1.0)*1.3*reach;\n#ifdef FINE\n mapN.xy+=(textureGrad(uGritN,gu.yx*5.3+0.13,sx.yx*5.3,sy.yx*5.3).yx*2.0-1.0)*1.1*reach;\n#endif\n}\nmapN.xy*=mix(1.0,0.72,pm)*(1.0-0.95*wet);\n{ /* rings spreading from his last splash */\n  vec2 sd=vec2(vT.x-uSplash.x,mod(vG.y*8.0-uSplash.y+256.0,512.0)-256.0); float sr=length(sd); mapN.xy+=pool*sd/max(sr,0.05)*sin(sr*17.0-uSplash.z*15.0)*exp(-sr*0.9-uSplash.z*2.0)*step(sr,uSplash.z*3.2+0.3)*0.4; } mapN.xy+=wet*0.05*vec2(sin(vG.y*90.0+uTime*3.0+nz.g*9.0),sin(vG.x*80.0-uTime*2.4+nz.b*8.0))*uWind; normal=normalize(tbn*mapN);'
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
        float pulse=0.75+0.25*sin(uTime*1.6+vG.y*3.0+vG.x*2.0);
        totalEmissiveRadiance+=MIX2(uGlowA,uGlowB)*orm.r*uCalm*pulse*1.5*mix(1.0,0.55,pm);
        float lv=lavaK*smoothstep(-0.75,-1.25,vT.y);
        if(lv>0.0){ float fl=texture2D(roughnessMap,vG*0.6875+vec2(uTime*0.02,uTime*0.05)).g; vec3 lc=mix(vec3(0.9,0.09,0.0),vec3(2.6,0.9,0.12),smoothstep(0.72,0.95,fl)); float wt=min(watK,1.0), open=clamp(watK-1.0,0.0,1.0); if(wt>0.0){ vec2 wv=(texture2D(uNoise,vG*0.6875+vec2(uTime*0.03,-uTime*0.02)).rg+texture2D(uNoise,vG.yx*1.3125-vec2(uTime*0.025,uTime*0.03)).gb-1.0)*0.16; vec3 vd=normalize(vViewPosition), wn=normalize((viewMatrix*vec4(wv.x,1.0,wv.y,0.0)).xyz); vec3 wr=inverseTransformDirection(reflect(-vd,wn),viewMatrix); wr.y=abs(wr.y); float wf=0.05+0.95*pow(1.0-saturate(dot(wn,vd)),4.0); vec3 wc=mix(vec3(0.02,0.11,0.10),vec3(0.10,0.24,0.16),smoothstep(-1.5,-0.9,vT.y))+mirror(-vViewPosition,reflect(-vd,wn))*wf; if(open>0.0){ float n1=texture2D(uNoise,vG*0.42+vec2(uTime*0.012,-uTime*0.021)).r, n2=texture2D(uNoise,vG.yx*1.05-vec2(uTime*0.03,uTime*0.018)).g, n3=texture2D(uNoise,vG*2.3+vec2(-uTime*0.05,uTime*0.06)).b; float shal=smoothstep(-4.2,-1.3,vT.y); vec3 sc=mix(vec3(0.004,0.075,0.16),vec3(0.03,0.40,0.42),clamp(shal*0.95+(n1-0.5)*0.35,0.0,1.0))+mix(envSky(wr),uTopC*1.1,0.65)*(0.03+0.42*wf); float lap=0.5+0.5*sin(uTime*1.4+vT.y*9.0+n2*7.0); float foam=smoothstep(-1.75-0.35*lap,-1.25,vT.y)*smoothstep(0.30,0.62,n3+0.25*lap)+smoothstep(0.76,0.86,n1*0.55+n2*0.45)*smoothstep(0.5,0.75,n3)*0.8*smoothstep(75.0,20.0,length(vViewPosition)); sc=mix(sc,vec3(0.86,0.97,1.0)*(0.55+0.45*uCalm),clamp(foam,0.0,1.0)); wc=mix(wc,sc,open); roughnessFactor=mix(roughnessFactor,1.0,open*lv); metalnessFactor=mix(metalnessFactor,1.0,open*lv*0.9); } lc=mix(lc,wc,wt); } totalEmissiveRadiance=mix(totalEmissiveRadiance,lc,lv); diffuseColor.rgb*=1.0-lv; }
        float fr=pow(1.0-saturate(dot(normal,normalize(vViewPosition))),4.0);
        vec3 rw=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix); rw.y=abs(rw.y);
        float mir=max(wet,(1.0-orm.g)*(0.12+uIce*0.7)); mir*=1.0-0.85*lv*clamp(watK-1.0,0.0,1.0); vec3 seen=envSky(rw);
        if(pool>0.02&&uDet>0.5) seen=mix(seen,mirror(-vViewPosition,reflect(-normalize(vViewPosition),normal)),pool);
        totalEmissiveRadiance+=seen*(0.04+0.96*fr+0.1*pool)*mir*uRefK;`
        );
    };
    return gm;
  });
  groundMesh = new THREE.Mesh(g, groundMats[0]);
  groundMesh.frustumCulled = false;
  groundMesh.renderOrder = 1;
  groundMesh.receiveShadow = true;
  stage.scene.add(groundMesh);
}
