import * as THREE from 'three';

// Планарное отражение: сцена ещё раз снимается камерой, зеркальной относительно полотна дороги под машиной.
export class RoadMirror {
  constructor() {
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.PerspectiveCamera(); this.k = 0;
    this.uniforms = { tMir: { value: this.rt.texture }, mMir: { value: new THREE.Matrix4() }, pMir: { value: new THREE.Vector4(0, 1, 0, 0) }, kMir: { value: 0 } };
    this.v = Array.from({ length: 7 }, () => new THREE.Vector3()); this.plane = new THREE.Plane(); this.clip = new THREE.Vector4(); this.q = new THREE.Vector4(); this.rot = new THREE.Matrix4(); this.hidden = [];
    this.none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.none.needsUpdate = true; // пока снимаем отражение, читать его нельзя
    this.vertHead = 'varying vec4 vMir; varying vec3 vMw; uniform mat4 mMir;\n'; this.vertBody = '{ vec4 q = modelMatrix * vec4(position, 1.); vMw = q.xyz; vMir = mMir * q; }\n';
    this.fragHead = 'varying vec4 vMir; varying vec3 vMw; uniform sampler2D tMir; uniform vec4 pMir; uniform float kMir, sMir;\n';
    this.fragBody = `
      if (kMir > .002 && vMir.w > 0.) {
        vec2 bend = (normal - nonPerturbedNormal).xy, uvm = vMir.xy / vMir.w;
        float pool = 1. - smoothstep(.05, .56, roughnessFactor), nv = saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
        // отражение верно только рядом с плоскостью: на перегибах дороги плавно уходим к обычному окружению
        float away = abs(dot(pMir.xyz, vMw) + pMir.w), fit = 1. - smoothstep(.35, 2.2, away);
        float spread = mix(.02, .0025, pool), lod = mix(2.6, .35, pool); vec3 m = vec3(0.); float w = 0.;
        for (int i = -3; i <= 3; i++) { float g = exp(-float(i * i) * .22); m += min(textureLod(tMir, uvm + bend * mix(.05, .022, pool) + vec2(0., float(i) * spread), lod).rgb, vec3(5.)) * g; w += g; }
        float f = mix(.34, 1., pow(1. - nv, 2.6));
        outgoingLight = mix(outgoingLight, outgoingLight * .22 + m / w, kMir * sMir * fit * f * mix(.62, .97, pool));
      }
    `;
  }
  size(w, h) { this.rt.setSize(Math.max(4, w >> 1), Math.max(4, h >> 1)); }
  // point и normal задают плоскость дороги; want — нужны ли отражения здесь
  render(renderer, scene, camera, point, normal, want, dt, skip) {
    this.k += ((want ? 1 : 0) - this.k) * (1 - Math.exp(-3 * dt)); if (!want && this.k < .02) { this.uniforms.kMir.value = this.k = 0; return; }
    const [pos, dir, view, up, target, look, tmp] = this.v, c = this.cam, U = this.uniforms; pos.setFromMatrixPosition(camera.matrixWorld);
    if (tmp.copy(pos).sub(point).dot(normal) < .15) { U.kMir.value = 0; return; }
    const refl = p => p.sub(point).reflect(normal).add(point); this.rot.extractRotation(camera.matrixWorld); dir.set(0, 0, -1).applyMatrix4(this.rot); up.set(0, 1, 0).applyMatrix4(this.rot).reflect(normal); look.copy(pos).add(dir); view.copy(pos); refl(view); target.copy(look); refl(target);
    c.position.copy(view); c.up.copy(up); c.lookAt(target); c.near = camera.near; c.far = camera.far; c.updateMatrixWorld(); c.projectionMatrix.copy(camera.projectionMatrix);
    U.mMir.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); U.pMir.value.set(normal.x, normal.y, normal.z, -normal.dot(point));
    // отсекаем всё, что ниже дороги
    this.plane.setFromNormalAndCoplanarPoint(normal, point).applyMatrix4(c.matrixWorldInverse); this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant); const e = c.projectionMatrix.elements, q = this.q;
    q.set((Math.sign(this.clip.x) + e[8]) / e[0], (Math.sign(this.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); this.clip.multiplyScalar(2 / this.clip.dot(q)); e[2] = this.clip.x; e[6] = this.clip.y; e[10] = this.clip.z + 1 - .01; e[14] = this.clip.w;
    for (const o of skip) if (o?.visible) { o.visible = false; this.hidden.push(o); }
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; U.kMir.value = 0; U.tMir.value = this.none; renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto;
    for (const o of this.hidden) o.visible = true; this.hidden.length = 0; U.kMir.value = this.k; U.tMir.value = this.rt.texture;
  }
  dispose() { this.rt.dispose(); this.none.dispose(); }
}
