import * as THREE from 'three';
import { of } from '../data/realms.js';
import { BIOMES, NB } from '../data/biomes.js';
import { U, stage } from '../render/stage.js';
import { TEX, silhouette } from '../render/textures.js';
import { silMeshes } from './terrain.js';

export function buildSky() {
  stage.sky = new THREE.Mesh(
    new THREE.SphereGeometry(760, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: U.uTime,
        uTop: { value: new THREE.Color() },
        uHaze: { value: new THREE.Color() },
        uSun: { value: new THREE.Color() },
        uDir: { value: new THREE.Vector3() },
        uCloud: { value: new THREE.Color() },
        uP: { value: new THREE.Vector4() },
        uHead: { value: 0 },
        uPitch: { value: 0 },
        uNoise: U.uNoise,
        uDay: { value: TEX.sky_day.normal },
        uWild: { value: TEX.sky_wild.normal },
        /* how much of each of the four photographed skies is overhead */
        uK: { value: new THREE.Vector4(1, 0, 0, 0) },
        uMoon: { value: 0 }
      },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uNoise,uDay,uWild; uniform vec4 uK; uniform float uMoon; uniform float uTime,uHead,uPitch; uniform vec3 uTop,uHaze,uSun,uDir,uCloud; uniform vec4 uP; varying vec3 vD;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n(vec2 p){ return texture2D(uNoise,p*0.11).b; }
      void main(){
        vec3 d=normalize(vD); float s=max(dot(d,uDir),0.0), full=uMoon; d=normalize(d+vec3(0.0,uPitch,0.0)); float y=max(d.y,0.0);
        vec3 c=mix(uHaze,uTop,pow(smoothstep(0.0,0.62,y),0.7)); vec2 q=d.xz/(d.y+0.16)+vec2(uHead*0.6,0.0);
        /* photographs of clouds, taken apart into how dense they are and how much light they catch, and lit again by this land's
           own sun and air */
        vec2 u=vec2(0.5+(atan(d.x,-d.z)+uHead)*0.31831+uTime*0.0004,1.0-asin(min(y,0.86))*0.955);
        vec4 a=texture2D(uDay,u), b=texture2D(uWild,u);
        float cl=dot(vec4(a.r,a.b,b.r,b.b),uK), li=dot(vec4(a.g,a.a,b.g,b.a),uK);
        cl*=smoothstep(0.0,0.09,y)*(0.55+0.45*uP.x);
        float near=pow(s,20.0);
        vec3 dark=mix(uTop,uHaze,0.45)*0.4+uCloud*0.05, lit=uCloud*0.62+uSun*(0.1+near*0.8);
        /* the disc itself, and air that glows around it; a moon is wider and has its seas */
        float disc=mix(smoothstep(0.99982,0.99993,s)*26.0,smoothstep(0.9994,0.99948,s)*(3.4-2.3*smoothstep(0.3,0.75,n((d.xy-uDir.xy)*40.0+0.7))),full);
        c+=uSun*((pow(s,900.0)*2.2+pow(s,90.0)*0.4)*(1.0-0.75*full)+pow(s,7.0)*0.17);
        c=mix(c,mix(dark,lit,smoothstep(0.12,0.95,li)),cl*0.94);
        c+=uSun*disc*(1.0-cl*mix(0.85,0.55,full));
        if(d.y>0.0){
          if(uP.y>0.01){ vec2 sp=d.xz/(1.0+d.y)*70.0; float st=h(floor(sp)); vec2 sf=fract(sp)-0.5;
          c+=vec3(0.8,0.95,1.0)*step(0.972,st)*smoothstep(0.24,0.0,length(sf))*uP.y*(0.6+0.4*sin(uTime*2.0+st*600.0))*smoothstep(0.1,0.35,y)*(1.0-cl); }
          if(uP.z>0.01){ float w=q.x*0.9+sin(q.y*0.8+uTime*0.12)*0.7; float a=pow(n(vec2(w*1.7,uTime*0.1+q.y*0.15)),3.0)*smoothstep(0.14,0.3,y)*smoothstep(0.85,0.35,y);
          c+=mix(vec3(0.1,1.0,0.6),vec3(0.5,0.3,1.0),smoothstep(0.25,0.6,y))*a*uP.z*(0.7+0.3*sin(q.x*22.0))*0.9; }
        }
        c+=uP.w*vec3(1.0,0.22,0.04)*pow(1.0-y,9.0)*0.35;
        gl_FragColor=vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
    })
  );
  stage.sky.renderOrder = 2;
  stage.sky.frustumCulled = false;
  stage.scene.add(stage.sky);
}
/* which range stands far off and which nearer; the fungal forest and the sea have horizons of their own */
const RANGE = of('ridges'),
  FAR = [
    'alps',
    0,
    'alps',
    'alps',
    'hills',
    'alps',
    'alps',
    0,
    'alps',
    'hills',
    'alps',
    'alps',
    'hills',
    ...RANGE.map((r) => r[0]),
    'alps'
  ],
  NEAR = [
    'dunes',
    0,
    'alps',
    'hills',
    'hills',
    'alps',
    'hills',
    0,
    'hills',
    'hills',
    'hills',
    'hills',
    'hills',
    ...RANGE.map((r) => r[1]),
    'alps'
  ],
  /* how much snow lies on them */
  SNOW = [0.35, 0, 1, 0, 0, 1, 0.25, 0, 0.7, 0.4, 1, 1.3, 0, ...RANGE.map((r) => r[2]), 1.2];
