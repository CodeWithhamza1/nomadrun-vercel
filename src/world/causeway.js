import * as THREE from 'three';
import { AIR, BEND_GLSL, CINE_GLSL, TERRAIN_GLSL, THREE_PROJECT } from '../render/shaders.js';
import { U } from '../render/stage.js';

/* The ground of the race land, a build of its own for the mesh of world/terrain.js. Three surfaces:
   road    large slabs of cut granite, laid two to a lane, still damp from the night: each lies a little differently, so the
           mirrored picture breaks at every joint, and it is sharp in the wet hollows and soft on the dry stone
   water   a still lake with a breath of wind on it here and there
   shore   meadows, rock and snow, far off
   Road and lake mirror what is really there (render/mirror.js), not only the sky. */
export function causeway() {
  const gm = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  gm.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${BEND_GLSL}${TERRAIN_GLSL.replace('return berm+m*', 'return m*')}\nuniform float uBase,uUvS,uLake; varying vec2 vG; varying vec2 vT; varying float vSl;`
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 gp=vec2(position.x,uBase-position.z); float h0=terrain(gp), ne=0.7+max(0.0,abs(position.x)-14.0)*0.05;
        vec3 objectNormal=normalize(vec3(h0-terrain(gp+vec2(ne,0.0)),ne,terrain(gp+vec2(0.0,ne))-h0)); vSl=objectNormal.y; if(h0<uLake||abs(position.x)<4.8) objectNormal=vec3(0.0,1.0,0.0);`
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed=vec3(position.x,max(h0,uLake),position.z); vG=vec2(position.x/8.0,uUvS-position.z/8.0); vT=vec2(position.x,h0);'
      )
      .replace('#include <project_vertex>', THREE_PROJECT);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uTA1,uTA2,uTA3,uTA4,uTA5,uTA6,uNoise,uMir; uniform vec4 uMirS; uniform float uLake,uTime,uSnowA,uWind,uDim; uniform vec3 uPath,uVerge,uStrC;
