import * as THREE from 'three';
import { BAND } from '../core/constants.js';
import { BEND_GLSL } from '../world/path.js';
import { U } from './stage.js';
import { TEX } from './textures.js';

export { BEND_GLSL };
/* analytic sky, reused for reflections and for sun-lit fog so every surface agrees with the horizon */
export const CINE_GLSL = `
uniform vec3 uSunW,uSunC,uTopC,uHazeC; uniform float uFogD,uRefK; uniform vec2 uHaste;
vec3 envSky(vec3 d){ float y=max(d.y,0.0); vec3 c=mix(uHazeC,uTopC,pow(smoothstep(0.0,0.62,y),0.7)); float s=max(dot(d,uSunW),0.0); return c+uSunC*(pow(s,420.0)*5.0+pow(s,90.0)*0.45+pow(s,7.0)*0.2); }
vec3 airFog(vec3 col,vec3 vp,float depth){ float f=1.0-exp(-uFogD*uFogD*depth*depth); vec3 d=inverseTransformDirection(normalize(vp),viewMatrix); float s=max(dot(d,uSunW),0.0); float hy=pow(smoothstep(0.0,0.62,d.y),0.7);
  /* mist that lies on water: thick at the surface, gone a few metres up, and lit by the sun behind it */
  if(uHaste.x>0.0){ /* at the very edge of the horizon a distance can come out negative: that is far, not near */ if(depth<0.0||depth>4000.0) depth=4000.0; float k=max(uHaste.y*d.y*depth,-8.0); k=abs(k)<0.01?0.01:k; f=1.0-(1.0-f)*exp(-uHaste.x*exp(-uHaste.y*max(cameraPosition.y,0.0))*depth*(1.0-exp(-k))/k); }
  return mix(col,mix(uHazeC,uTopC,hy*0.92)+uSunC*(pow(s,90.0)*0.45+pow(s,7.0)*0.2),f); }`;
/* what water shows: the last frame upside down where it reaches, the sky where it does not */
export const WATER_GLSL = `
uniform sampler2D uScr; uniform float uScrK; uniform vec2 uScrS; uniform mat4 projectionMatrix;
vec3 mirror(vec3 p,vec3 r){ vec3 w=inverseTransformDirection(r,viewMatrix); w.y=abs(w.y); vec3 sky=envSky(w); if(uScrK<0.5) return sky;
  vec4 c=projectionMatrix*vec4(p+r*(6.0-p.z*0.55),1.0); vec2 u=c.xy/c.w*0.5+0.5; float e=smoothstep(0.0,0.09,u.x)*smoothstep(1.0,0.91,u.x)*smoothstep(1.0,0.86,u.y)*smoothstep(0.3,0.42,u.y); return mix(sky,min(texture2D(uScr,clamp(u,0.0,1.0)).rgb,vec3(3.0)),e*0.9); }`;
