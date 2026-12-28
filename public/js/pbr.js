import * as THREE from 'three';

// PBR-материалы, которые считаются при загрузке: цвет, рельеф и шероховатость из одной карты высот.
const rnd = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// бесшовный шум: x и y от 0 до 1, p — число ячеек на плитку
function noise(seed, p) {
  const r = rnd(seed), a = Float32Array.from({ length: p * p }, r);
  return (x, y) => { const X = x * p, Y = y * p, i = Math.floor(X), j = Math.floor(Y), f = X - i, g = Y - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), i0 = i % p, i1 = (i + 1) % p, j0 = j % p * p, j1 = (j + 1) % p * p; const u = a[j0 + i0] + (a[j0 + i1] - a[j0 + i0]) * s, v = a[j1 + i0] + (a[j1 + i1] - a[j1 + i0]) * s; return u + (v - u) * t; };
}
function fbm(seed, p, oct) { const L = Array.from({ length: oct }, (_, i) => noise(seed + i * 17, p << i)); let sum = 0; for (let i = 0; i < oct; i++) sum += .5 ** i; return (x, y) => { let v = 0; for (let i = 0; i < oct; i++) v += L[i](x, y) * .5 ** i; return v / sum; }; }
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
function image(N, data, srgb) {
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), im = g.createImageData(N, N); im.data.set(data); g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t;
}
// at(x, y) -> [r, g, b (0..255), высота, шероховатость (0..1)]
function bake(N, k, at) {
  const col = new Uint8ClampedArray(N * N * 4), nor = new Uint8ClampedArray(N * N * 4), rou = new Uint8ClampedArray(N * N * 4), H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x, [r, g, b, h, s] = at(x / N, y / N); col[q * 4] = r; col[q * 4 + 1] = g; col[q * 4 + 2] = b; H[q] = h; rou[q * 4 + 1] = s * 255; col[q * 4 + 3] = rou[q * 4 + 3] = nor[q * 4 + 3] = 255; }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = y * N + x, dx = (H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N]) * k, dy = (H[(y + 1) % N * N + x] - H[(y + N - 1) % N * N + x]) * k, l = 1 / Math.hypot(dx, dy, 1); nor[q * 4] = 127.5 - dx * l * 127.5; nor[q * 4 + 1] = 127.5 + dy * l * 127.5; nor[q * 4 + 2] = 127.5 + l * 127.5; }
  return { map: image(N, col, true), normalMap: image(N, nor), roughnessMap: image(N, rou), roughness: 1 };
}
const BAKE = {
  // кладка вперевязку: 8 кирпичей на 32 ряда, плитка 2×2 м
  brick() {
    const r = rnd(4), C = 8, W = 32, tone = Array.from({ length: C * W }, () => [r(), r(), r()]), fine = fbm(9, 64, 2), big = fbm(21, 3, 4), edge = noise(33, 96);
    return bake(512, 2.4, (x, y) => {
      const row = Math.floor(y * W), u = (x * C + (row % 2) * .5) % C, i = Math.floor(u), fx = u - i, fy = y * W - row, [a, b, c] = tone[row * C + i], n = fine(x, y), e = (edge(x, y) - .5) * .1;
      const dx = Math.min(fx, 1 - fx) * 4, dy = Math.min(fy, 1 - fy), m = step(.07 + e, .2 + e, Math.min(dx, dy)), soot = .62 + .5 * big(x, y);
      const v = (150 + a * 70 + (b > .9 ? -62 : 0) + (n - .5) * 80) * soot, grey = (128 + n * 60) * soot;
      return [grey + (v * 1.08 - grey) * m, grey + (v * .9 - grey) * m, grey + (v * (.8 + c * .1) - grey) * m, m * (.75 + c * .3) + n * .3, .98 - m * .16 + (n - .5) * .1];
    });
  },
  plaster() {
    const fine = fbm(51, 48, 3), big = fbm(52, 3, 5), crack = fbm(53, 5, 4);
    return bake(512, 1.6, (x, y) => { const n = fine(x, y), b = big(x, y), k = step(.012, 0, Math.abs(crack(x, y) - .5)) * step(.45, .6, b), chip = step(.68, .72, b + (n - .5) * .12), v = (196 + (n - .5) * 46) * (.72 + b * .42) * (1 - k * .5) * (1 - chip * .3); return [v, v * (.985 - chip * .08), v * (.96 - chip * .14), n * .5 - k * .8 - chip * .7, .9 + chip * .08]; });
  },
  // тротуарная плита с фаской
  slab() {
    const fine = fbm(61, 64, 2), big = fbm(62, 4, 4);
    return bake(256, 1.8, (x, y) => { const fx = x * 2 % 1, fy = y * 2 % 1, m = step(.0, .045, Math.min(fx, 1 - fx, fy, 1 - fy)), n = fine(x, y), v = (120 + n * 60) * (.7 + big(x, y) * .5) * (.45 + m * .55); return [v, v, v * 1.04, m + n * .25, .5 + big(x, y) * .5]; });
  },
};
const cache = {};
export const pbr = k => cache[k] ||= BAKE[k]();

