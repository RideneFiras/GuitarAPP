// The instrument: string physics, camera and WebGL2 rendering.
// World units: 1 = distance between two strings. x runs across the neck, v runs along it, nut at v = 0.
export const SCALE = 62; // compressed scale length so four frets fit a phone screen
export const fretAt = (n) => SCALE * (1 - 2 ** (-n / 12));
export const spot = (fret) => (fret ? (fretAt(fret - 1) + fretAt(fret)) / 2 + 0.25 * (fretAt(fret) - fretAt(fret - 1)) : -0.75);
export const stringX = (n) => 3.5 - n; // string 1 (high E) on the right, as when the neck points up

const SAMPLES = 320, V0 = -4, V1 = 46, FAR = 45, MODES = 6;

export class StringBody {
  constructor(n) {
    this.n = n; this.start = 0; this.modes = new Float32Array(MODES); this.t = 0; this.drag = null; this.bow = 0; this.bowTo = 0; this.hum = 0;
    this.w = 2 * Math.PI * (8.5 + (6 - n) * -0.5 + 3); this.decay = 1.1 + (6 - n) * 0.12;
  }
  hold(v, d) { this.drag = { v, d }; }
  release() {
    if (!this.drag) return 0;
    const { v, d } = this.drag; this.drag = null; this.pluck(v, d); return d;
  }
  pluck(v, d) {
    // Fourier series of a plucked (triangular) string
    const p = Math.min(0.95, Math.max(0.05, (v - this.start) / (FAR - this.start)));
    for (let k = 1; k <= MODES; k++) this.modes[k - 1] = (2 * d * Math.sin(k * Math.PI * p)) / (k * k * Math.PI ** 2 * p * (1 - p));
    this.t = 0;
  }
  step(dt) { this.t += dt; this.bow += (this.bowTo - this.bow) * Math.min(1, dt * 9); this.hum *= Math.exp(-dt * 7); }
  /** returns [displacement, blur half-width] at v */
  at(v) {
    if (v <= this.start || v >= FAR) return [0, 0];
    const q = (v - this.start) / (FAR - this.start), slack = this.bow * Math.sin(Math.PI * q);
    if (this.drag) {
      const { v: dv, d } = this.drag;
      return [slack + (v < dv ? (d * (v - this.start)) / Math.max(0.2, dv - this.start) : (d * (FAR - v)) / (FAR - dv)), 0];
    }
    let y = 0, e = 0;
    for (let k = 1; k <= MODES; k++) {
      const a = this.modes[k - 1] * Math.exp(-this.t * this.decay * (0.6 + 0.4 * k * k)) * Math.sin(k * Math.PI * q);
      y += a * Math.cos(this.w * k * this.t); e += a * a;
    }
    const hum = this.hum * Math.sin(Math.PI * q);
    return [slack + y * 0.55 + hum * 0.3 * Math.sin(performance.now() * 0.07), Math.sqrt(e) * 0.6 + hum * 0.5];
  }
}

