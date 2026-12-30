import { Mesh, STRIDE, type P2 } from "./mesh";
import { mx, mz, UNIT, ZERO } from "./places";
import { buildWorld, ROUTES, SIGN_WORDS, type Route, type World } from "./world";

/**
 * The 3D campus, drawn straight on WebGL2 with no library.
 *
 * Made for budget phones first. The campus is built in slices of a few
 * milliseconds, so nothing on screen ever waits for it. Everything that stands
 * still is one buffer, trees are instanced and simpler from far away, small
 * things are skipped when they would be a pixel. A frame is drawn only when
 * something changed, and a phone that cannot keep up is given less to do,
 * step by step, and remembered.
 */

export interface View {
  /** What the camera looks at, metres. */
  x: number;
  z: number;
  dist: number;
  /** Radians; 0 looks from Gate 1 down the campus. */
  yaw: number;
  pitch: number;
}

export interface MapOptions {
  /** Called after each drawn frame, to move labels and pins. */
  onFrame?: (m: CampusMap) => void;
  /** A tap, in plan units. */
  onTap?: (x: number, y: number, px: number, py: number) => void;
  /** Listens for fingers here instead: the canvas and the pins over it, so a drag may start on a pin. */
  touch?: HTMLElement;
  /** Carts, cars and people keep moving. Off for reduced motion. */
  alive?: boolean;
  /** The campus is on screen. */
  onReady?: () => void;
  /** The phone cannot draw it. */
  onFail?: () => void;
}