varying vec2 vG; varying vec2 vT; varying float vSl; ${CINE_GLSL}
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
/* what is mirrored at this place: pushed aside by the slope of the surface, softer the rougher it is */
vec3 seen(vec2 push,float rough,vec3 up){ vec3 sky=min(envSky(up),vec3(2.4)); if(uMirS.z<0.01) return sky; vec2 u=gl_FragCoord.xy*uMirS.xy; u.x=1.0-u.x; u+=push; return mix(sky,min(textureLod(uMir,clamp(u,vec2(0.004),vec2(0.996)),rough).rgb,vec3(1.7)),uMirS.z); }`
      )
      .replace('#include <opaque_fragment>', AIR)
      .replace('#include <fog_fragment>', '')
      .replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\n/* the low sun on wet stone: a sheen, never so bright that it hides a runner */ reflectedLight.directSpecular=min(reflectedLight.directSpecular*road*0.11,vec3(0.62,0.52,0.38)); reflectedLight.indirectSpecular*=0.0; reflectedLight.directDiffuse*=1.0-lake; reflectedLight.indirectDiffuse*=1.0-lake;'
      )
      .replace(
        '#include <map_fragment>',
        `
        float ax=abs(vT.x), far=length(vViewPosition), road=1.0-step(4.8,ax), lake=(1.0-road)*step(vT.y,uLake);
        /* in the mirror itself only the shore is wanted */
        if(uMirS.w>0.5&&(road>0.5||lake>0.5)) discard;
        vec2 gx=dFdx(vG), gy=dFdy(vG); vec3 nz=texture2D(uNoise,vG*0.0625).rgb, nf=texture2D(uNoise,vG*0.6875).rgb;
        vec3 gc=vec3(0.0); vec2 lean=vec2(0.0); float ro=0.9, film=0.0, pool=0.0, gap=0.0;
        if(road>0.5){
          /* two slabs to a lane, two and a half metres long, every other row half a slab further on */
          float col=floor(vT.x/1.25+20.0), odd=mod(col,2.0), sl=vG.y*8.0+odd*1.28, row=floor(sl/2.56), id=hs(vec2(col,mod(row,200.0))), id2=hs(vec2(col+7.0,mod(row,200.0)+31.0));
          vec2 e=vec2(fract(vT.x/1.25+20.0)*1.25,fract(sl/2.56)*2.56), d=min(e,vec2(1.25,2.56)-e); if(ax>3.75) d.x=min(e.x,ax>4.8?0.0:9.0); float w=max(fwidth(vT.x),length(gy)*8.0)*0.7, near=min(d.x,d.y);
          gap=(1.0-smoothstep(0.008,0.02+w,near))*clamp(0.03/(w+0.004),0.0,1.0);
          vec2 at=vG*(2.4+0.5*id)+vec2(id,id2)*5.0; vec3 t=textureGrad(uTA1,at,gx*2.6,gy*2.6).rgb; vec4 q=textureGrad(uTA2,at,gx*2.6,gy*2.6);
          gc=t*uPath*mix(vec3(0.80,0.79,0.80),vec3(1.16,1.10,1.02),id)*(0.86+0.28*nf.g);
          /* every third slab or so is of a darker, bluer stone */
          gc=mix(gc,gc*vec3(0.60,0.66,0.74),step(0.7,id2)*0.75);
          film=smoothstep(0.34,0.66,nz.r*0.6+nf.b*0.4); pool=smoothstep(0.60,0.66,texture2D(uNoise,vG*0.21+0.37).g+(nf.r-0.5)*0.14);
          lean=(q.xy*2.0-1.0)*mix(0.42,0.12,film)*(1.0-pool)+(vec2(id,id2)-0.5)*0.016*(1.0-pool);
          /* worn edges */
          vec2 bev=smoothstep(vec2(0.07),vec2(0.0),d)*sign(e-vec2(0.625,1.28)); lean+=bev*0.35*smoothstep(0.12,0.01,w)*(1.0-pool*0.6);
          /* the line between two lanes: a strip of dark stone let into the slabs */
          float ln=smoothstep(0.075+w,0.055,abs(ax-1.25)); gc=mix(gc,vec3(0.030,0.034,0.042),ln*0.85);
          gc*=1.0-0.8*gap; gc*=mix(1.0,0.66,film)*mix(1.0,0.62,pool); ro=mix(mix(0.62,0.34,film)*(0.7+0.5*q.z),0.08,pool);
        } else if(lake<0.5){
          float cliff=smoothstep(0.86,0.66,vSl+(nz.b-0.5)*0.24+(nf.r-0.5)*0.16), sno=smoothstep(uSnowA-9.0,uSnowA+9.0,vT.y+(nz.g-0.5)*24.0+(nz.b-0.5)*9.0)*smoothstep(0.40,0.70,vSl+(nz.r-0.5)*0.3+(nf.r-0.5)*0.25);
          float big=step(70.0,far); vec2 ru=vec2(vG.y+vG.x*0.3,vT.y*0.125)*mix(1.0,0.21875,big); vec3 g=textureGrad(uTA3,vG*1.25,gx*1.25,gy*1.25).rgb*uVerge, r=texture2D(uTA5,ru).rgb*uStrC; vec2 n=mix(texture2D(uTA4,vG*1.25).xy,texture2D(uTA6,ru).xy*1.0,cliff)*2.0-1.0;
          /* stones and sand along the waterline, wet at its foot */
          float bank=smoothstep(1.6,0.2,vT.y-uLake+(nf.g-0.5)*1.4); g=mix(g,vec3(0.30,0.27,0.23)*(0.6+0.7*nf.r),bank); g*=1.0-0.55*smoothstep(0.35,0.0,vT.y-uLake);
          gc=mix(mix(g,r,cliff),vec3(0.80,0.85,0.93)*(0.86+0.22*nf.g),sno); lean=n*mix(0.9,1.7,cliff)*(1.0-0.6*sno); gc*=mix(vec3(1.07,1.0,0.9),vec3(0.93,1.0,1.07),smoothstep(0.3,0.7,nz.g))*mix(0.78,1.16,smoothstep(0.2,0.8,nz.b*0.7+nf.b*0.3));
        }
        diffuseColor.rgb*=gc;`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=max(ro,0.12);')
      .replace('#include <normal_fragment_maps>', 'normal=normalize(normal+(viewMatrix*vec4(lean.x,0.0,-lean.y,0.0)).xyz);')
      .replace(
        '#include <emissivemap_fragment>',
        `
        vec3 vd=normalize(vViewPosition);
        if(road>0.5){
          vec3 up=normalize((viewMatrix*vec4(lean.x*0.5,1.0,-lean.y*0.5,0.0)).xyz); float c=saturate(dot(up,vd)), wet=max(film*0.72,pool), fr=(0.035+0.965*pow(1.0-c,5.0))*mix(0.34,1.0,wet)*(1.0-0.75*gap);
          vec3 rw=inverseTransformDirection(reflect(-vd,up),viewMatrix); rw.y=abs(rw.y);
          float soft=mix(mix(4.2,2.0,film),0.3,pool), k=1.0/(1.0+far*0.07);
          totalEmissiveRadiance+=seen(vec2(-lean.x,lean.y)*mix(0.10,0.02,pool)*k,soft,rw)*fr*uRefK;
        }
        if(lake>0.5){
          /* here and there a breath of wind roughens it; everywhere else it lies as still as glass */
          float puff=smoothstep(0.52,0.74,texture2D(uNoise,vG*0.047+vec2(uTime*0.004,uTime*0.0026)).g), a=mix(0.005,0.045,puff)*(0.8+0.2*uWind);
          vec2 wv=texture2D(uNoise,vG*0.6875+vec2(uTime*0.022,-uTime*0.016)).rg+texture2D(uNoise,vG.yx*1.75-vec2(uTime*0.03,uTime*0.024)).gb+(texture2D(uNoise,vG*4.5+vec2(-uTime*0.07,uTime*0.05)).rb-0.5)*0.7*smoothstep(45.0,8.0,far)-1.0;
          wv*=a; vec3 wn=normalize((viewMatrix*vec4(wv.x,1.0,-wv.y,0.0)).xyz); float c=saturate(dot(wn,vd)), fr=0.022+0.978*pow(1.0-c,5.0); vec3 rw=inverseTransformDirection(reflect(-vd,wn),viewMatrix); rw.y=abs(rw.y);
          /* the slope a wave has over the width of a pixel far away blurs what it mirrors */
          float k=1.0/(1.0+far*0.03), low=2.0*(-uLake)*projectionMatrix[1][1]*0.5/max(vFogDepth,2.0);
          vec3 m=seen(vec2(-wv.x,wv.y*2.4)*1.5*k+vec2(0.0,-low),0.4+puff*2.2+min(far*0.006,1.0),rw);
          float deep=clamp((uLake-vT.y)*0.42,0.0,1.0); vec3 body=mix(vec3(0.075,0.150,0.135),vec3(0.010,0.050,0.066),deep)*(uHazeC*0.5+uTopC*0.6+0.12)*uDim;
          totalEmissiveRadiance+=body*(1.0-fr)+m*fr*uRefK;
        }`
      )
      .replace(
        'varying vec2 vG; varying vec2 vT; varying float vSl; ',
        'uniform mat4 projectionMatrix; varying vec2 vG; varying vec2 vT; varying float vSl; '
      );
  };
  gm.customProgramCacheKey = () => 'causeway';
  return gm;
}
