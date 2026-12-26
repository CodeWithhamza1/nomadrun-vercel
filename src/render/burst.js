import * as THREE from 'three';
import { bend } from '../world/path.js';
import { clamp, rand } from '../core/helpers.js';
import { BEND_GLSL } from './shaders.js';
import { U, stage } from './stage.js';

/* Short-lived effect particles (dust kicks, bursts, geyser ash). They fade before they reach the camera: one spark right in
   front of it would cover the whole picture. */
export class Burst {
  constructor(n) {
    this.n = n;
    this.i = 0;
    this.p = Array.from({ length: n }, () => ({ l: 0, m: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, g: 0, a: 1 }));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.C = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.A);
    g.setAttribute('aC', this.C);
    g.instanceCount = n;
    const R = new Float32Array(n);
    for (let i = 0; i < n; i++) R[i] = Math.random();
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(R, 1));
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...bend, uNoise: U.uNoise, uSunC: U.uSunC },
        vertexShader: `${BEND_GLSL} attribute vec4 aP,aC; attribute float aR; varying vec2 vC; varying vec4 vK; varying float vR,vY; void main(){ vC=position.xy; vR=aR; vY=aP.y+position.y*aP.w; vec4 mv=bendView(modelViewMatrix*vec4(aP.xyz,1.0)); vK=vec4(aC.rgb,aC.a*smoothstep(1.4,5.5,-mv.z)); mv.xy+=position.xy*aP.w; gl_Position=projectionMatrix*mv; }`,
        fragmentShader: `uniform sampler2D uNoise; uniform vec3 uSunC; varying vec2 vC; varying vec4 vK; varying float vR,vY; void main(){ float n=texture2D(uNoise,vC*0.17+vec2(vR*7.0,vR*3.0)).r; float a=smoothstep(1.0,0.15,length(vC)+(n-0.5)*0.75)*smoothstep(-0.02,0.4,vY); gl_FragColor=vec4(vK.rgb*(0.72+0.5*n+0.2*vC.y)+uSunC*0.08*n,a*vK.a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    stage.scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, size, life, col, g = 0, a = 0.8, grow = 1) {
    const p = this.p[(this.i = (this.i + 1) % this.n)];
    Object.assign(p, { x, y, z, vx, vy, vz, s: size, l: life, m: life, g, a, grow });
    (p.c || (p.c = new THREE.Color())).set(col);
  }
  burst(x, y, z, n, col, sp, size, life, g = -8) {
    for (let i = 0; i < n; i++)
      this.add(
        x + rand(-0.4, 0.4),
        y + rand(-0.4, 0.4),
        z,
        rand(-sp, sp),
        rand(0.2, sp),
        rand(-sp, sp),
        size * rand(0.5, 1.3),
        life * rand(0.6, 1.2),
        col,
        g
      );
  }
  update(dt, dz) {
    const A = this.A.array,
      C = this.C.array;
    this.p.forEach((p, i) => {
      const k = i * 4;
      if (p.l <= 0) {
        A[k + 3] = 0;
        C[k + 3] = 0;
        return;
      }
      p.l -= dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.03, p.y + p.vy * dt);
      p.z += p.vz * dt + dz;
      const t = clamp(p.l / p.m, 0, 1);
      A[k] = p.x;
      A[k + 1] = p.y;
      A[k + 2] = p.z;
      A[k + 3] = p.s * (1 + (1 - t) * p.grow);
      C[k] = p.c.r;
      C[k + 1] = p.c.g;
      C[k + 2] = p.c.b;
      C[k + 3] = p.a * t;
    });
    this.A.needsUpdate = this.C.needsUpdate = true;
  }
}