export function buildSilhouettes() {
  for (let b = 0; b < NB; b++)
    for (let l = 0; l < 2; l++) {
      const kind = (l ? NEAR : FAR)[b],
        R = l ? 470 : 600,
        g = new THREE.CylinderGeometry(R, R, 1, 48, 1, true);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.BackSide,
          defines: kind ? { REAL: 1 } : {},
          uniforms: {
            uT: { value: kind ? TEX['ridge_' + kind].map : silhouette(b, l) },
            uSnow: { value: SNOW[b] * (l ? 0.4 : 1) },
            uTurn: { value: ((b * 0.37 + l * 0.5) * 7) % 1 },
            uSunC: U.uSunC,
            uC: { value: new THREE.Color(BIOMES[b].sil) },
            uHaze: { value: new THREE.Color() },
            uDim: U.uDim,
            uG: { value: new THREE.Color(BIOMES[b].glow) },
            uA: { value: 0 },
            uO: { value: 0 },
            uL: { value: l ? 0.42 : 0.7 },
            uTopC: U.uTopC,
            uE: { value: new THREE.Vector2((l ? 115 : 180) / R, -30 / R) }
          },
          vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
          fragmentShader: `uniform sampler2D uT; uniform vec3 uC,uHaze,uG,uSunC; uniform float uA,uO,uL,uDim,uSnow,uTurn; uniform vec3 uTopC; uniform vec2 uE; varying vec2 vU;
        void main(){
        #ifdef REAL
        vec3 hz=mix(uHaze,uTopC,pow(smoothstep(0.0,0.62,vU.y*uE.x+uE.y),0.7)); vec2 u=vec2(vU.x*3.0+uO+uTurn,1.0-vU.y); vec4 t=texture2D(uT,u); float w=fwidth(vU.y)*0.7; t.a=smoothstep(0.35,0.65,t.a);
        /* rock, snow where it can lie, and more air the further back a ridge stands */
        vec3 c=(uC*0.75+uSunC*0.1)*uDim*(0.1+0.95*t.r*t.r); c=mix(c,(vec3(0.62,0.7,0.82)*(0.3+0.5*t.r)+uSunC*t.r*0.8)*uDim,clamp(t.b*uSnow,0.0,1.0)); c=mix(c,hz,clamp(uL*(0.72+0.5*t.g)+(1.0-uL)*(1.0-smoothstep(0.05,0.55,vU.y)),0.0,1.0)); gl_FragColor=vec4(c,t.a*uA);
        #else
        vec3 hz=mix(uHaze,uTopC,pow(smoothstep(0.0,0.62,vU.y*uE.x+uE.y),0.7)); vec4 t=texture2D(uT,vec2(vU.x*3.0+uO,vU.y)); vec3 c=mix(uC*uDim*(0.55+0.45*t.r),hz,uL+(1.0-uL)*(1.0-smoothstep(0.0,0.5,vU.y))); c=mix(c,mix(vec3(0.93,0.96,1.0)*uDim,hz,uL*0.62),t.b*0.9); c+=uG*t.g*(1.0-t.b)*0.9; gl_FragColor=vec4(c,t.a*uA);
        #endif
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
        })
      );
      m.scale.y = kind === 'dunes' ? 62 : l ? 115 : 180;
      m.position.y = m.scale.y / 2 - 30;
      m.renderOrder = -9 + l;
      m.frustumCulled = false;
      m.userData = { b, l, r: R, y: m.position.y };
      stage.scene.add(m);
      silMeshes.push(m);
    }
}