const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 t; layout(location=4) in vec4 inst;
uniform mat4 vp; uniform vec4 move; uniform vec3 paint; uniform int mode; uniform float grow;
out vec3 vn; out vec4 vc; out vec2 vt; out vec3 vp3; flat out float kind;
void main(){
  vec3 q=p; vec3 nn=n; vec4 cc=c;
  if(mode==1){ q=p*inst.z; float a=inst.w*6.28; float s=sin(a),k=cos(a); q.xz=mat2(k,s,-s,k)*q.xz; nn.xz=mat2(k,s,-s,k)*nn.xz; q.xz+=inst.xy; cc.a=c.a; vt=vec2(inst.w,p.y); }
  else if(mode==2){ q*=grow; float s=move.z,k=move.w; q.xz=mat2(k,s,-s,k)*q.xz+move.xy; nn.xz=mat2(k,s,-s,k)*nn.xz; if(c.r>.99&&c.g<.01&&c.b>.99) cc.rgb=paint; vt=t; }
  else vt=t;
  vn=nn; vc=cc; vp3=q; kind=floor(c.a*255.+.5);
  gl_Position=vp*vec4(q,1.);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vn; in vec4 vc; in vec2 vt; in vec3 vp3; flat in float kind;
uniform float night,time,far; uniform vec3 fog,eye; uniform sampler2D tex; uniform int pass;
out vec4 o;
float h2(vec2 q){ return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453); }
float rect(vec2 f,vec2 a,vec2 b,vec2 w){ vec2 s=smoothstep(a-w,a+w,f)*(1.-smoothstep(b-w,b+w,f)); return s.x*s.y; }
void main(){
  if(pass==1){ o=vec4(.09,.16,.30,mix(.23,.30,night)); return; }
  if(pass==2){ float g=vt.x*vt.x; o=vec4(vc.rgb*g*.62*night,1.); return; }
  if(pass==3){ float a=texture(tex,vt).a; o=vec4(mix(vec3(1.),vec3(.62,.68,.86),night),a*.92); return; }
  vec3 N=normalize(vn); vec3 col=vc.rgb; float glow=0.;
  vec3 S=normalize(vec3(-.52,.84,.40));
  float d=dot(N,S);
  float l= kind==6. ? .74+.16*step(.05,d)+.16*step(.62,d) : .77+.29*clamp(d,0.,1.);
  if(kind==6.){ vec3 a=vec3(.33,.64,.29),b=vec3(.47,.74,.33),e=vec3(.24,.55,.36); col = vt.x<.45?a:(vt.x<.8?b:e); }
  if(kind==1.||kind==2.||kind==3.){
    vec2 w=fwidth(vt)*.75; vec2 f=fract(vt); vec2 id=floor(vt);
    vec2 a,b; if(kind==1.){a=vec2(.17,.26);b=vec2(.83,.78);} else if(kind==2.){a=vec2(.24,.30);b=vec2(.76,.80);} else {a=vec2(.05,.07);b=vec2(.95,.93);}
    float m=rect(f,a,b,w); float full=(b.x-a.x)*(b.y-a.y); float blur=smoothstep(.35,.9,max(w.x,w.y)); m=mix(m,full,blur);
    if(kind==2.){ float bal=(1.-smoothstep(.12-w.y,.12+w.y,f.y))*(1.-blur); col=mix(col,vec3(.98,.74,.42),bal*.85); }
    float r=h2(id+floor(vp3.xz*.02+.5)*7.);
    vec3 glass=mix(vec3(.36,.66,.86),vec3(.60,.83,.95),clamp(f.y+.15*r,0.,1.));
    if(kind!=3.) glass=mix(glass,vec3(.27,.50,.70),.25);
    float on=step(.42,r)*night; glow=m*on;
    col=mix(col,mix(glass,vec3(1.,.80,.42),on),m);
  }
  if(kind==5.){ float k=sin(vp3.x*1.3+time*1.4)+sin(vp3.z*1.7-time*1.1+vp3.x*.6); col=mix(col,vec3(.72,.93,1.),smoothstep(1.25,1.5,k)*.75); }
  if(kind==9.) glow=night;
  if(kind!=6. && N.y<.5) l*=mix(.84,1.,smoothstep(0.,7.,vp3.y));
  col*=mix(vec3(.80,.84,.97),vec3(1.),clamp((l-.77)/.22,0.,1.))*mix(l,1.,.45);
  vec3 dark=mix(col,vec3(dot(col,vec3(.3,.55,.15))),.38)*vec3(.31,.38,.62)+vec3(.012,.022,.06);
  col=mix(col,mix(dark,vec3(1.,.82,.46),glow),night);
  col=mix(col,fog,smoothstep(far*.55,far,distance(eye,vp3)));
  o=vec4(col,1.);
}`;

const rad = (d: number) => (d * Math.PI) / 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
/** The shortest way round from one angle to another. */
const turn = (a: number, b: number) => a + (((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI);

// ---------- the campus, built once ----------

/** Lets taps, scrolling and React through. */
const breathe = () =>
  new Promise<void>((done) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      done();
    };
    c.port2.postMessage(0);
  });
let built: World | null = null;
let building: Promise<World> | null = null;
/** Builds the campus in the background; asking twice builds it once. */
export function warm(slice = 6): Promise<World> {
  if (built) return Promise.resolve(built);
  building ??= (async () => {
    const g = buildWorld();
    let t = performance.now();
    for (;;) {
      const step = g.next();
      if (step.done) return (built = step.value);
      if (performance.now() - t > slice) {
        await breathe();
        t = performance.now();
      }
    }
  })();
  return building;
}

// ---------- how much this phone can do ----------

/** Sharpness, and whether carts and people move, from best to lightest. */
const LEVELS = [
  { dpr: 2, alive: true, near: 620, fine: 900 },
  { dpr: 1.5, alive: true, near: 420, fine: 620 },
  { dpr: 1.15, alive: true, near: 260, fine: 420 },
  { dpr: 0.85, alive: false, near: 0, fine: 260 },
];
const LEVEL = "dockin-map-level";
function firstLevel(): number {
  try {
    // "level@day": after three days the phone gets another chance, a bad moment is not for ever.
    const [kept, day] = (localStorage.getItem(LEVEL) ?? "").split("@").map(Number);
    if (kept >= 0 && kept < LEVELS.length && Date.now() / 86400_000 - day < 3) return kept;
  } catch {
    /* private mode */
  }
  const gb = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  return gb <= 2 ? 2 : gb <= 4 || cores <= 4 ? 1 : 0;
}

export const MIN = 70;
export const MAX = 1500;

export class CampusMap {
  view: View;
  night = 0;
  width = 1;
  height = 1;
  /** False when the phone cannot draw it. */
  ok = true;

  private gl!: WebGL2RenderingContext;
  private prog!: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private parts: Record<string, { vao: WebGLVertexArrayObject; n: number }> = {};
  private treeCount = 0;
  private tex: WebGLTexture | null = null;
  private vp = new Float32Array(16);
  private eye = [0, 0, 0];
  private dirty = true;
  private raf = 0;
  private last = 0;
  private slow = 0;
  private level = firstLevel();
  private live = false;
  private dead = false;
  private touched = 0;
  private since = 0;
  private goal: View | null = null;
  private goalNight = 0;
  private glide = { x: 0, z: 0 };
  private touches = new Map<number, { x: number; y: number }>();
  private tap: { x: number; y: number; t: number } | null = null;
  private lastTap = { t: 0, x: 0, y: 0 };
  private hold: "" | "turn" | "tilt" = "";
  private pinch: { d: number; a: number; y: number; d0: number; a0: number; y0: number } | null = null;
  private off: (() => void)[] = [];
  private movers = ROUTES.map((r) => ({ r, ...measure(r) }));
  private clock = 0;
  private hidden = false;

  constructor(
    private canvas: HTMLCanvasElement,
    private opt: MapOptions = {},
  ) {
    this.view = { x: mx(380), z: mz(300), dist: 900, yaw: rad(-14), pitch: rad(52) };
    const gl = canvas.getContext("webgl2", { antialias: this.level < 2, stencil: true, alpha: false, powerPreference: "low-power" });
    if (!gl) {
      this.ok = false;
      return;
    }
    this.gl = gl;
    this.listen();
    this.resize();
    void this.start();
  }

  private get dpr() {
    return Math.min(LEVELS[this.level].dpr, window.devicePixelRatio || 1);
  }
  private get moving() {
    return !!this.opt.alive && LEVELS[this.level].alive;
  }

  // ---------- drawing ----------

  /** Shaders first (the phone compiles them on the side), then the campus, then one buffer at a time. */
  private async start() {
    try {
      const gl = this.gl;
      this.live = false;
      const make = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      const pr = gl.createProgram()!;
      const parts = [make(gl.VERTEX_SHADER, VS), make(gl.FRAGMENT_SHADER, FS)];
      parts.forEach((s) => gl.attachShader(pr, s));
      gl.linkProgram(pr);
      this.prog = pr;

      const w = await warm(8);
      for (const [k, m] of Object.entries({ ground: w.ground, shade: w.shade, glow: w.glow, solid: w.solid, fine: w.fine, signs: w.signs, tree: w.tree, treeFar: w.treeFar, ...shapes() })) {
        if (this.dead) return;
        this.parts[k] = this.upload(m as Mesh);
        await breathe();
      }
      const spots = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, spots);
      gl.bufferData(gl.ARRAY_BUFFER, w.trees, gl.STATIC_DRAW);
      for (const k of ["tree", "treeFar"]) {
        gl.bindVertexArray(this.parts[k].vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, spots);
        gl.enableVertexAttribArray(4);
        gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 16, 0);
        gl.vertexAttribDivisor(4, 1);
      }
      gl.bindVertexArray(null);
      this.treeCount = w.trees.length / 4;
      // The roof names are drawn once, in the app's own font if it is here soon.
      await Promise.race([document.fonts?.ready, new Promise((d) => setTimeout(d, 1000))]);
      if (this.dead) return;
      this.letters();
      await breathe();
      // Give a slow phone time to finish the shaders instead of making it wait on them.
      const side = gl.getExtension("KHR_parallel_shader_compile");
      for (let i = 0; side && i < 200 && !this.dead && !gl.getProgramParameter(pr, side.COMPLETION_STATUS_KHR); i++) await new Promise((d) => setTimeout(d, 16));
      if (this.dead) return;
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(parts[1]) || gl.getProgramInfoLog(pr) || "shader");
      for (const k of ["vp", "eye", "move", "paint", "mode", "night", "time", "far", "fog", "tex", "pass", "grow"]) this.u[k] = gl.getUniformLocation(pr, k);
      this.live = true;
      this.last = 0;
      this.touched = this.since = performance.now();
      this.wake();
      this.opt.onReady?.();
    } catch {
      if (!this.dead && !this.gl.isContextLost()) {
        this.ok = false;
        this.opt.onFail?.();
      }
    }
  }

  private upload(m: Mesh) {
    const gl = this.gl;
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, m.data(), gl.STATIC_DRAW);
    for (const [i, n, type, norm, at] of [
      [0, 3, gl.FLOAT, false, 0],
      [1, 3, gl.BYTE, true, 12],
      [2, 4, gl.UNSIGNED_BYTE, true, 16],
      [3, 2, gl.FLOAT, false, 20],
    ] as [number, number, number, boolean, number][]) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, type, norm, STRIDE, at);
    }
    gl.bindVertexArray(null);
    return { vao, n: m.n };
  }

  /** The names painted on the roofs. */
  private letters() {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1280;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.textAlign = "center";
    x.textBaseline = "middle";
    const font = (px: number) => (x.font = `800 ${px}px "Google Sans Flex", "Outfit", system-ui, sans-serif`);
    /** As big as fits its cell. */
    const write = (w: string, cx: number, cy: number, wide: number) => {
      font(100);
      font(Math.min(112, (100 * wide) / x.measureText(w).width));
      x.fillText(w, cx, cy + 6);
    };
    SIGN_WORDS.small.forEach((w, i) => write(w, (i % 8) * 128 + 64, Math.floor(i / 8) * 128 + 64, 112));
    SIGN_WORDS.wide.forEach((w, i) => write(w, (i % 4) * 256 + 128, 512 + Math.floor(i / 4) * 128 + 64, 236));
    const gl = this.gl;
    this.tex ??= gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    this.wake();
  }

  private camera() {
    const { x, z, dist, yaw, pitch } = this.view;
    const asp = this.width / this.height;
    const half = Math.max(Math.tan(rad(15)), Math.tan(rad(12.5)) / asp);
    const [cp, sp, cy, sy] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)];
    // Forward on the ground is +x turned by yaw.
    const f = [cp * cy, -sp, cp * sy];
    const r = [-sy, 0, cy];
    const up = [sp * cy, cp, sp * sy];
    const e = [x - f[0] * dist, -f[1] * dist, z - f[2] * dist];
    this.eye = e;
    const [n, fa] = [Math.max(2, dist * 0.12), dist * 5 + 1600];
    const dot = (a: number[]) => a[0] * e[0] + a[1] * e[1] + a[2] * e[2];
    const [sx, sY, A, B] = [1 / (half * asp), 1 / half, (fa + n) / (n - fa), (2 * fa * n) / (n - fa)];
    const m = this.vp;
    for (let i = 0; i < 3; i++) {
      m[i * 4] = r[i] * sx;
      m[i * 4 + 1] = up[i] * sY;
      m[i * 4 + 2] = -f[i] * A;
      m[i * 4 + 3] = f[i];
    }
    m[12] = -dot(r) * sx;
    m[13] = -dot(up) * sY;
    m[14] = dot(f) * A + B;
    m[15] = -dot(f);
    this.ray = { f, r, up, half, asp };
  }
  private ray = { f: [1, 0, 0], r: [0, 0, 1], up: [0, 1, 0], half: 0.3, asp: 1 };

  /** Metres to screen pixels; null when behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number; d: number } | null {
    const m = this.vp;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 1) return null;
    return { x: (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * this.width, y: (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * this.height, d: w };
  }
  /** Where on the plan a screen point lands, at height `h`, in metres. */
  ground(px: number, py: number, h = 0): P2 | null {
    const { f, r, up, half, asp } = this.ray;
    const [a, b] = [((px / this.width) * 2 - 1) * half * asp, (1 - (py / this.height) * 2) * half];
    const d = [0, 1, 2].map((i) => f[i] + r[i] * a + up[i] * b);
    if (d[1] > -0.02) return null;
    const t = (h - this.eye[1]) / d[1];
    return [this.eye[0] + d[0] * t, this.eye[2] + d[2] * t];
  }

  private draw() {
    const gl = this.gl;
    const lv = LEVELS[this.level];
    const n = this.night;
    this.camera();
    const fog = [0.87 + (0.07 - 0.87) * n, 0.93 + (0.12 - 0.93) * n, 0.9 + (0.25 - 0.9) * n];
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(fog[0], fog[1], fog[2], 1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.uniformMatrix4fv(this.u.vp, false, this.vp);
    gl.uniform3f(this.u.eye, this.eye[0], this.eye[1], this.eye[2]);
    gl.uniform1f(this.u.night, n);
    gl.uniform1f(this.u.time, this.clock % 1000);
    gl.uniform1f(this.u.far, this.view.dist * 1.7 + 1300);
    gl.uniform3f(this.u.fog, fog[0], fog[1], fog[2]);
    gl.uniform1i(this.u.tex, 0);
    const put = (k: string, pass = 0, mode = 0) => {
      gl.uniform1i(this.u.pass, pass);
      gl.uniform1i(this.u.mode, mode);
      gl.bindVertexArray(this.parts[k].vao);
      if (mode === 1) gl.drawArraysInstanced(gl.TRIANGLES, 0, this.parts[k].n, this.treeCount);
      else gl.drawArrays(gl.TRIANGLES, 0, this.parts[k].n);
    };
    // The ground is painted in order, like paper; then every shadow once.
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    put("ground");
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.STENCIL_TEST);
    gl.stencilFunc(gl.EQUAL, 0, 255);
    gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
    put("shade", 1);
    gl.disable(gl.STENCIL_TEST);
    if (n > 0.02) {
      gl.blendFunc(gl.ONE, gl.ONE);
      put("glow", 2);
    }
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    put("solid");
    if (this.view.dist < lv.fine) put("fine");
    put(this.view.dist < lv.near ? "tree" : "treeFar", 0, 1);
    for (const m of this.view.dist < 1250 ? this.movers : []) {
      const s = along(m, this.clock);
      gl.uniform4f(this.u.move, s.x, s.z, s.s, s.c);
      gl.uniform3f(this.u.paint, (m.r.color >> 16) / 255, ((m.r.color >> 8) & 255) / 255, (m.r.color & 255) / 255);
      // A little bigger than life, or nobody would see them.
      gl.uniform1f(this.u.grow, m.r.kind === "walk" ? 1.9 : 1.35);
      put(m.r.kind, 0, 2);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    put("signs", 3);
    gl.depthMask(true);
    gl.bindVertexArray(null);
    this.opt.onFrame?.(this);
  }

  // ---------- the loop ----------

  wake() {
    this.dirty = true;
    if (!this.raf && !this.hidden && !this.dead) this.raf = requestAnimationFrame(this.step);
  }
  private step = (t: number) => {
    this.raf = 0;
    const gap = t - (this.last || t - 16);
    const busy = this.touches.size > 0 || !!this.goal || Math.abs(this.glide.x) + Math.abs(this.glide.z) > 0.02 || Math.abs(this.goalNight - this.night) > 0.001;
    if (busy) this.touched = t;
    // Standing still, people and carts are happy with fewer frames; left alone, they rest and so does the battery.
    const stroll = this.moving && this.live && t - this.touched < 25_000;
    if (!busy && !this.dirty) {
      if (!stroll) return;
      if (gap < 38) {
        this.raf = requestAnimationFrame(this.step);
        return;
      }
    }
    const dt = Math.min(0.05, gap / 1000);
    this.last = t;
    // The first second does not count: the rest of the screen is still arriving.
    if (busy && t - this.since > 1200 && this.live && gap < 400) {
      // Behind for a third of a second: do less from now on, and remember it.
      this.slow = gap > 27 ? this.slow + gap : Math.max(0, this.slow - gap);
      if (this.slow > 420 && this.level < LEVELS.length - 1) {
        this.level++;
        this.slow = 0;
        try {
          localStorage.setItem(LEVEL, `${this.level}@${Math.floor(Date.now() / 86400_000)}`);
        } catch {
          /* private mode */
        }
        this.resize();
      }
    }
    this.clock += stroll || (busy && this.moving) ? dt : 0;
    if (this.goal) {
      const k = 1 - Math.exp(-dt * 5.2);
      const [v, g] = [this.view, this.goal];
      v.x += (g.x - v.x) * k;
      v.z += (g.z - v.z) * k;
      v.dist *= Math.pow(g.dist / v.dist, k);
      v.yaw += (g.yaw - v.yaw) * k;
      v.pitch += (g.pitch - v.pitch) * k;
      if (Math.hypot(g.x - v.x, g.z - v.z) < 0.3 && Math.abs(g.dist / v.dist - 1) < 0.003 && Math.abs(g.yaw - v.yaw) < 0.003) this.goal = null;
    } else if (!this.touches.size && Math.abs(this.glide.x) + Math.abs(this.glide.z) > 0.02) {
      this.view.x += this.glide.x * dt;
      this.view.z += this.glide.z * dt;
      const k = Math.exp(-dt * 5);
      this.glide.x *= k;
      this.glide.z *= k;
      if (Math.hypot(this.glide.x, this.glide.z) < this.view.dist * 0.01) this.glide = { x: 0, z: 0 };
    }
    this.night += (this.goalNight - this.night) * (1 - Math.exp(-dt * 4));
    if (Math.abs(this.goalNight - this.night) < 0.002) this.night = this.goalNight;
    this.fence();
    this.dirty = false;
    if (this.live) this.draw();
    if (busy || stroll || this.dirty) this.raf = requestAnimationFrame(this.step);
  };
  private fence() {
    const v = this.view;
    v.x = clamp(v.x, mx(-10), mx(790));
    v.z = clamp(v.z, mz(-30), mz(590));
    v.dist = clamp(v.dist, MIN, MAX);
    v.pitch = clamp(v.pitch, rad(24), rad(86));
  }

  // ---------- moving it ----------

  /** Fly there. Plan units. */
  go(x: number, y: number, dist?: number, yaw?: number, pitch?: number) {
    const v = this.view;
    this.glide = { x: 0, z: 0 };
    this.goal = { x: mx(x), z: mz(y), dist: clamp(dist ?? v.dist, MIN, MAX), yaw: yaw === undefined ? v.yaw : turn(v.yaw, yaw), pitch: pitch ?? v.pitch };
    this.wake();
  }
  set(v: Partial<View>) {
    this.goal = null;
    Object.assign(this.view, v);
    this.fence();
    this.wake();
  }
  /** Look the way the whole campus fits this screen. */
  home(right = 0) {
    const tall = this.height > this.width;
    const yaw = tall ? rad(-10) : rad(-68);
    // `right` pixels are covered on the left, so slide the campus over.
    const s = (right / 2 / this.width) * 1100;
    const low = tall ? clamp((830 - this.height) * 0.4, 0, 45) : 0;
    this.go((tall ? 366 - low : 392) + Math.sin(yaw) * s, (tall ? 280 : 300) - Math.cos(yaw) * s, tall ? 1090 : 900 + right * 0.5, yaw, rad(tall ? 64 : 50));
  }
  zoom(k: number, px = this.width / 2, py = this.height / 2) {
    const v = this.goal ?? { ...this.view };
    const d = clamp(v.dist / k, MIN, MAX);
    const at = this.ground(px, py);
    if (at) {
      const q = 1 - d / v.dist;
      v.x += (at[0] - v.x) * q;
      v.z += (at[1] - v.z) * q;
    }
    v.dist = d;
    this.goal = v;
    this.wake();
  }
  spin(d: number) {
    const v = this.goal ?? { ...this.view };
    this.goal = { ...v, yaw: v.yaw + d };
    this.wake();
  }
  setNight(on: boolean, now = false) {
    this.goalNight = on ? 1 : 0;
    if (now) this.night = this.goalNight;
    this.wake();
  }
  setAlive(on: boolean) {
    this.opt.alive = on;
    this.wake();
  }
  get plan(): P2 {
    return [this.view.x / UNIT + ZERO[0], this.view.z / UNIT + ZERO[1]];
  }

  resize() {
    // Our own pixels (the app draws <html> at 0.9 zoom), so labels and drawing agree.
    this.width = Math.max(1, this.canvas.clientWidth);
    this.height = Math.max(1, this.canvas.clientHeight);
    const [w, h] = [Math.round(this.width * this.dpr), Math.round(this.height * this.dpr)];
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    this.wake();
  }

  private listen() {
    const c = this.canvas;
    const box = this.opt.touch ?? c;
    const on = <K extends string>(t: EventTarget, k: K, f: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as unknown as EventListener, o);
      this.off.push(() => t.removeEventListener(k, f as unknown as EventListener, o));
    };
    const at = (e: PointerEvent | WheelEvent) => {
      const r = c.getBoundingClientRect();
      // The app draws <html> at 0.9 zoom, so scale back to our own pixels.
      return { x: ((e.clientX - r.left) / r.width) * this.width, y: ((e.clientY - r.top) / r.height) * this.height };
    };
    on(box, "pointerdown", (e: PointerEvent) => {
      const q = at(e);
      this.touches.set(e.pointerId, q);
      this.goal = null;
      this.glide = { x: 0, z: 0 };
      this.hold = e.button === 2 || e.ctrlKey || e.shiftKey ? "turn" : "";
      this.tap = this.touches.size === 1 ? { ...q, t: performance.now() } : null;
      this.pinch = null;
      this.wake();
    });
    on(box, "pointermove", (e: PointerEvent) => {
      const old = this.touches.get(e.pointerId);
      if (!old) return;
      const q = at(e);
      if (this.tap && Math.hypot(q.x - this.tap.x, q.y - this.tap.y) > 9) this.tap = null;
      // Only a real drag takes the finger: a tap must still reach the pin under it.
      if (!this.tap && !box.hasPointerCapture(e.pointerId)) {
        try {
          box.setPointerCapture(e.pointerId);
        } catch {}
      }
      if (this.touches.size === 1) {
        if (this.tap) return;
        if (this.hold === "turn") {
          this.view.yaw -= (q.x - old.x) * 0.006;
          this.view.pitch += (q.y - old.y) * 0.005;
        } else this.drag(old, q);
        this.touches.set(e.pointerId, q);
      } else {
        this.touches.set(e.pointerId, q);
        this.two();
      }
      this.fence();
      this.wake();
    });
    const up = (e: PointerEvent) => {
      if (!this.touches.delete(e.pointerId)) return;
      this.pinch = null;
      const now = performance.now();
      if (this.moved.t < now - 70 || this.hold) this.glide = { x: 0, z: 0 };
      if (e.type === "pointerup" && this.tap && now - this.tap.t < 400 && !(e.target as Element).closest?.("button")) {
        const q = this.tap;
        if (now - this.lastTap.t < 300 && Math.hypot(q.x - this.lastTap.x, q.y - this.lastTap.y) < 34) {
          this.lastTap.t = 0;
          this.zoom(1.9, q.x, q.y);
        } else {
          this.lastTap = { t: now, x: q.x, y: q.y };
          // Buildings stand up: hit them about halfway, not at their feet.
          const p = this.ground(q.x, q.y, 8) ?? this.ground(q.x, q.y);
          if (p) this.opt.onTap?.(p[0] / UNIT + ZERO[0], p[1] / UNIT + ZERO[1], q.x, q.y);
        }
      }
      this.tap = null;
      this.wake();
    };
    on(box, "pointerup", up);
    on(box, "pointercancel", up);
    on(box, "contextmenu", (e: Event) => e.preventDefault());
    on(
      box,
      "wheel",
      (e: WheelEvent) => {
        e.preventDefault();
        const q = at(e);
        this.zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), q.x, q.y);
      },
      { passive: false },
    );
    on(document, "visibilitychange", () => {
      this.hidden = document.hidden;
      this.last = 0;
      if (this.hidden) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      } else this.wake();
    });
    on(c, "webglcontextlost", (e: Event) => {
      e.preventDefault();
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.hidden = true;
    });
    on(c, "webglcontextrestored", () => {
      this.hidden = false;
      this.tex = null;
      this.resize();
      void this.start();
    });
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(c);
    this.off.push(() => ro.disconnect());
  }
  private moved = { t: 0 };
  /** The ground stays under the finger. */
  private drag(a: { x: number; y: number }, b: { x: number; y: number }) {
    this.camera();
    const [p, q] = [this.ground(a.x, a.y), this.ground(b.x, b.y)];
    if (!p || !q) return;
    let [dx, dz] = [p[0] - q[0], p[1] - q[1]];
    // Far up the screen a small move is a long way: keep it sane.
    const l = Math.hypot(dx, dz);
    const cap = this.view.dist * 0.12;
    if (l > cap) [dx, dz] = [(dx / l) * cap, (dz / l) * cap];
    this.view.x += dx;
    this.view.z += dz;
    const now = performance.now();
    const dt = Math.max(8, now - this.moved.t) / 1000;
    const k = dt > 0.1 ? 1 : 0.45;
    this.glide = { x: this.glide.x * (1 - k) + (dx / Math.min(dt, 0.05)) * k, z: this.glide.z * (1 - k) + (dz / Math.min(dt, 0.05)) * k };
    const g = Math.hypot(this.glide.x, this.glide.z);
    const top = this.view.dist * 2.2;
    if (g > top) this.glide = { x: (this.glide.x / g) * top, z: (this.glide.z / g) * top };
    this.moved.t = now;
  }
  /** Two fingers: pinch to zoom, twist to turn, or slide both up and down to tilt. */
  private two() {
    this.tap = null;
    const [a, b] = [...this.touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const [cx, cy] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const p = this.pinch;
    if (!p) {
      this.pinch = { d, a: ang, y: cy, d0: d, a0: ang, y0: cy };
      this.hold = "";
      this.mid = { x: cx, y: cy };
      return;
    }
    if (!this.hold) {
      if (Math.abs(d / p.d0 - 1) > 0.07 || Math.abs(turn(0, ang - p.a0)) > 0.1) this.hold = "turn";
      else if (Math.abs(cy - p.y0) > 14) this.hold = "tilt";
    }
    if (this.hold === "tilt") this.view.pitch += (cy - p.y) * 0.006;
    else {
      this.camera();
      const from = this.ground(this.mid.x, this.mid.y);
      this.view.dist = clamp(this.view.dist * (p.d / d), MIN, MAX);
      if (this.hold === "turn") this.view.yaw -= turn(0, ang - p.a);
      this.camera();
      const to = this.ground(cx, cy);
      if (from && to) {
        const [dx, dz] = [from[0] - to[0], from[1] - to[1]];
        const l = Math.hypot(dx, dz);
        const cap = this.view.dist * 0.2;
        const k = l > cap ? cap / l : 1;
        this.view.x += dx * k;
        this.view.z += dz * k;
      }
    }
    this.mid = { x: cx, y: cy };
    p.d = d;
    p.a = ang;
    p.y = cy;
  }
  private mid = { x: 0, y: 0 };

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.hidden = true;
    this.off.forEach((f) => f());
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

// ---------- things that move ----------

interface Measured {
  pts: P2[];
  len: number[];
  total: number;
}
function measure(r: Route): Measured {
  const pts = r.path.map(([x, y]): P2 => [mx(x), mz(y)]);
  if (r.kind === "cart") pts.push(pts[0]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, len, total: len[len.length - 1] };
}
function along(m: { r: Route } & Measured, t: number) {
  let d = m.r.at * m.total * (m.r.back ? 2 : 1) + t * m.r.speed;
  let sign = 1;
  if (m.r.back) {
    d %= m.total * 2;
    if (d > m.total) [d, sign] = [m.total * 2 - d, -1];
  } else d %= m.total;
  let i = 1;
  while (i < m.len.length - 1 && m.len[i] < d) i++;
  const [a, b] = [m.pts[i - 1], m.pts[i]];
  const l = m.len[i] - m.len[i - 1] || 1;
  const k = (d - m.len[i - 1]) / l;
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, c: ((b[0] - a[0]) / l) * sign, s: ((b[1] - a[1]) / l) * sign };
}

/** Little models, facing +x. Pure magenta is painted with the route's colour. */
function shapes() {
  const INK = 0xff00ff;
  const wheel = (m: Mesh, xs: number[], w: number, r: number) => {
    for (const x of xs) for (const z of [-w, w]) m.box(x - r, z - 0.14, x + r, z + 0.14, 0, r * 2, 0x2a313a);
  };
  const walk = new Mesh();
  walk.box(-0.22, -0.32, 0.22, 0.32, 0, 0.95, 0x2b3a55);
  walk.tube(0, 0, 0.5, 0.36, 0.9, 2, INK, 8);
  walk.ball(0, 2.45, 0, 0.46, 0xcf9366, 0, 8, 6);
  walk.ball(-0.08, 2.62, 0, 0.45, 0x231b19, 0, 8, 6, 0.85);
  const cart = new Mesh();
  wheel(cart, [-1.1, 1.1], 0.75, 0.32);
  cart.box(-1.7, -0.8, 1.7, 0.8, 0.45, 1.05, INK);
  cart.box(-1.2, -0.65, -0.4, 0.65, 1.05, 1.6, 0x4a5563);
  for (const x of [-1.4, 1.2]) for (const z of [-0.7, 0.7]) cart.box(x - 0.05, z - 0.05, x + 0.05, z + 0.05, 1.05, 2.5, 0x4a5563);
  cart.box(-1.7, -0.9, 1.5, 0.9, 2.5, 2.68, 0xffffff);
  cart.ball(-0.4, 1.95, 0, 0.38, 0xb06f43);
  const car = new Mesh();
  wheel(car, [-1.4, 1.4], 0.95, 0.36);
  car.box(-2.3, -1, 2.3, 1, 0.4, 1.25, INK);
  car.box(-1.3, -0.9, 1.1, 0.9, 1.25, 1.95, 0x35485a, INK);
  const auto = new Mesh();
  wheel(auto, [-0.9, 1.1], 0.62, 0.3);
  auto.box(-1.5, -0.75, 1.3, 0.75, 0.4, 1.2, INK);
  auto.box(-1.4, -0.7, 0.8, 0.7, 1.2, 2.1, 0x35485a, 0xf7c52b);
  auto.box(-1.5, -0.8, 0.95, 0.8, 1.95, 2.2, 0xf7c52b);
  const bus = new Mesh();
  wheel(bus, [-3.4, 3.4], 1.25, 0.5);
  bus.box(-5.2, -1.3, 5.2, 1.3, 0.55, 3.3, INK, 0xffffff);
  bus.box(-4.8, -1.34, 5.24, 1.34, 1.8, 2.75, 0x35485a, INK);
  return { walk, cart, car, auto, bus };
}
