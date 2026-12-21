import * as T from 'three';
const vertexShader = `
  attribute vec4 param; varying vec4 m; varying vec3 n,v;
  void main() {
    m=param;
    n=normalMatrix*normal;
    vec4 p=modelViewMatrix*vec4(position,1.);
    v=-p.xyz;
    gl_Position=projectionMatrix*p;
  }`;
// Material coordinates live on the 4D skin, including on newly cut edges.
const fragmentShader = `
  varying vec4 m;varying vec3 n,v;
  uniform float time,celebrate;
  float hash(vec2 p){return fract(sin(dot(p,vec2(137.33,371.71)))*13195.853);}
  float bump(float x){return exp(-x*x);}
  float scute(vec2 uv,float r){
    vec2 id=floor(uv);
    vec2 q=fract(uv)-.5;
    q+=.45*vec2(hash(id)-.5,hash(id+19.3)-.5);
    return 1.-smoothstep(.0,r*(.32+.92*hash(id+3.)),length(q));
  }
  void main(){
    vec3 N=normalize(n);vec3 V=normalize(v);
    float s=m.x,b=abs(m.y),f=clamp(m.z*.5+.5,0.,1.);
    float lit=.49+.46*dot(N,normalize(vec3(-.35,.63,.65)));
    float edge=pow(1.-abs(dot(N,V)),2.45);
    float pulse=.55+.45*sin(s*21.+b*4.-time*1.6);
    float tip=smoothstep(.49,.99,b);
    float mantle=bump((s-.30)/.21);
    float taper=smoothstep(.50,.72,s);
    vec3 deep=vec3(.055,.105,.29);
    vec3 sea=vec3(.026,.53,.63);
    vec3 violet=vec3(.32,.22,.66);
    vec3 pale=vec3(.39,.95,.89);
    vec3 gold=vec3(1.,.58,.22);
    vec3 color=mix(deep,sea,clamp(.27+.58*lit+.16*cos(11.*s+5.*b)-.21*tip,0.,1.));
    color=mix(color,violet,clamp(.16+.57*tip+.22*sin(17.*s+4.*b)+m.w*.15,0.,.96));
    color=mix(vec3(.29,.66,.73),color,.32+.68*f);
    color*=.52+.59*lit;
    // Fin rays grow out of a narrow dorsal stripe and branch towards the rim.
    float fin=s+.087*b-.073*b*b+.014*sin(b*9.+s*15.);
    float vein=pow(.5+.5*cos(188.*fin+sin(b*5.)),14.);
    float veins=pow(.5+.5*cos(426.*fin),5.);
    float wafer=mantle*smoothstep(.13,.68,b);
    color+=pale*(.19*vein+.085*veins)*wafer;
    float ring=b-.185-.053*sin(16.*s)-.021*sin(35.*s);
    float arc=b-.67-.095*sin(21.*s+.85)-.032*sin(41.*s);
    color+=pale*(.48*bump(ring/.013)+.25*bump((ring-.052)/.009)+.28*bump(arc/.018))*mantle;
    color+=pale*(.29*bump(b/.09)+.46*bump(b/.014))*(1.-.35*mantle);
    color+=vec3(.02,.22,.22)*bump((s-.185)/.022)*tip;
    float flecks=scute(vec2(b*23.,fin*58.),.205)*(.25+.75*mantle);
    float stars=scute(vec2(b*54.,s*138.),.16)*.66;
    float spots=scute(vec2(b*13.,fin*34.),.32)*bump((arc+.13)/.15);
    color+=vec3(.64,1.,.91)*(.69*flecks+stars+.94*spots)*(.65+.35*pulse);
    float line=bump((b-.938)/.009);
    color+=vec3(.44,.94,1.)*(.35*line+.34*pow(b,11.));
    color+=gold*(.86*bump((b-.993)/.011)+.36*bump((arc-.03)/.01))*mantle;
    color+=vec3(.16,.73,.87)*edge*(.8+.27*lit);
    // A paired eye marking and luminous rostrum; no separate 3D eyeballs.
    vec2 eye=vec2((s-.087)*70.,(b-.538)*6.65);
    float r=length(eye);
    float face=smoothstep(.19,.56,m.z);
    color=mix(color,vec3(.015,.045,.11),face*(1.-smoothstep(.78,1.24,r)));
    color+=face*(gold*(1.1*bump((r-.51)/.155)+.20*bump((r-1.11)/.29))
      +vec3(.95,1.,1.)*bump(length(eye-vec2(-.16,.1))/.20));
    float signal=bump((s-celebrate*1.29)/.072)*step(.001,celebrate);
    color+=gold*(signal+.84*bump(s/.035));
    color+=pale*(.065+.06*pulse)*sin(55.*s+16.*b+sin(12.*b+time*.54));
    color+=mix(violet,pale,pulse)*taper*.19;
    gl_FragColor=vec4(color,1.);
  }`;
export function rayModel(scene, animal) {
  const uniforms = { time: { value: 0 }, celebrate: { value: 0 } };
  const mat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms, vertexShader, fragmentShader });
  const mesh = new T.Mesh(new T.BufferGeometry(), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  let oldKey = '',
    sample,
    position;
  return function (t, mode, h, drift, wave, z) {
    const key = mode + (mode === 'cut' ? h - drift : '');
    if (key !== oldKey) {
      sample = animal.surface(mode, h - drift);
      mesh.geometry.dispose();
      const g = (mesh.geometry = new T.BufferGeometry());
      position = new T.BufferAttribute(new Float32Array(sample.refs.length), 3);
      position.setUsage(T.DynamicDrawUsage);
      g.setAttribute('position', position);
      g.setAttribute('param', new T.BufferAttribute(sample.uv, 4));
      g.setIndex(new T.BufferAttribute(sample.indices, 1));
      mesh.visible = sample.indices.length > 0;
      oldKey = key;
    }
    if (mesh.visible) {
      sample.update(t, position.array);
      position.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.position.y = mode === 'fold' ? drift : 0;
      mesh.position.z = z;
      uniforms.time.value = t;
      uniforms.celebrate.value = wave;
    }
    return mesh.visible;
  };
}
