import * as THREE from 'three';
import { TOUCH } from '../core/device.js';
import { smooth } from '../core/helpers.js';
import { lite } from '../core/quality.js';
import { perf } from './performance.js';
import { U, stage } from './stage.js';
import { mirror } from './mirror.js';
import { look } from '../world/look.js';
import { river } from '../world/rivers.js';

export const post = {
  rt: null,
  scale: 1,
  sx: 1,
  sy: 1,
  a: null,
  b: null,
  r: null,
  ca: 0,
  vig: 0,
  blur: 0,
  sun: new THREE.Vector3(),
  sunK: 0,
  init() {
    mirror.init();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.scene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.uSc = { value: new THREE.Vector2(1, 1) };
    this.uPx = { value: new THREE.Vector2(1, 1) };
    const vs = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.0,1.0); }',
      /* one broken pixel (a division by nought somewhere) would spread through the glow and black out the whole picture */
      OK = 'vec3 OK(vec3 c){ return c.r+c.g+c.b>=0.0&&c.r+c.g+c.b<1e5?c:vec3(0.0); }\n',
      T = () => ({ value: null }),
      N = (v = 0) => ({ value: v }),
      mk = (fs, u) =>
        new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: OK + fs, uniforms: u, depthTest: false, depthWrite: false });
    this.mBright = mk(
      'uniform sampler2D uT; varying vec2 vU; uniform vec2 uSc; void main(){ vec3 c=min(OK(texture2D(uT,vU*uSc).rgb),vec3(6.0)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(0.9,1.8,l),1.0); }',
      { uT: T(), uSc: this.uSc }
    );
    this.mBlur = mk(
      'uniform sampler2D uT; uniform vec2 uD; varying vec2 vU; void main(){ vec3 c=texture2D(uT,vU).rgb*0.227; c+=(texture2D(uT,vU+uD*1.385).rgb+texture2D(uT,vU-uD*1.385).rgb)*0.316; c+=(texture2D(uT,vU+uD*3.231).rgb+texture2D(uT,vU-uD*3.231).rgb)*0.0703; gl_FragColor=vec4(c,1.0); }',
      { uT: T(), uD: N(new THREE.Vector2()) }
    );
    /* god rays: smear the sky around the sun outwards; anything dark in front carves a shaft */
    this.mRays = mk(
      `uniform sampler2D uT; uniform vec2 uS,uSc; uniform float uAs; varying vec2 vU; void main(){ vec2 d=(uS-vU)*0.82/float(TAPS); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(0.0671,0.00584)))); vec2 p=vU+d*j; vec3 c=vec3(0.0); float w=1.0; for(int i=0;i<TAPS;i++){ vec2 e=(p-uS)*vec2(uAs,1.0); vec3 t=clamp(OK(texture2D(uT,clamp(p,0.002,0.998)*uSc).rgb)-0.3,0.0,1.3); c+=t*w*exp(-dot(e,e)*9.0); w*=DECAY; p+=d; } gl_FragColor=vec4(c/float(TAPS),1.0); }`,
      { uT: T(), uSc: this.uSc, uS: N(new THREE.Vector2()), uAs: N(1) }
    );
    this.mCopy = mk(
      'uniform sampler2D uT; varying vec2 vU; uniform vec2 uSc; void main(){ gl_FragColor=vec4(OK(texture2D(uT,vU*uSc).rgb),1.0); }',
      {
        uT: T(),
        uSc: this.uSc
      }
    );
    /* the same picture smaller, and a small one laid softly over a larger: light that spreads wide without a wide blur */
    this.mLess = mk(
      'uniform sampler2D uT; uniform vec2 uD; varying vec2 vU; void main(){ gl_FragColor=vec4((texture2D(uT,vU+uD).rgb+texture2D(uT,vU-uD).rgb+texture2D(uT,vU+vec2(uD.x,-uD.y)).rgb+texture2D(uT,vU+vec2(-uD.x,uD.y)).rgb)*0.25,1.0); }',
      { uT: T(), uD: N(new THREE.Vector2()) }
    );
    this.mMore = mk(
      'uniform sampler2D uT; uniform vec2 uD; uniform float uK; varying vec2 vU; void main(){ vec3 c=texture2D(uT,vU).rgb*0.25; c+=(texture2D(uT,vU+vec2(uD.x,0.0)).rgb+texture2D(uT,vU-vec2(uD.x,0.0)).rgb+texture2D(uT,vU+vec2(0.0,uD.y)).rgb+texture2D(uT,vU-vec2(0.0,uD.y)).rgb)*0.125; c+=(texture2D(uT,vU+uD).rgb+texture2D(uT,vU-uD).rgb+texture2D(uT,vU+vec2(uD.x,-uD.y)).rgb+texture2D(uT,vU+vec2(-uD.x,uD.y)).rgb)*0.0625; gl_FragColor=vec4(c*uK,1.0); }',
      { uT: T(), uD: N(new THREE.Vector2()), uK: N(1) }
    );
    this.mMore.blending = THREE.CustomBlending;
    this.mMore.blendSrc = this.mMore.blendDst = THREE.OneFactor;
    this.mMore.transparent = true;
    this.mRays.defines = TOUCH ? { TAPS: 11, DECAY: '0.9' } : { TAPS: 20, DECAY: '0.945' };
    this.mOut = mk(
      `uniform sampler2D uT,uB,uR; uniform float uCA,uV,uBl,uRy,uFl,uSat,uTm,uGr,uBK,uAs; uniform vec2 uS,uSc,uPx; uniform vec3 uLift,uGain,uFC; varying vec2 vU;
      vec3 S(vec2 p){ return OK(texture2D(uT,min(p*uSc,uSc-uPx)).rgb); }
      #ifdef FXAA
      float L(vec3 c){ float l=dot(c,vec3(0.299,0.587,0.114)); return l/(1.0+l); }
      /* edges found from four diagonal neighbours, then softened along their own direction */
      vec3 edge(vec2 q){ vec2 o=uPx; vec3 M=texture2D(uT,q).rgb; float m=L(M),nw=L(texture2D(uT,q+vec2(-1.0,-1.0)*o).rgb),ne=L(texture2D(uT,q+vec2(1.0,-1.0)*o).rgb),sw=L(texture2D(uT,q+vec2(-1.0,1.0)*o).rgb),se=L(texture2D(uT,q+o).rgb); float lo=min(m,min(min(nw,ne),min(sw,se))),hi=max(m,max(max(nw,ne),max(sw,se))); if(hi-lo<max(0.02,hi*0.11)) return M;
        vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float k=1.0/(min(abs(d.x),abs(d.y))+max((nw+ne+sw+se)*0.03,0.008)); d=clamp(d*k,-6.0,6.0)*o; vec3 A=0.5*(texture2D(uT,q-d*0.1667).rgb+texture2D(uT,q+d*0.1667).rgb),B=A*0.5+0.25*(texture2D(uT,q-d*0.5).rgb+texture2D(uT,q+d*0.5).rgb); float b=L(B); return b<lo||b>hi?A:B; }
      #endif
      float blob(vec2 p,vec2 c,float r){ vec2 e=(p-c)*vec2(uAs,1.0); return smoothstep(r,0.0,length(e)); }
      void main(){ vec2 d=vU-0.5; float r=dot(d,d); vec3 c;
      if(uBl>0.002){ c=vec3(0.0); float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9,78.2)))*43758.5); for(int i=0;i<6;i++){ float k=1.0-uBl*r*2.2*(float(i)+j)/6.0; c+=S(vec2(0.5,0.46)+(vU-vec2(0.5,0.46))*k); } c/=6.0; }
      #ifdef FXAA
      else c=OK(edge(min(vU*uSc,uSc-uPx*2.0)));
      #else
      else c=S(vU);
      #endif
      if(uCA>0.001){ vec2 o=d*r*uCA; c.r=mix(c.r,S(vU+o).r,0.8); c.b=mix(c.b,S(vU-o).b,0.8); }
      c+=texture2D(uB,vU).rgb*uBK; c+=texture2D(uR,vU).rgb*uRy;
      if(uFl>0.002){ vec2 ax=vec2(0.5)-uS; vec3 f=vec3(0.0); f+=uFC*blob(vU,uS+ax*0.55,0.045)*0.06; f+=uFC*blob(vU,uS+ax*1.25,0.09)*0.025; float h=abs(length((vU-uS-ax*2.0)*vec2(uAs,1.0))-0.21); f+=vec3(0.5,0.7,1.0)*smoothstep(0.03,0.0,h)*0.008; f+=uFC*exp(-abs(vU.y-uS.y)*150.0)*exp(-abs(vU.x-uS.x)*uAs*2.6)*0.1; c+=f*uFl; }
      if(uGr>0.0){ vec3 g=c; float l=dot(g,vec3(0.2126,0.7152,0.0722)); g=mix(vec3(l),g,uSat); g=0.2*pow(max(g,0.0)/0.2,vec3(1.09)); g=g*uGain+uLift*(1.0-smoothstep(0.0,0.5,l)); c=mix(c,g,uGr); }
      c*=1.0-r*(0.62+uV); gl_FragColor=vec4(c,1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      if(uGr>0.0){ float g=fract(sin(dot(gl_FragCoord.xy+fract(uTm)*91.7,vec2(12.9898,78.233)))*43758.5453); gl_FragColor.rgb+=(g-0.5)*0.012*uGr; }
      }`,
      {
        uT: T(),
        uSc: this.uSc,
        uPx: this.uPx,
        uB: T(),
        uR: T(),
        uCA: N(),
        uV: N(),
        uBl: N(),
        uRy: N(),
        uFl: N(),
        uSat: N(1),
        uTm: N(),
        uGr: N(1),
        uBK: N(),
        uAs: N(1),
        uS: N(new THREE.Vector2()),
        uLift: N(new THREE.Color()),
        uGain: N(new THREE.Color(1, 1, 1)),
        uFC: N(new THREE.Color())
      }
    );
    /* with and without edge smoothing: both are built while the game loads, so changing over costs nothing */
    this.plain = this.mOut;
    this.smooth = new THREE.ShaderMaterial({
      vertexShader: vs,
      fragmentShader: this.plain.fragmentShader,
      uniforms: this.plain.uniforms,
      defines: { FXAA: 1 },
      depthTest: false,
      depthWrite: false
    });
  },
  size(w, h, aa) {
    const ms = aa && !lite();
    this.iter = lite() ? 2 : 3;
    this.mOut = aa && !ms ? this.smooth : this.plain;
    if (this.rt && this.rt.width === w && this.rt.height === h && this.rt.samples === (ms ? 4 : 0)) return;
    [this.rt, this.a, this.b, this.r, this.prev, ...(this.wide || [])].forEach((t) => t && t.dispose());
    this.rt = this.a = this.b = this.r = this.prev = this.wide = null;
    U.uScr.value = null;
    U.uScrK.value = 0;
    /* R11F_G11F_B10F is half the memory traffic of RGBA16F; fall back where it cannot be drawn to */
    const gl = stage.renderer.getContext();
    if (this.packed === undefined) {
      this.packed = false;
      if (gl.getExtension('EXT_color_buffer_float')) {
        const t = gl.createTexture(),
          f = gl.createFramebuffer();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, 4, 4, 0, gl.RGB, gl.HALF_FLOAT, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        this.packed = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(f);
        gl.deleteTexture(t);
        stage.renderer.resetState();
      }
    }
    const o = Object.assign(
        { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter },
        this.packed ? { format: 'RGB', internalFormat: 'R11F_G11F_B10F' } : {}
      ),
      sm = () => new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), Object.assign({ depthBuffer: false }, o));
    this.rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: ms ? 4 : 0 }, o));
    this.a = sm();
    this.b = sm();
    this.r = sm();
    /* three smaller steps for the wide glow of the race land; made when they are first needed */
    this.steps = () =>
      (this.wide ||= [3, 4, 5].map(
        (k) => new THREE.WebGLRenderTarget(Math.max(1, w >> k), Math.max(1, h >> k), Object.assign({ depthBuffer: false }, o))
      ));
    mirror.size(w, h, o);
    /* what water mirrors: the frame before this one, at a third of the size */
    this.prev = new THREE.WebGLRenderTarget(Math.max(1, (w / 3) | 0), Math.max(1, (h / 3) | 0), Object.assign({ depthBuffer: false }, o));
    this.setScale(this.scale);
  },
  /* both versions of the last step are built now, whichever the settings use */
  warm() {
    const now = this.mOut;
    for (const m of [this.plain, this.smooth]) {
      this.mOut = m;
      this.render();
    }
    this.mOut = now;
    /* steps that only some views need: sun rays and the mirror in water */
    this.mRays.uniforms.uT.value = this.mCopy.uniforms.uT.value = this.rt.texture;
    this.pass(this.mRays, this.r);
    this.pass(this.mCopy, this.prev);
    stage.renderer.setRenderTarget(null);
  },
  /* pictures nobody will see, drawn only to have everything ready: as small as a stamp */
  small(f) {
    const { viewport, scissor } = this.rt;
    viewport.set(0, 0, 16, 16);
    scissor.set(0, 0, 16, 16);
    this.rt.scissorTest = true;
    try {
      f();
    } finally {
      this.setScale(this.scale);
    }
  },
  /* dynamic resolution without reallocating anything: draw into a corner of the buffer and read back only that corner */
  setScale(k) {
    this.scale = k;
    if (!this.rt) return;
    const w = Math.max(2, Math.round(this.rt.width * k)),
      h = Math.max(2, Math.round(this.rt.height * k));
    this.rt.viewport.set(0, 0, w, h);
    this.rt.scissor.set(0, 0, w, h);
    this.rt.scissorTest = k < 1;
    this.uSc.value.set(w / this.rt.width, h / this.rt.height);
    this.uPx.value.set(1 / this.rt.width, 1 / this.rt.height);
  },
  pass(m, t) {
    this.quad.material = m;
    stage.renderer.setRenderTarget(t);
    stage.renderer.render(this.scene, this.cam);
  },
  blurInto(t, n) {
    const u = this.mBlur.uniforms;
    for (let i = 0; i < n; i++) {
      const s = 1 + i * 1.7;
      u.uT.value = t.texture;
      u.uD.value.set(s / t.width, 0);
      this.pass(this.mBlur, this.b);
      u.uT.value = this.b.texture;
      u.uD.value.set(0, s / t.height);
      this.pass(this.mBlur, t);
    }
  },
  /* soft light: the glow is made smaller three times and each step is laid back over the one before it */
  spread(k) {
    const L = [this.a, ...this.steps()],
      d = this.mLess.uniforms,
      u = this.mMore.uniforms,
      r = stage.renderer,
      auto = r.autoClear;
    for (let i = 1; i < L.length; i++) {
      d.uT.value = L[i - 1].texture;
      d.uD.value.set(1 / L[i - 1].width, 1 / L[i - 1].height);
      this.pass(this.mLess, L[i]);
    }
    r.autoClear = false;
    for (let i = L.length - 1; i > 0; i--) {
      u.uT.value = L[i].texture;
      u.uD.value.set(1 / L[i].width, 1 / L[i].height);
      u.uK.value = k;
      this.pass(this.mMore, L[i - 1]);
    }
    r.autoClear = auto;
  },
  /* another scene through the same glow, colours and edge smoothing: the reward room (render/vault.js) */
  show(scene, camera, bloom = 0.8) {
    if (!this.rt) return;
    const q = perf.soft,
      u = this.mOut.uniforms;
    stage.renderer.setRenderTarget(this.rt);
    stage.renderer.render(scene, camera);
    if (q.bloom > 0.01) {
      this.mBright.uniforms.uT.value = this.rt.texture;
      this.pass(this.mBright, this.a);
      this.blurInto(this.a, this.iter);
    }
    u.uT.value = this.rt.texture;
    u.uB.value = this.a.texture;
    u.uBK.value = q.bloom > 0.01 ? bloom : 0;
    u.uRy.value = u.uFl.value = u.uCA.value = u.uBl.value = 0;
    u.uV.value = 0.35;
    u.uAs.value = camera.aspect;
    u.uGr.value = q.grade;
    u.uSat.value = 1.06;
    u.uLift.value.set(0x05070c);
    u.uGain.value.set(0xffffff);
    u.uTm.value = U.uTime.value;
    this.pass(this.mOut, null);
  },
  render() {
    if (!this.rt) return;
    const q = perf.soft,
      u = this.mOut.uniforms,
      as = stage.camera.aspect;
    mirror.draw(this.rt.viewport);
    stage.renderer.setRenderTarget(this.rt);
    stage.renderer.render(stage.scene, stage.camera);
    /* only while there is water about, if only in puddles */
    U.uScrK.value = 0;
    if (q.reflect > 0.01 && (river.now || U.uWatA.value || U.uWatB.value || U.uWet.value > 0.25)) {
      this.mCopy.uniforms.uT.value = this.rt.texture;
      this.pass(this.mCopy, this.prev);
      U.uScr.value = this.prev.texture;
      U.uScrK.value = 1;
    }
    /* where the sun sits on screen, faded out as it leaves the frame */
    const s = this.sun.copy(look.dir).multiplyScalar(300).add(stage.camera.position).project(stage.camera),
      sx = s.x * 0.5 + 0.5,
      sy = s.y * 0.5 + 0.5,
      vis = s.z < 1 ? smooth(1.6 - Math.max(Math.abs(s.x), Math.abs(s.y))) : 0;
    if (q.bloom > 0.01) {
      this.mBright.uniforms.uT.value = this.rt.texture;
      this.pass(this.mBright, this.a);
      this.blurInto(this.a, mirror.on ? 1 : this.iter);
      if (mirror.on) this.spread(0.62);
    }
    if (q.rays * vis > 0.01) {
      const r = this.mRays.uniforms;
      r.uT.value = this.rt.texture;
      r.uS.value.set(sx, sy);
      r.uAs.value = as;
      this.pass(this.mRays, this.r);
      this.blurInto(this.r, 1);
    }
    u.uT.value = this.rt.texture;
    u.uB.value = this.a.texture;
    u.uBK.value = q.bloom > 0.01 ? q.bloom * 0.6 : 0;
    u.uR.value = this.r.texture;
    u.uRy.value = q.rays * vis > 0.01 ? q.rays * vis * 0.5 : 0;
    u.uFl.value = q.rays ? q.rays * vis * (0.5 + 0.5 * smooth(1.2 - Math.abs(s.y))) : 0;
    u.uS.value.set(sx, sy);
    u.uAs.value = as;
    u.uFC.value.copy(look.sun).multiplyScalar(look.glare);
    u.uGr.value = q.grade;
    u.uSat.value = look.sat;
    u.uLift.value.copy(look.lift);
    u.uGain.value.copy(look.gain);
    u.uTm.value = U.uTime.value;
    u.uCA.value = this.ca;
    u.uV.value = this.vig;
    u.uBl.value = this.blur * q.blur;
    this.pass(this.mOut, null);
  }
};
