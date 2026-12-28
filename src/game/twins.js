import * as THREE from 'three';
import { SAVE } from '../core/save.js';
import { damp } from '../core/helpers.js';
import { p, state } from './state.js';
import { U, stage } from '../render/stage.js';

/* Mirage twins: the runner's own meshes drawn twice more, one draw call for each part, as thin blue light.
   They share every bone and fold with the runner, so they need no animation of their own. */
const SIDE = [-1.15, 1.15, -2.25],
  BACK = [0.55, 0.55, 1.1];
const off = new THREE.Matrix4();
const at = new THREE.Matrix4();
let gap = 0;

export const twins = {
  parts: [],
  look: '',
  build() {
    this.group = new THREE.Group();
    this.group.visible = false;
    stage.scene.add(this.group);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uA: { value: 0 } },
      vertexShader: `varying vec3 vN,vV; varying float vY; void main(){ vec4 w=instanceMatrix*vec4(position,1.0); vY=w.y; vec4 mv=viewMatrix*w; vN=normalize(mat3(viewMatrix)*mat3(instanceMatrix)*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: `uniform float uTime,uA; varying vec3 vN,vV; varying float vY; void main(){ float f=1.0-abs(dot(normalize(vN),normalize(vV))); float s=0.75+0.25*sin(vY*30.0-uTime*7.0); gl_FragColor=vec4(vec3(0.3,0.68,1.0)*(0.35+f*1.3)*s,(0.16+f*0.55)*uA);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
    });
  },
  /* the parts of whichever hero is running now */
  dress() {
    const look = SAVE.hero + '/' + SAVE.outfit;
    if (this.look === look) return;
    this.look = look;
    for (const q of this.parts) {
      this.group.remove(q.m);
      q.m.dispose();
    }
    this.parts = [];
    stage.nomad.root.updateMatrixWorld(true);
    stage.nomad.root.traverseVisible((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.normal) return;
      const m = new THREE.InstancedMesh(o.geometry, this.mat, SIDE.length);
      m.frustumCulled = false;
      m.renderOrder = 5;
      this.group.add(m);
      this.parts.push({ o, m });
    });
  },
  update() {
    const n = state === 'playing' ? p.twins : 0;
    this.mat.uniforms.uA.value = damp(this.mat.uniforms.uA.value, n ? 1 : 0, 7, 0.016);
    if (!n && this.mat.uniforms.uA.value < 0.03) {
      this.group.visible = false;
      gap = 0;
      return;
    }
    if (n) this.dress();
    this.group.visible = true;
    gap = damp(gap, 1, 6, 0.016);
    const count = Math.min(SIDE.length, Math.max(1, n));
    for (const { o, m } of this.parts) {
      m.count = count;
      for (let i = 0; i < count; i++) {
        off.makeTranslation(SIDE[i] * gap, 0, BACK[i]);
        m.setMatrixAt(i, at.multiplyMatrices(off, o.matrixWorld));
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
};
