import * as THREE from 'three';
import { BIOMES, NB } from '../data/biomes.js';
import { U, stage } from '../render/stage.js';
import { silhouette } from '../render/textures.js';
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
        uNoise: U.uNoise
      },
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform sampler2D uNoise; uniform float uTime,uHead,uPitch; uniform vec3 uTop,uHaze,uSun,uDir,uCloud; uniform vec4 uP; varying vec3 vD;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float n(vec2 p){ return texture2D(uNoise,p*0.11).b; }
      float fb(vec2 p){ return texture2D(uNoise,p*0.14).r*0.62+texture2D(uNoise,p*0.37+0.3).g*0.38; }
      void main(){
        vec3 d=normalize(vD); float s=max(dot(d,uDir),0.0); d=normalize(d+vec3(0.0,uPitch,0.0)); float y=max(d.y,0.0);
        vec3 c=mix(uHaze,uTop,pow(smoothstep(0.0,0.62,y),0.7));
        c+=uSun*(smoothstep(0.99955,0.99985,s)*11.0+pow(s,90.0)*0.45+pow(s,7.0)*0.2);
        vec2 q=d.xz/(d.y+0.16)+vec2(uHead*0.6,0.0);
        if(d.y>0.0){
          vec2 qq=q*1.25+vec2(uTime*0.012,uTime*0.02); float f0=fb(qq), cl=smoothstep(0.62-uP.x*0.35,0.95-uP.x*0.25,f0); float lit=clamp((f0-fb(qq+uDir.xz*0.35))*2.2+0.55,0.0,1.0);
          vec3 cc=mix(uCloud*0.42+uTop*0.25,uCloud+uSun*(0.25+pow(s,6.0)*1.2),lit); c=mix(c,cc,cl*smoothstep(0.02,0.2,y)*0.88);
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
export function buildSilhouettes() {
  for (let b = 0; b < NB; b++)
    for (let l = 0; l < 2; l++) {
      const R = l ? 470 : 600,
        g = new THREE.CylinderGeometry(R, R, 1, 48, 1, true);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.BackSide,
          uniforms: {
            uT: { value: silhouette(b, l) },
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
          fragmentShader: `uniform sampler2D uT; uniform vec3 uC,uHaze,uG; uniform float uA,uO,uL,uDim; uniform vec3 uTopC; uniform vec2 uE; varying vec2 vU;
        void main(){ vec3 hz=mix(uHaze,uTopC,pow(smoothstep(0.0,0.62,vU.y*uE.x+uE.y),0.7)); vec4 t=texture2D(uT,vec2(vU.x*3.0+uO,vU.y)); vec3 c=mix(uC*uDim*(0.55+0.45*t.r),hz,uL+(1.0-uL)*(1.0-smoothstep(0.0,0.5,vU.y))); c=mix(c,mix(vec3(0.93,0.96,1.0)*uDim,hz,uL*0.62),t.b*0.9); c+=uG*t.g*(1.0-t.b)*0.9; gl_FragColor=vec4(c,t.a*uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
        })
      );
      m.scale.y = l ? 115 : 180;
      m.position.y = m.scale.y / 2 - 30;
      m.renderOrder = -9 + l;
      m.frustumCulled = false;
      m.userData = { b, l, r: R, y: m.position.y };
      stage.scene.add(m);
      silMeshes.push(m);
    }
}