export const AIR = `#include <opaque_fragment>
gl_FragColor.rgb=airFog(gl_FragColor.rgb,-vViewPosition,vFogDepth);`;
export const TERRAIN_GLSL = `
uniform vec4 uKA,uKB,uMA,uMB,uRiv; uniform vec3 uOA,uOB; uniform float uMix;
float th(vec2 p){ p=mod(p,289.0); vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float tn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th(i),th(i+vec2(1,0)),f.x),mix(th(i+vec2(0,1)),th(i+vec2(1,1)),f.x),f.y); }
/* far ranges: ridged noise that rises M.y..M.y+M.z metres out, M.x tall */
float range(vec2 p,float ax,vec4 M){ float r=smoothstep(M.y,M.y+M.z,ax); if(r<=0.0) return 0.0; float a=1.0-abs(2.0*tn(p*M.w+31.0)-1.0), b=1.0-abs(2.0*tn(p*M.w*2.7+11.0)-1.0); r*=1.0-0.86*smoothstep(118.0,184.0,ax); return M.x*r*(a*a*0.66+a*b*0.26+tn(p*M.w*7.1)*0.08); }
/* the bed of a stream that crosses the trail: uRiv = track distance, half width, phase, kind (1 ford, 2 bridge) */
float riverQ(vec2 p){ float ax=abs(p.x); return p.y-uRiv.x-(sin(p.x*0.05+uRiv.z)*9.0+p.x*0.22)*smoothstep(3.0,24.0,ax); }
float carve(vec2 p,float h){ if(uRiv.w<0.5) return h; float ax=abs(p.x), q=abs(riverQ(p)); if(q>90.0) return h; float bed=uRiv.w>1.5?-2.2:mix(-0.11,-1.8,smoothstep(4.3,9.0,ax)); return mix(min(h,bed),h,smoothstep(uRiv.y,uRiv.y*1.7+1.5+max(h,0.0)*0.9,q)); }
float ground1(vec2 p,vec4 k,vec3 o,vec4 M){
  float ax=abs(p.x), m=smoothstep(4.7,4.7+k.z,ax);
  float n=tn(p*k.y+7.0)*0.68+tn(p*k.y*2.9)*0.32; n=mix(n,1.0-abs(2.0*n-1.0),k.w);
  float berm=smoothstep(4.3,5.2,ax)*(1.0-smoothstep(5.4,8.0,ax))*(0.18+0.35*tn(p*0.7));
  /* o.z: broken rock on the slopes, in metres */
  float j=0.0; if(o.z>0.0){ float a=1.0-abs(2.0*tn(p*vec2(0.36,0.21)+19.0)-1.0); j=o.z*(a*a-0.3); }
  return berm+m*(k.x*n+o.x+j+o.y*(min(ax,60.0)-4.7))+range(p,ax,M);
}
uniform float uBd;
float bmix(float s){ return uMix*smoothstep(-1.0,1.0,(s-uBd)/${BAND}.0); }
float terrain(vec2 p){ float a=ground1(p,uKA,uOA,uMA), m=bmix(p.y); return carve(p,m>0.0?mix(a,ground1(p,uKB,uOB,uMB),m):a); }`;
/* Adds world-bend, per-biome growth, glow mask, ice optics and terrain-following to a standard material */
export function patch(mat, o = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, {
      uFar: o.far || { value: 0 },
      uGlowCol: o.glowRef || { value: new THREE.Color(o.glow || 0) },
      uGlowK: { value: o.glowK === undefined ? 1 : o.glowK },
      uTopC2: { value: new THREE.Color(o.top || 0) },
      uMark: { value: new THREE.Color(o.mark || 0) }
    });
    let v = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${BEND_GLSL}\n${o.pars || ''}\nuniform float uFar; attribute float aGlow; varying float vGlow; varying float vHt;`
      )
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed=position; vGlow=aGlow; vHt=position.y; ${o.far ? FADE_GLSL : ''} ${o.sway || ''}`
      );
    let pv = THREE_PROJECT;
    s.vertexShader = 'uniform float uTime;\n' + v.replace('#include <project_vertex>', pv);
    let f = s.fragmentShader;
    /* photographs: slope, roughness and glow share one texture (render/photos.js) */
    if (o.pk)
      f = f
        .replace(
          '#include <normal_fragment_maps>',
          'vec3 mapN=vec3((texture2D(normalMap,vNormalMapUv).xy*2.0-1.0)*normalScale,1.0); normal=normalize(tbn*mapN);'
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*texture2D(roughnessMap,vRoughnessMapUv).b;');
    f = f
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uTime,uGlowK,uCalm; uniform vec3 uMark; uniform vec3 uGlowCol,uRim,uTopC2; uniform sampler2D uGrit; uniform float uDet; varying float vGlow; varying float vHt; ${CINE_GLSL}`
      )
      .replace('#include <opaque_fragment>', AIR)
      .replace('#include <fog_fragment>', '');
    if (o.ice)
      f = f.replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.roughness=max(material.roughness,0.42); material.specularF90=0.4;'
      );
    if (o.pk && !o.ice)
      f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90=0.3;');
    if (o.ao !== 0)
      f = f.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=mix(0.42,1.0,smoothstep(-0.15,1.1,vHt));');
    if (o.ice)
      f = f.replace(
        '#include <map_fragment>',
        `
      /* you look into it: the same cracks again, deeper down and darker */
      vec3 iv=normalize(vViewPosition); vec2 off=iv.xy*0.16;
      vec3 surf=texture2D(map,vMapUv).rgb, deep=texture2D(map,vMapUv*0.7+off+0.3).rgb;
      float crk=smoothstep(0.5,0.95,max(deep.b,surf.b*0.9)); diffuseColor.rgb*=surf*0.5+deep*deep*0.7;`
      );
    if (o.mask && !o.pk)
      f = f.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if(uDet>0.01){ float gr=texture2D(uGrit,vMapUv*2.6).g, g2=texture2D(uGrit,vMapUv*0.63+0.31).g; diffuseColor.rgb*=mix(1.0,(0.55+0.9*gr)*(0.72+0.56*g2),uDet); }`
      );
    /* a hide in colours of its own: the picture gives only where one scale ends and the next begins */
    if (o.plates)
      f = f.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb*=mix(1.3,0.3,smoothstep(0.46,0.66,texture2D(roughnessMap,vRoughnessMapUv).b));'
      );
    if (o.top)
      f = f.replace(
        o.pk ? 'normal=normalize(tbn*mapN);' : '#include <normal_fragment_maps>',
        `${o.pk ? 'normal=normalize(tbn*mapN);' : '#include <normal_fragment_maps>'}
      { float up=inverseTransformDirection(normal,viewMatrix).y; float dn=uDet>0.01?mix(0.5,texture2D(uGrit,vMapUv*0.9).g,uDet):0.5; diffuseColor.rgb=mix(diffuseColor.rgb,uTopC2*(0.7+0.5*dn),smoothstep(0.5,0.82,up+(dn-0.5)*0.7)*0.8*(1.0-step(0.3,vGlow))); }`
      );
    f = f.replace(
      '#include <emissivemap_fragment>',
      `
      float gm=vGlow; ${o.mask ? `gm=max(gm,texture2D(roughnessMap,vRoughnessMapUv).${o.pk ? 'a' : 'r'});` : ''}
      totalEmissiveRadiance+=${o.glow || o.glowRef ? 'uGlowCol' : 'vColor.rgb'}*gm*uGlowK*(0.85+0.15*sin(uTime*2.3))${o.far ? '*uCalm' : ''};
      ${o.ice ? 'vec3 iv2=normalize(vViewPosition); float fr=pow(1.0-saturate(dot(normal,iv2)),4.0); vec3 rw=inverseTransformDirection(reflect(-iv2,normal),viewMatrix); float thru=pow(saturate(dot(inverseTransformDirection(-iv2,viewMatrix),uSunW)*0.5+0.5),4.0); float edge=pow(1.0-saturate(dot(normal,iv2)),1.6); totalEmissiveRadiance+=min(envSky(normalize(rw+vec3(0.0,0.12,0.0))),vec3(1.15))*(0.07+0.75*fr)*uRefK+diffuseColor.rgb*((mix(uTopC,vec3(dot(uTopC,vec3(0.3,0.5,0.35))),0.55)*1.2+uHazeC)*(0.3+0.7*crk)+uSunC*(thru*1.1+crk*0.5)+edge*0.35);' : 'float fr=pow(1.0-saturate(dot(normal,normalize(vViewPosition))),3.0); totalEmissiveRadiance+=uRim*fr*0.1*smoothstep(0.0,1.5,vHt);'}`.replace(
        o.plain ? /float fr=[^]*$/ : '~',
        ''
      )
    );
    /* things that can end a run: lit edge in a colour the biome does not use, a little lift, and less haze, so they read early */
    if (o.mark)
      f = f.replace(
        AIR,
        'float mk=pow(1.0-saturate(abs(dot(normal,normalize(vViewPosition)))),2.0); outgoingLight+=uMark*mk*0.22+diffuseColor.rgb*0.12;\n' +
          AIR.replace('vFogDepth)', 'vFogDepth*0.62)')
      );
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () =>
    JSON.stringify([
      !!o.pk,
      !!o.top,
      !!o.far,
      !!o.ice,
      !!o.mask,
      !!(o.glow || o.glowRef),
      !!o.mark,
      !!o.plain,
      o.ao === 0,
      !!o.plates,
      o.sway || ''
    ]);
  return mat;
}
/* scenery grows out of the haze at the edge of its range instead of popping in */
export const FADE_GLSL =
  'float fd=clamp((uFar+(modelMatrix*instanceMatrix[3]).z)/(uFar*0.14),0.0,1.0); fd=fd*fd*(3.0-2.0*fd); transformed*=fd;';