const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position = vec4(p*2.-1.,0.,1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 res, cam, light; uniform vec3 room; uniform float ppu; uniform sampler2D strs;
uniform vec4 marks[8]; uniform vec4 tint[8]; uniform float fr[16];
out vec4 o;
const vec3 MINERAL=vec3(.905,.902,.878), GRAPHITE=vec3(.108,.122,.120), STEEL=vec3(.72,.74,.735);
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec2 str(int i,float v){ float u=clamp((v-(${V0.toFixed(1)}))/${(V1 - V0).toFixed(1)},0.,1.)*${(SAMPLES - 1).toFixed(1)}; float f=floor(u);
  vec4 a=texelFetch(strs,ivec2(int(f),i),0), b=texelFetch(strs,ivec2(min(int(f)+1,${SAMPLES - 1}),i),0); return mix(a.xy,b.xy,u-f); }
// softbox reflection on polished metal: a broad window plus a thin edge
vec3 metal(vec3 n,vec3 L,vec3 base){ float d=max(dot(n,L),0.); vec3 r=reflect(-L,n); float s=pow(max(r.z,0.),26.); float win=smoothstep(.80,.93,dot(n,normalize(L+vec3(0,0,1.))));
  return base*(.16+.62*d)+vec3(.95,.97,1.)*(win*.55+s*.35); }
void main(){
  vec2 px=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y);
  vec2 p=(px-res*.5)/ppu+cam; float aa=1./ppu;
  vec3 L=normalize(vec3(-.55+light.x*.5,-.62+light.y*.5,.72));
  float halfW=3.28+.012*max(p.y,0.);
  // chassis
  vec2 g=(px/res-.5); float fall=1.-.13*dot(g+vec2(.32,.42),g+vec2(.32,.42));
  vec3 c=room*(fall+.06)*(1.+.03*(ns(p*48.)-.5));
  float edge=abs(p.x)-halfW;
  // neck casts a shadow on the chassis, down and to the right
  float nsd=max(abs(p.x-.34)-halfW,-(p.y-.1)); c*=1.-.38*(1.-smoothstep(-.1,.75,nsd));
  // board: satin graphite with a gentle radius
  if(p.y>-.32){
    float cov=1.-smoothstep(-aa,aa,edge);
    vec3 n=normalize(vec3(p.x*.085,0.,1.)); float d=max(dot(n,L),0.);
    float grain=ns(vec2(p.x*60.,p.y*5.))*.6+ns(p*90.)*.4;
    vec3 b=GRAPHITE*(.62+.72*d)*(1.+.13*(grain-.5)); b+=vec3(.10,.108,.106)*pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),9.)*(1.-.35*length(g-vec2(-.22,-.22)));
    b+=.10*smoothstep(-.10,-.02,edge)*(p.x<0.?1.:.15);
    // inlays at 3, 5, 7
    for(int k=3;k<13;k+=2){ float m=(fr[k-1]+fr[k])*.5; float r=length(p-vec2(0.,m)); b=mix(b,MINERAL*.72*(.8+.3*d),1.-smoothstep(.21-aa,.21+aa,r)); }
    for(int k=1;k<16;k++){ float y=p.y-fr[k];
      b*=1.-.55*(1.-smoothstep(0.,.34,abs(y-.16)))*step(0.,y);
      float r=.105, a=1.-smoothstep(r-aa,r+aa,abs(y)); if(a>0.){ float t=clamp(y/r,-1.,1.); vec3 fn=normalize(vec3(p.x*.05,t*.95,sqrt(max(0.,1.-t*t*.9)))); b=mix(b,metal(fn,L,STEEL*.86),a); } }
    c=mix(c,b,cov);
    // nut
    float ny=p.y+.16; float na=(1.-smoothstep(.16-aa,.16+aa,abs(ny)))*(1.-smoothstep(-aa,aa,abs(p.x)-3.38)); vec3 nn=normalize(vec3(0.,ny*2.6,1.)); c=mix(c,vec3(.96,.955,.93)*(.5+.62*max(dot(nn,L),0.)),na);
  }
  // strings
  for(int i=0;i<6;i++){ float fi=float(i); float x0=2.5-fi; vec2 s=str(i,p.y); float r=.036+.0125*fi; float w=r+s.y;
    float lift=.10+.05*smoothstep(0.,12.,p.y); vec2 so=str(i,p.y-lift*1.1); float sd=abs(p.x-(x0+so.x+lift)); c*=1.-.62*(1.-smoothstep(r*.4+so.y*.7,r*1.9+so.y+.07,sd))*mix(1.,.42,smoothstep(0.,.35,so.y));
    float dx=p.x-(x0+s.x); float a=1.-smoothstep(w-aa,w+aa,abs(dx)); if(a<=0.) continue;
    float t=clamp(dx/w,-1.,1.); vec3 n=vec3(t,0.,sqrt(max(0.,1.-t*t))); vec3 base=STEEL;
    if(i>2){ float pitch=.052+.010*(fi-3.); float ph=(p.y+dx*.25)/pitch*6.2832; float fade=clamp((pitch/aa-2.)*.5,0.,1.); n.y+=cos(ph)*.26*fade; base=vec3(.70,.69,.655)*(.90+.10*sin(ph)*fade); }
    vec3 m=metal(normalize(n),L,base);
    float blur=clamp(r/w,0.,1.); float alpha=a*mix(1.,.30+.7*blur,step(.002,s.y)); if(s.y>.002) alpha*=mix(1.,.55+.45*abs(t),1.-blur);
    c=mix(c,m,alpha); }
  // enamel finger markers press down on the strings
  for(int k=0;k<8;k++){ vec4 m=marks[k]; if(m.z<=0.) continue; vec2 q=p-m.xy; float R=m.z, r=length(q);
    float press=m.w; float sh=length(q-vec2(.10,.13)*(1.-press)); c*=1.-.55*(1.-smoothstep(R*.80,R*1.22,sh))*tint[k].a;
    float a=(1.-smoothstep(R-aa,R+aa,r))*tint[k].a; if(a>0.){ float t=r/R; float bevel=smoothstep(.72,1.,t); vec3 n=normalize(vec3(q/R*(bevel*1.15+.10*(1.-press*2.)),1.)); float d=max(dot(n,L),0.);
      vec3 e=tint[k].rgb*(.42+.78*d)+vec3(1.)*pow(max(dot(n,normalize(L+vec3(0,0,1))),0.),70.)*.32; c=mix(c,e,a); } }
  c+=(h21(px)-.5)/255.; o=vec4(pow(c,vec3(.94)),1.);
}`;

export class Neck {
  constructor(canvas) {
    this.canvas = canvas; this.strings = [1, 2, 3, 4, 5, 6].map((n) => new StringBody(n));
    this.cam = { x: 0, v: 6, w: 6.9 }; this.vel = { x: 0, v: 0, w: 0 }; this.to = { ...this.cam };
    this.light = { x: 0, y: 0 }; this.lightTo = { x: 0, y: 0 }; this.marks = []; this.room = [0.03, 0.03, 0.03]; this.roomTo = [...this.room];
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL2 is not available');
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); gl.bindVertexArray(gl.createVertexArray());
    this.u = Object.fromEntries(['res', 'cam', 'light', 'ppu', 'marks', 'tint', 'fr', 'room'].map((k) => [k, gl.getUniformLocation(pr, k)]));
    this.data = new Float32Array(SAMPLES * 6 * 4);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.uniform1fv(this.u.fr, Float32Array.from({ length: 16 }, (_, i) => fretAt(i)));
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    this.W = innerWidth; this.H = innerHeight; this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.W * this.dpr); this.canvas.height = Math.round(this.H * this.dpr); this.gl.viewport(0, 0, this.canvas.width, this.canvas.height); this.dirty = true;
  }
  get ppu() { return Math.min(this.W, this.H * 0.62) / this.cam.w; } // css px per unit
  toWorld(x, y) { return { x: (x - this.W / 2) / this.ppu + this.cam.x, v: (y - this.H / 2) / this.ppu + this.cam.v }; }
  toScreen(x, v) { return { x: (x - this.cam.x) * this.ppu + this.W / 2, y: (v - this.cam.v) * this.ppu + this.H / 2 }; }
  jump() { Object.assign(this.cam, this.to); this.vel = { x: 0, v: 0, w: 0 }; }
  step(dt) {
    for (const k of ['x', 'v', 'w']) { this.vel[k] += ((this.to[k] - this.cam[k]) * 90 - this.vel[k] * 17) * dt; this.cam[k] += this.vel[k] * dt; }
    for (const k of ['x', 'y']) this.light[k] += (this.lightTo[k] - this.light[k]) * Math.min(1, dt * 5);
    this.room = this.room.map((c, i) => c + (this.roomTo[i] - c) * Math.min(1, dt * 7));
    for (const m of this.marks) { m.rNow = (m.rNow ?? 0) + ((m.r ?? 0) - (m.rNow ?? 0)) * Math.min(1, dt * 14); m.pNow = (m.pNow ?? 0) + ((m.press ?? 0) - (m.pNow ?? 0)) * Math.min(1, dt * 20); m.cNow = m.cNow ? m.cNow.map((c, i) => c + (m.color[i] - c) * Math.min(1, dt * 12)) : [...m.color]; m.aNow = (m.aNow ?? 0) + ((m.alpha ?? 1) - (m.aNow ?? 0)) * Math.min(1, dt * 12); }
    this.strings.forEach((s) => s.step(dt));
  }
  /** False when nothing on screen would change, so the frame can be skipped to save battery. */
  moving() {
    const near = (a, b, e = 0.002) => Math.abs(a - b) < e, { cam, to, vel, light, lightTo } = this;
    if (this.dirty || this.room.some((c, i) => !near(c, this.roomTo[i]))) return true;
    if (['x', 'v', 'w'].some((k) => !near(cam[k], to[k]) || !near(vel[k], 0, 0.01)) || !near(light.x, lightTo.x) || !near(light.y, lightTo.y)) return true;
    if (this.strings.some((s) => s.drag || s.hum > 0.001 || !near(s.bow, s.bowTo) || (s.t < 6 && s.modes[0] !== 0))) return true;
    const sig = this.marks.map((m) => [m.x, m.v, m.r, m.press, m.color]).join(); if (sig !== this.sig) { this.sig = sig; this.rest = 0; }
    return (this.rest = (this.rest ?? 0) + 1) < 60;
  }
  draw() {
    this.dirty = false;
    const { gl, u, data } = this;
    this.strings.forEach((s, i) => { for (let k = 0; k < SAMPLES; k++) { const [d, e] = s.at(V0 + ((V1 - V0) * k) / (SAMPLES - 1)), j = (i * SAMPLES + k) * 4; data[j] = d; data[j + 1] = e; } });
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SAMPLES, 6, 0, gl.RGBA, gl.FLOAT, data);
    const m = new Float32Array(32), t = new Float32Array(32);
    this.marks.slice(0, 8).forEach((k, i) => { m.set([k.x, k.v, k.rNow ?? 0, k.pNow ?? 0], i * 4); t.set([...(k.cNow ?? k.color), k.aNow ?? 0], i * 4); });
    gl.uniform2f(u.res, this.canvas.width, this.canvas.height); gl.uniform2f(u.cam, this.cam.x, this.cam.v); gl.uniform2f(u.light, this.light.x, this.light.y);
    gl.uniform3fv(u.room, this.room); gl.uniform1f(u.ppu, this.ppu * this.dpr); gl.uniform4fv(u.marks, m); gl.uniform4fv(u.tint, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
