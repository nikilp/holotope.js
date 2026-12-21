import * as T from 'three';

const skyFS = `
varying vec2 vUv;
uniform float time;
float hash(float n){ return fract(sin(n*13.1)*4726.81); }
float noise(float x){
  float i=floor(x),t=fract(x);
  return mix(hash(i),hash(i+1.),t*t*(3.-2.*t));
}
void main(){
  vec2 u=vUv; float t=time*.10;
  float angle=(u.x-.49)/(1.26-u.y);
  float shafts=.57*noise(angle*10.+t*.7)+.29*noise(angle*34.-t)+.14*noise(angle*94.+t);
  float haze=exp(-1.85*length((u-vec2(.46,1.04))*vec2(1.9,1.1)));
  vec3 col=mix(vec3(.003,.036,.077),vec3(.044,.39,.48),haze);
  col+=vec3(.10,.30,.30)*haze*shafts*shafts;
  col+=vec3(.10,.29,.29)*pow(haze,3.)*(.56+noise(angle*72.-t));
  col+=vec3(.0,.05,.085)*exp(-6.*length((u-vec2(.85,.46))*vec2(1.,2.)));
  float distant=.10*noise(u.x*11.)+.045*noise(u.x*25.);
  float reef=1.-smoothstep(.062,.5,u.y-distant-.25*pow(abs(u.x*2.-1.),3.));
  col=mix(col,vec3(.008,.043,.087),reef*.81);
  col*=.69+.31*smoothstep(0.,.32,min(u.x,1.-u.x));
  col+=.003*(fract(dot(u,vec2(1257.,4197.)))-.5);
  gl_FragColor=vec4(col,1.);
}`;
export function seedRandom(start = 712) {
  let s = start;
  return () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function makeSea(scene) {
  const rng = seedRandom(),
    any = (a, b) => a + (b - a) * rng();
  const uniforms = { time: { value: 0 } };
  const sky = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: skyFS,
      uniforms,
      depthWrite: false,
      depthTest: false,
    }),
  );
  sky.renderOrder = -200;
  sky.frustumCulled = false;
  scene.add(sky);
  // Fixed scenic diorama. Decorative habitat cues never participate in contact.
  const pos = [],
    col = [],
    tri = [],
    stiff = [];
  function point(x, y, z, color, k = 0) {
    const idx = pos.length / 3;
    pos.push(x, y, z);
    col.push(...color);
    stiff.push(k);
    return idx;
  }
  function quad(a, b, c, d) {
    tri.push(a, b, c, c, b, d);
  }
  const floor = (x, z) =>
    -4.1 +
    0.27 * Math.sin(x * 1.29 + 0.14 * z) +
    0.07 * Math.cos(2.4 * z) -
    0.09 * z +
    0.29 * Math.sin(z * 0.7 + x * 0.34) +
    1.35 * Math.min(1, Math.max(0, (Math.abs(x) - 3) / 4));
  const tw = 85;
  for (let i = 0; i < tw; i++)
    for (let j = 0; j < tw; j++) {
      const x = (i - 42) * 0.52,
        z = (j - 55) * 0.52,
        h = floor(x, z) + rng() * 0.16;
      const f = any(0.65, 1.13) * (0.7 + 0.3 * Math.cos(x * 0.71 + z * 1.45));
      const n = point(x, h, z, [0.013 * f, 0.098 * f, 0.145 * f]);
      if (i && j) quad(n, n - 1, n - tw, n - tw - 1);
    }
  function blade(x, y, z, dx, dz, len, width, tone, kind) {
    const phase = rng() * 6,
      angle = any(0, 6.28);
    const N = kind === 2 ? 7 : 12;
    for (let i = 0; i <= N; i++) {
      const v = i / N,
        t = v * v,
        a = angle + v * 1.24;
      const w =
        width *
        (0.004 + Math.pow(Math.sin(Math.PI * v), 0.72)) *
        (kind === 1 ? 0.88 + 0.17 * Math.sin(v * 22 + phase) : 1);
      const X = x + v * dx + len * 0.057 * Math.sin(phase + 6 * v) * v;
      const Z = z + v * dz + 0.045 * len * Math.sin(5 * v);
      const Y = y + v * len;
      const k = 0.2 + 0.8 * v,
        tip = kind === 2 ? Math.pow(v, 5) : Math.pow(v, 9) * 0.42;
      const c = tone.map((m, q) => m * k + tip * (q === 0 ? 0.15 : 0.22));
      const n = point(X - w * Math.cos(a), Y, Z - w * Math.sin(a), c, t);
      point(
        X + w * Math.cos(a),
        Y,
        Z + w * Math.sin(a),
        c.map((m) => m * 0.75),
        t,
      );
      if (i) quad(n - 2, n - 1, n, n + 1);
    }
  }
  // Gardens of ribbon kelp, low fans, and branching tips in the current.
  for (let i = 0; i < 370; i++) {
    const x = any(-15, 15),
      z = any(-16, 10),
      y = floor(x, z);
    const edge = Math.abs(x) > 5.6 || z < -7;
    if (!edge && z > 3) continue;
    const coral = rng() < 0.34;
    const size = edge ? (z > 1 ? any(0.5, 2.3) : any(1, 5.6)) : any(0.23, 0.95);
    const shade = any(0.4, 0.95),
      tone = (
        coral ? (rng() > 0.36 ? [0.21, 0.16, 0.42] : [0.035, 0.42, 0.43]) : [0.02, 0.23, 0.26]
      ).map((c) => c * shade);
    for (let j = 0; j < (coral ? 11 : 7); j++) {
      const height = size * (coral ? 0.45 : 1) * any(0.46, 1.18),
        a = rng() * Math.PI * 2;
      const lean = size * any(0.04, coral ? 0.36 : 0.32);
      blade(
        x,
        y,
        z,
        lean * Math.cos(a),
        lean * Math.sin(a),
        height,
        height * any(0.018, 0.065),
        tone,
        coral ? 2 : 1,
      );
    }
  }
  const landscape = new T.BufferGeometry();
  landscape.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  landscape.setAttribute('tint', new T.Float32BufferAttribute(col, 3));
  landscape.setAttribute('bend', new T.Float32BufferAttribute(stiff, 1));
  landscape.setIndex(tri);
  const reef = new T.Mesh(
    landscape,
    new T.ShaderMaterial({
      side: T.DoubleSide,
      uniforms,
      vertexShader: `attribute vec3 tint;attribute float bend;varying vec3 c;varying float d;uniform float time;
      void main(){
        vec3 v=position;v.x+=bend*.17*sin(time*.85+v.x*.46+v.z*.3+v.y*.4);
        c=tint;vec4 p=modelViewMatrix*vec4(v,1.);d=-p.z+14.-length(cameraPosition);gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `varying vec3 c;varying float d;
      void main(){
        vec3 shade=c*(.46+.19*smoothstep(6.,15.,d));
        vec3 water=vec3(.019,.152,.222)*(.65+.35*smoothstep(15.,23.,d));
        gl_FragColor=vec4(mix(shade,water,smoothstep(9.,24.,d)),smoothstep(13.6,16.,d)*(1.-smoothstep(20.,34.,d)));
      }`,
      transparent: true,
      depthWrite: false,
    }),
  );
  reef.renderOrder = -20;
  scene.add(reef);
  // Luminous plankton are actual 4-balls. In the cut, use their section radii.
  const dust = [],
    seed = [];
  for (let i = 0; i < 4600; i++) {
    dust.push(any(-15, 15), any(-7, 8), any(-17, 9));
    seed.push(any(-4.2, 4.2), 0.015 + 0.086 * Math.pow(rng(), 4), rng(), rng());
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(dust, 3));
  geo.setAttribute('seed', new T.Float32BufferAttribute(seed, 4));
  const u = { time: uniforms.time, lens: { value: 0 }, height: { value: 0 }, px: { value: 700 } };
  const plankton = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec4 seed;uniform float time,px,lens,height; varying vec3 c;
      void main(){
        vec3 v=position;v.z=mod(v.z+17.-time*.26,26.)-17.;
        v.x+=.34*sin(time*.29+seed.z*77.);v.y+=.22*sin(time*.46+seed.w*54.);
        float w=seed.x+.23*sin(time*.35+seed.w*98.);
        float r=seed.y;
        if(lens>1.5)v.y=w;
        else if(lens>.5)r=sqrt(max(0.,r*r-(height-w)*(height-w)));
        vec4 p=modelViewMatrix*vec4(v,1.);
        gl_PointSize=clamp(px*projectionMatrix[1][1]*r/max(1.,-p.z),1.,20.);
        c=mix(vec3(.26,.8,.93),vec3(.94,.78,.45),step(.95,seed.z))*
            (.11+.68*seed.z)*(.72+.25*sin(2.*time+seed.w*61.))*
            smoothstep(1.,5.,-p.z)*(1.-smoothstep(11.,24.,-p.z))*step(.00001,r);
        gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec3 c;void main(){float r=length(gl_PointCoord-.5)*2.;
      gl_FragColor=vec4(c,exp(-8.*r*r)+.10*max(0.,1.-r));}`,
    }),
  );
  plankton.frustumCulled = false;
  scene.add(plankton);
  return function (t, lens, height, pixels) {
    uniforms.time.value = t;
    u.lens.value = lens;
    u.height.value = height;
    u.px.value = pixels;
  };
}