export const THREE_PROJECT = `
vec4 mvPosition=vec4(transformed,1.0);
#ifdef USE_INSTANCING
mvPosition=instanceMatrix*mvPosition;
#endif
/*T*/
mvPosition=bendView(modelViewMatrix*mvPosition);
gl_Position=projectionMatrix*mvPosition;`;
/* matching depth material so scenery that rides the terrain drops correct shadows */
export function depthMat(o) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uFar: o.far });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uFar;')
      .replace('#include <begin_vertex>', `vec3 transformed=position; ${FADE_GLSL}`);
  };
  return m;
}
export function stdMat(tex, o = {}) {
  const t = tex && TEX[tex];
  /* base: the colour in the shape that stands for the photograph just as it is */
  const c = new THREE.Color(o.tint || 0xffffff).multiplyScalar(o.lift || 1);
  if (o.base) {
    const k = new THREE.Color(o.base);
    c.setRGB(c.r / k.r, c.g / k.g, c.b / k.b);
  }
  return patch(
    new THREE.MeshStandardMaterial({
      map: t ? t.map : null,
      normalMap: t ? t.normal : null,
      roughnessMap: t ? t.orm : null,
      vertexColors: true,
      color: c,
      roughness: o.rough === undefined ? 1 : o.rough,
      metalness: o.metal || 0,
      flatShading: !!o.flat,
      side: o.side || 0
    }),
    Object.assign({ mask: !!t, pk: t && t.packed }, o)
  );
}
/* Phones: five shadow taps on a disc turned per pixel, in place of seventeen */
{
  const C = THREE.ShaderChunk,
    k = 'shadowmap_pars_fragment',
    a = C[k].indexOf('vec2 texelSize'),
    b = C[k].indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )');
  C[k] =
    C[k].slice(0, a) +
    `float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))*6.2832; vec2 px=vec2(1.7)/shadowMapSize, e1=vec2(cos(ig),sin(ig))*px, e2=vec2(-e1.y,e1.x);
      shadow=(texture2DCompare(shadowMap,shadowCoord.xy+e1,shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy-e1,shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy+e2*0.6,shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy-e2*0.6,shadowCoord.z)+texture2DCompare(shadowMap,shadowCoord.xy,shadowCoord.z))*0.2;
    ` +
    C[k].slice(b);
}