// R — пятна ржавчины, G — царапины, B — мелкое зерно
let grimeTex;
export function grime() {
  if (grimeTex) return grimeTex;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), r = rnd(8); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
  for (let k = 0; k < 150; k++) { const x = r() * N, y = r() * N, a = (r() < .75 ? 0 : 1.2) + (r() - .5) * .7, l = 20 + r() ** 2 * 230, bend = (r() - .5) * 26; g.strokeStyle = `rgba(255,255,255,${.25 + r() * .75})`; g.lineWidth = .5 + r() ** 4 * 2.4; for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * l / 2, y + oy + Math.sin(a) * l / 2 + bend, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } }
  const s = g.getImageData(0, 0, N, N).data, spot = fbm(71, 5, 6), fine = fbm(72, 40, 3), d = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const q = (y * N + x) * 4; d[q] = clamp((spot(x / N, y / N) - .22) / .56) * 255; d[q + 1] = s[q]; d[q + 2] = clamp((fine(x / N, y / N) - .2) / .6) * 255; d[q + 3] = 255; }
  return grimeTex = image(N, d);
}

const GRIME_FRAG = `
  vec3 gw = pow(abs(normalize(vBn)), vec3(4.)); gw /= gw.x + gw.y + gw.z;
  vec3 gp = vBp + seed;
  vec3 g1 = texture2D(tGrime, gp.zy * .42).rgb * gw.x + texture2D(tGrime, gp.xz * .42).rgb * gw.y + texture2D(tGrime, gp.xy * .42).rgb * gw.z;
  vec3 g2 = texture2D(tGrime, gp.zy * 1.35 + .37).rgb * gw.x + texture2D(tGrime, gp.xz * 1.35 + .37).rgb * gw.y + texture2D(tGrime, gp.xy * 1.35 + .37).rgb * gw.z;
  float gh = g1.r * .7 + g2.r * .2 + g2.b * .1 + (1. - smoothstep(lowY.x, lowY.y, vBp.y)) * .13;
  float gt = mix(.86, .47, wear);
  float rust = smoothstep(gt, gt + .05, gh), bare = smoothstep(gt - .045, gt - .02, gh) * (1. - rust);
  float scr = clamp(g1.g * smoothstep(.05, .45, wear + g1.b * .25) + g2.g * smoothstep(.25, .9, wear), 0., 1.) * (1. - rust);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .43, .45), max(scr * .62, bare * .5));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.075, .024, .01), vec3(.40, .135, .035), g2.b * .75 + g2.r * .25), rust);
`;
const LAMP_FRAG = `
  { float up = dot(normal - nonPerturbedNormal, (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
    outgoingLight += diffuseColor.rgb * lampC * exp(-abs(vWy - 3.5) * .16) * clamp(1. + up * 1.6, .25, 1.9); }
`;
// Собирает шейдер материала из частей:
//  tile — развёртка в метрах для растянутых копий коробки, wear — ржавчина и царапины, lamp — свет улицы, mirror — отражение дороги, extra — своя правка
export function surface(mat, o) {
  const uni = {};
  if (o.wear) Object.assign(uni, { tGrime: { value: grime() }, wear: o.wear, seed: { value: o.seed || new THREE.Vector3() }, lowY: { value: new THREE.Vector2(...(o.low || [-9, -8])) } });
  if (o.lamp) uni.lampC = { value: o.lamp };
  if (o.tile) uni.tileM = { value: o.tile };
  if (o.mirror) Object.assign(uni, o.mirror.uniforms, { sMir: { value: o.strength } });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni); let vh = '', vb = '', fh = '';
    const F = (a, b) => { s.fragmentShader = s.fragmentShader.replace(a, b); };
    if (o.extra) o.extra(s);
    if (o.tile) { vh += 'uniform float tileM;\n'; s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_INSTANCING
      { vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)), an = abs(normal);
        vec2 q = uv * (an.x > .5 ? sc.zy : an.y > .5 ? sc.xz : sc.xy) / tileM + fract(instanceMatrix[3].xz * .13);
        #ifdef USE_MAP
          vMapUv = q;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = q;
        #endif
        #ifdef USE_ROUGHNESSMAP
          vRoughnessMapUv = q;
        #endif
      }
      #endif`); }
    if (o.wear) {
      vh += 'varying vec3 vBp, vBn;\n'; fh += 'varying vec3 vBp, vBn; uniform sampler2D tGrime; uniform float wear; uniform vec3 seed; uniform vec2 lowY;\n';
      vb += `vBp = position; vBn = normal;
      #ifdef USE_INSTANCING
        { vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBp = position * sc + instanceMatrix[3].xyz * .37; vBn = normal / sc; }
      #endif\n`;
      F('#include <color_fragment>', '#include <color_fragment>\n' + GRIME_FRAG);
      F('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, .42, max(scr, bare) * .7), .93, rust);');
      F('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(mix(metalnessFactor, .85, max(scr * .6, bare)), .08, rust);');
      F('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= (1. - rust) * (1. - max(scr, bare) * .6);
      #endif`);
    }
    if (o.lamp) { vh += 'varying float vWy;\n'; fh += 'varying float vWy; uniform vec3 lampC;\n'; vb += `{ vec4 q = vec4(position, 1.);
      #ifdef USE_INSTANCING
        q = instanceMatrix * q;
      #endif
      vWy = (modelMatrix * q).y; }\n`; F('#include <opaque_fragment>', LAMP_FRAG + '#include <opaque_fragment>'); }
    if (o.mirror) { vh += o.mirror.vertHead; fh += o.mirror.fragHead; vb += o.mirror.vertBody; F('#include <opaque_fragment>', o.mirror.fragBody + '#include <opaque_fragment>'); }
    s.vertexShader = vh + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vb); s.fragmentShader = fh + s.fragmentShader;
  };
  const key = ['tile', 'wear', 'lamp', 'mirror'].filter(k => o[k]).join('+') + (o.extra?.name || ''); mat.customProgramCacheKey = () => key; return mat;
}
