import * as T from 'three';
import { span, lip } from './current.js';

// The curtain spans the channel. Trace a luminous fringe on the W boundaries
// only in the XWZ view. Y boundaries in Shadow are just the edge of the tank.
export function makeCurtain(scene) {
  const uniforms = { time: { value: 0 }, fold: { value: 0 }, alert: { value: 0 } };
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    uniforms,
    vertexShader: `varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p;uniform float time,fold,alert;
    float glint(float n){return pow(.5+.5*cos(n),10.);}
    void main(){
      float t=time*.74;
      float x=p.x+.058*sin(7.*p.y+t+p.x*1.34)+.03*sin(1.4*p.x-t*.91);
      float comb=glint(20.*x)+.44*glint(43.*x-.55*t);
      float q=sin(t+5.*p.y+3.*p.x);
      float shine=glint(11.*p.y+2.*x+t);
      float border=smoothstep(.84,1.,abs(p.y));
      float end=step(.983,abs(p.y));
      float side=smoothstep(4.45,4.7,abs(p.x));
      vec3 c=mix(vec3(.77,.19,.41),vec3(1.,.67,.31),.42+.31*q+.34*shine);
      c+=vec3(.41,.21,.14)*comb+vec3(.4,.41,.15)*(border+end);
      c=mix(c,vec3(1.,.39,.29),alert*.44);
      float a=.15+.25*comb+.11*shine+.18*border+.31*end+.18*alert;
      gl_FragColor=vec4(c,a*(1.-side)*mix(1.-.54*border,1.,fold));
    }`,
  });
  const net = new T.Mesh(new T.BoxGeometry(9.4, 2, lip * 2), mat);
  net.renderOrder = 4;
  scene.add(net);
  const marker = new T.Mesh(
    new T.SphereGeometry(0.094, 18, 10),
    new T.MeshBasicMaterial({ color: 0xff702f, depthTest: false, transparent: true }),
  );
  marker.renderOrder = 9;
  scene.add(marker);
  const beacon = new T.Mesh(
    new T.SphereGeometry(0.148, 18, 12),
    new T.MeshBasicMaterial({
      color: 0xffd6a5,
      depthTest: false,
      transparent: true,
      wireframe: true,
      opacity: 0.3,
    }),
  );
  marker.add(beacon);
  beacon.renderOrder = 10;
  return function (t, route, mode, model) {
    const folded = mode === 'fold';
    net.visible = !!route;
    marker.visible = !!route?.contact && mode !== 'cut';
    if (!route) return;
    net.scale.y = folded ? span : 1.91;
    uniforms.time.value = t;
    uniforms.fold.value = Number(folded);
    uniforms.alert.value = Number(!!route.contact);
    if (marker.visible) {
      const { vertices: [a, b], parameter: k } = route.contact;
      const pts = model.pose(t);
      const at = (d) => pts[4*a + d] * (1 - k) + pts[4*b + d] * k;
      marker.position.set(at(0), folded ? at(3) + route.w : at(1), at(2) + route.z);
      beacon.scale.setScalar(1.13 + 0.24 * Math.sin(t * 6));
    }
  };
}
