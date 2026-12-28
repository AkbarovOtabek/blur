import * as THREE from 'three';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Цветокоррекция по готовому кадру. Тени и света красятся в разные цвета, у каждой карты свой «проявитель».
// low/high — оттенки теней и светов, con — контраст, sat — насыщенность, fade — приподнятый чёрный, bloom — [сила, радиус, порог]
export const LOOKS = {
  garage: { low: '#1a2238', high: '#fff2e0', tint: .1, con: .16, sat: 1.05, fade: .0, grain: .008, vig: .3, bloom: [.34, .5, 1.05] },
  port:   { low: '#0b3a4c', high: '#ffb070', tint: .3, con: .3, sat: 1.06, fade: .012, grain: .015, vig: .36, bloom: [.46, .62, 1], rays: .7 },
  canyon: { low: '#2c1a4a', high: '#ffc27a', tint: .2, con: .2, sat: .9, fade: .01, grain: .013, vig: .34, bloom: [.36, .55, 1.05], rays: 1 },
  city:   { low: '#10225e', high: '#ffb0c8', tint: .3, con: .3, sat: 1.12, fade: .012, grain: .017, vig: .4, bloom: [.58, .7, .95] },
  pulse:  { low: '#0c2f5a', high: '#ffb088', tint: .3, con: .3, sat: 1.12, fade: .012, grain: .015, vig: .38, bloom: [.54, .68, .95], rays: .7 },
  north:  { low: '#0c2a52', high: '#d8f0ff', tint: .26, con: .24, sat: .96, fade: .012, grain: .013, vig: .34, bloom: [.42, .6, 1] },
  summit: { low: '#24406e', high: '#ffe2b8', tint: .2, con: .24, sat: 1.04, fade: .008, grain: .009, vig: .28, bloom: [.24, .5, 1.1], rays: .5 },
  coast:  { low: '#0e4a5c', high: '#ffe0a8', tint: .2, con: .24, sat: 1.08, fade: .01, grain: .009, vig: .28, bloom: [.22, .5, 1.15], rays: .4 },
  plant:  { low: '#12382e', high: '#ffc870', tint: .28, con: .3, sat: .98, fade: .014, grain: .018, vig: .4, bloom: [.44, .62, 1], rays: .95 },
};
export const grade = new ShaderPass({ uniforms: { tDiffuse: { value: null }, low: { value: new THREE.Color() }, high: { value: new THREE.Color() }, p: { value: new THREE.Vector4() }, q: { value: new THREE.Vector4() }, time: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec3 low, high; uniform vec4 p, q; uniform float time; varying vec2 u;
    float h(vec2 v){ vec3 a=fract(vec3(v.xyx)*.1031); a+=dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
    void main(){ vec2 d=u-.5; float e=dot(d,d); vec2 ab=d*e*.004;
      vec3 c=clamp(vec3(texture2D(tDiffuse,u+ab).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-ab).b),0.,1.);
      c=mix(c,c*c*(3.-2.*c),p.y); float l=dot(c,vec3(.299,.587,.114)); c=mix(vec3(l),c,p.z);
      // раздельное тонирование: сдвигаем цвет, яркость не трогаем
      vec3 lo=low-dot(low,vec3(.299,.587,.114)), hi=high-dot(high,vec3(.299,.587,.114));
      c+=lo*p.x*1.5*(1.-l)*(1.-l)*smoothstep(0.,.12,l+.05)+hi*p.x*1.5*l*smoothstep(.15,.8,l);
      c=c*(1.-p.w)+low*p.w*2.2; c*=1.-q.y*smoothstep(.1,.62,e*1.25);
      c+=(h(gl_FragCoord.xy+fract(time*7.3)*911.)-.5)*q.x*(1.2-l); gl_FragColor=vec4(c,1.); }` });
export function setLook(id, bloom) { const L = LOOKS[id] || LOOKS.garage, U = grade.uniforms; if (setLook.id === id) return L; setLook.id = id; U.low.value.set(L.low).convertLinearToSRGB(); U.high.value.set(L.high).convertLinearToSRGB(); U.p.value.set(L.tint, L.con, L.sat, L.fade); U.q.value.set(L.grain, L.vig, 0, 0); [bloom.strength, bloom.radius, bloom.threshold] = L.bloom; return L; }
