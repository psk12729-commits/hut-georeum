// 눈 오는 밤 골목. play.js 가 show, enter, shut, open 만 부르고 나머지는 여기서 움직인다
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { buildShop, WIDTH } from './shop.js';
import { WALLS, curtains, radial, random } from './textures.js';

const GAP = 0.12;
const KINDS = { cafes: 'cafe', korean: 'korean', chinese: 'chinese', japanese: 'japanese', western: 'western' };
const kindOf = (slug) => KINDS[/places-(?:dining-)?([a-z]+)/.exec(slug)?.[1]] || 'korean';
const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** 젖은 길: 비친 골목을 흐리게 깔고, 가게 불빛과 눈 쌓인 자리를 더한다 */
const WET = {
  name: 'WetRoad',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    glow: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    tint: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vPos;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vPos = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform vec4 glow[3];
    uniform vec3 tint[3];
    varying vec4 vUv;
    varying vec3 vPos;
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }
    void main() {
      vec2 p = vPos.xz;
      float grain = noise(p * 55.0) * .6 + noise(p * 120.0) * .4;
      float puddle = smoothstep(.42, .62, fbm(p * vec2(.55, 1.1)));
      vec2 uv = vUv.xy / vUv.w;
      vec2 ripple = (vec2(noise(p * 9.0), noise(p * 9.0 + 31.0)) - .5) * mix(.022, .004, puddle);
      float away = clamp(p.y / 7.0, 0.0, 1.0);
      vec3 mirror = vec3(0.0);
      float spread = mix(.02, .005, puddle) * (.4 + away);
      for (int i = -4; i <= 4; i++) {
        float o = float(i) / 4.0;
        mirror += min(texture2D(tDiffuse, uv + ripple + vec2(o * spread * .3, o * spread)).rgb, vec3(4.0)) * (1.0 - abs(o) * .6);
      }
      mirror /= 6.33;
      vec3 stone = mix(vec3(.018, .021, .029), vec3(.042, .046, .056), grain);
      vec3 lit = vec3(.012, .016, .028);
      for (int i = 0; i < 3; i++) {
        vec2 d = (p - glow[i].xy) * vec2(.62, .5);
        lit += tint[i] * glow[i].w * exp(-dot(d, d) * .55) * .9;
      }
      vec3 col = stone * (.5 + lit * 6.0) + mirror * mix(.2, .72, puddle);
      // 담 밑과 길가에 남은 눈
      float edge = smoothstep(.95, .3, p.y + (fbm(p * 2.2) - .5) * 1.1) * .75;
      float patches = smoothstep(.62, .74, fbm(p * 1.15 + 40.0)) * .3;
      float snow = clamp(edge + patches * (1.0 - puddle), 0.0, 1.0) * (.75 + .25 * grain);
      vec3 white = vec3(.1, .125, .18) + lit * .8;
      col = mix(col, white * (.7 + .3 * noise(p * 14.0)), snow * .85);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/** 뒷모습만 보이는 롱패딩 입은 사람. 손에 든 휴대폰 불빛이 켜져 있다 */
function buildWalker() {
  const body = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: '#23304a', roughness: 0.55 });
  const quilt = [];
  for (let i = 0; i <= 70; i++) {
    const t = i / 70;
    const base = 0.29 - t * 0.075 + Math.sin(t * Math.PI) * 0.035;
    quilt.push(new THREE.Vector2(base + Math.pow(Math.abs(Math.sin(t * Math.PI * 9)), 0.6) * 0.028, 0.38 + t * 0.98));
  }
  quilt.push(new THREE.Vector2(0.1, 1.42), new THREE.Vector2(0, 1.43));
  const add = (geometry, material, x, y, z, parent = body) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const trunk = add(new THREE.LatheGeometry(quilt, 28), coat, 0, 0, 0);
  trunk.scale.z = 0.82;
  const hood = add(new THREE.SphereGeometry(0.2, 24, 18), coat, 0, 1.55, 0);
  hood.scale.set(1, 1.08, 1.02);
  const fur = new THREE.MeshStandardMaterial({ color: '#b79a76', roughness: 1 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    add(new THREE.SphereGeometry(0.042, 7, 6), fur, Math.cos(a) * 0.165, 1.56 + Math.sin(a) * 0.18, -0.13);
  }
  const pants = new THREE.MeshStandardMaterial({ color: '#16171b', roughness: 0.9 });
  const shoes = new THREE.MeshStandardMaterial({ color: '#e8e2d5', roughness: 0.7 });
  const legs = [-0.1, 0.1].map((x) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.55, 0);
    add(new THREE.CapsuleGeometry(0.07, 0.36, 4, 10), pants, 0, -0.24, 0, leg);
    const shoe = add(new THREE.SphereGeometry(0.09, 12, 8), shoes, 0, -0.49, -0.045, leg);
    shoe.scale.set(0.85, 0.62, 1.55);
    body.add(leg);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.24, 1.24, 0);
    arm.rotation.z = side * 0.16;
    add(new THREE.CapsuleGeometry(0.078, 0.42, 4, 12), coat, 0, -0.26, 0, arm);
    body.add(arm);
    return arm;
  });
  arms[1].rotation.x = 1.15;
  const phone = add(new THREE.BoxGeometry(0.09, 0.17, 0.012), new THREE.MeshStandardMaterial({ color: '#0b0c10', emissive: '#bcd8ff', emissiveIntensity: 2.4 }), 0, -0.6, 0.02, arms[1]);
  phone.rotation.x = -1.2;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.8),
    new THREE.MeshBasicMaterial({ map: radial('rgba(0,0,0,.75)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  body.add(shadow);
  return { body, legs, arms };
}

export function createScene(canvas, { calm, windowOf }) {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  // 그래픽 카드 없이 그리는 기기에서는 움직이지 않는 한 장면만 그린다
  const gl = renderer.getContext();
  const chip = gl.getExtension('WEBGL_debug_renderer_info');
  const software = /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(chip ? chip.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  if (software) calm = true;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = !small;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0a0f1c');
  scene.fog = new THREE.Fog('#0d1424', 13, 34);
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight('#6f8fc9', '#1a1410', 0.75));
  const moon = new THREE.DirectionalLight('#9fbcf0', 1.15);
  moon.position.set(-7, 11, 9);
  moon.castShadow = !small;
  moon.shadow.mapSize.set(1536, 1536);
  Object.assign(moon.shadow.camera, { left: -11, right: 11, top: 9, bottom: -4, near: 1, far: 34 });
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);

  const road = new Reflector(new THREE.PlaneGeometry(70, 24), {
    shader: WET,
    textureWidth: small ? 512 : 1024,
    textureHeight: small ? 512 : 1024,
    clipBias: 0.002,
    multisample: 0,
  });
  road.rotation.x = -Math.PI / 2;
  road.position.z = 10;
  scene.add(road);

  // 양옆 어두운 이웃 건물과 뒤쪽 골목, 전봇대와 전깃줄
  const town = new THREE.Group();
  const r = random(77);
  const lit = new THREE.MeshStandardMaterial({ color: '#111', emissive: '#ffb567', emissiveMap: curtains(), emissiveIntensity: 0.55 });
  const unlit = new THREE.MeshStandardMaterial({ color: '#141a28', roughness: 0.25 });
  const snow = new THREE.MeshStandardMaterial({ color: '#cfd9ea', roughness: 1 });
  const block = (x, z, w, h, d, wall) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ ...WALLS[wall](wall + 11), color: '#c9cede', roughness: 0.95 }));
    mesh.material.map.repeat.set(w / 2, h / 2);
    mesh.position.set(x, h / 2, z - d / 2);
    mesh.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), snow);
    cap.position.set(x, h + 0.05, z - d / 2);
    town.add(mesh, cap);
    for (let wx = -w / 2 + 0.8; wx < w / 2 - 0.4; wx += 1.35)
      for (let wy = 3.4; wy < h - 0.7; wy += 1.6) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.95), r() > 0.72 ? lit : unlit);
        pane.position.set(x + wx, wy, z + 0.02);
        town.add(pane);
      }
  };
  for (let i = 0; i < 9; i++) block(-19 + i * 4.8, -5 - r() * 3, 4.6, 7 + r() * 5, 4, [4, 5, 1, 0][i % 4]);
  const sides = [new THREE.Group(), new THREE.Group()];
  sides.forEach((side, i) => {
    const before = town.children.length;
    for (let k = 0; k < 3; k++) block(k * 4.7 + 2.35, 0, 4.6, 4.9 + r() * 1.6, 3, [5, 1, 4, 0][(i * 2 + k) % 4]);
    for (const child of town.children.splice(before)) {
      if (i) child.position.x *= 1;
      else child.position.x *= -1;
      side.add(child);
    }
    scene.add(side);
  });
  scene.add(town);

  const steel = new THREE.MeshStandardMaterial({ color: '#4b4f55', roughness: 0.8 });
  const pole = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 8, 14), steel);
  post.position.y = 4;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.08), steel);
  arm.position.y = 6.3;
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.7, 16), steel);
  can.position.set(0.34, 5.7, 0);
  pole.add(post, arm, can);
  scene.add(pole);
  const wires = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const curve = new THREE.CatmullRomCurve3(
      Array.from({ length: 13 }, (_, k) => {
        const t = k / 12;
        return new THREE.Vector3(-16 + t * 32, 6.35 - i * 0.12 - Math.sin(((t * 2) % 1) * Math.PI) * (0.55 + i * 0.07), 0.95 + i * 0.05);
      }),
    );
    wires.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.012, 4), new THREE.MeshBasicMaterial({ color: '#05070c' })));
  }
  scene.add(wires);

  // 눈
  const flakes = small ? 420 : 900;
  const fall = new THREE.BufferGeometry();
  const place = new Float32Array(flakes * 3);
  const seed = new Float32Array(flakes);
  for (let i = 0; i < flakes; i++) {
    place.set([(r() - 0.5) * 24, r() * 9, -2 + r() * 11], i * 3);
    seed[i] = r();
  }
  fall.setAttribute('position', new THREE.BufferAttribute(place, 3));
  fall.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const flake = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 }, size: { value: 30 } },
    vertexShader: `
      attribute float seed; uniform float time; uniform float size; varying float a;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * (.42 + seed * .5), 9.0);
        p.x += sin(time * .6 + seed * 40.0) * .35 + time * .05;
        p.x = mod(p.x + 12.0, 24.0) - 12.0;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        a = (.35 + .65 * seed) * smoothstep(0.0, .6, p.y);
        gl_PointSize = size * (.5 + seed) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying float a;
      void main() {
        float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vec3(.86, .92, 1.0), smoothstep(.5, .12, d) * a * .8);
      }`,
  });
  const snowfall = new THREE.Points(fall, flake);
  snowfall.frustumCulled = false;
  scene.add(snowfall);

  const walker = buildWalker();
  scene.add(walker.body);
  const steps = new THREE.Group();
  scene.add(steps);
  const stepShape = new THREE.PlaneGeometry(0.13, 0.3);

  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: software ? 0 : 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.42, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let shops = [];
  let focus = null;
  const mouse = { x: 0, y: 0 };
  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  let shake = 0;
  let walking = null;
  let clock = 0;
  const tweens = new Set();

  const tween = (seconds, step) =>
    new Promise((done) => {
      if (calm) {
        step(1);
        done();
        return;
      }
      tweens.add({ at: 0, seconds, step, done });
    });

  /** 가게가 windowOf() 네모 안에 다 들어오는 거리를 구한다. 네모 밖으로는 하늘과 길이 이어진다 */
  function frame() {
    const alone = shops.length === 1;
    const span = shops.length * (WIDTH + GAP) + (alone ? 1.2 : 0.3);
    const vertical = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const back = Math.max(span / 2 / (vertical * camera.aspect), 2.12 / vertical);
    const middle = back * vertical - 0.5;
    if (!focus) return { eye: [0, middle + 0.75, back + 0.3], look: [0, middle, 0] };
    // 당겨도 간판이 네모 위로 나가지 않는 데까지만
    const near = Math.max(back * (alone ? 0.96 : 0.76), 2 / vertical);
    return { eye: [focus.x * 0.72, middle * 0.9 + 0.5, near], look: [focus.x * 0.66, near * vertical - 0.4, 0] };
  }

  let quality = 1;
  let raised = 0;
  const lens = { aim: null, now: null };
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const ratio = (software ? 1 : Math.min(devicePixelRatio, small ? 2 : 1.75)) * quality;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(ratio);
    composer.setSize(w, h);
    const box = canvas.getBoundingClientRect();
    const hole = windowOf?.() || { left: box.left, top: box.top, width: w, height: h };
    lens.aim = [hole.width, hole.height, box.left - hole.left, box.top - hole.top, w, h];
    pace = 16;
    if (calm) turnLens(1);
    flake.uniforms.size.value = 0.09 * hole.height * ratio;
    if (calm) settle();
  }

  /** 결과 글이 들어와 가게 자리가 줄면 화면을 툭 바꾸지 않고 따라 움직인다 */
  function turnLens(ease) {
    if (!lens.aim) return;
    const same = lens.now && lens.now[4] === lens.aim[4] && lens.now[5] === lens.aim[5];
    lens.now = same ? lens.now.map((value, i) => value + (lens.aim[i] - value) * ease) : lens.aim;
    camera.aspect = lens.now[0] / lens.now[1];
    camera.setViewOffset(...lens.now);
  }

  function settle() {
    turnLens(1);
    const view = frame();
    eye.set(...view.eye);
    look.set(...view.look);
  }

  const doorOf = (i) => new THREE.Vector3(shops[i].group.position.x + shops[i].doorX, 0, 0.62);

  function tick(dt) {
    clock += dt;
    for (const t of tweens) {
      t.at += dt;
      t.step(Math.min(1, t.at / t.seconds));
      if (t.at >= t.seconds) {
        tweens.delete(t);
        t.done();
      }
    }
    if (!shops.length) return;
    const ease = calm ? 1 : 1 - Math.exp(-dt * 3.2);
    turnLens(ease);
    const view = frame();
    eye.lerp(new THREE.Vector3(view.eye[0] + mouse.x * 0.75, view.eye[1] - mouse.y * 0.28, view.eye[2]), ease);
    look.lerp(new THREE.Vector3(view.look[0] + mouse.x * 0.12, view.look[1], view.look[2]), ease);
    camera.position.copy(eye);
    if (shake > 0) {
      camera.position.y += Math.sin(clock * 90) * shake * 0.09;
      camera.position.x += Math.sin(clock * 71) * shake * 0.05;
      shake = Math.max(0, shake - dt * 3.4);
    }
    camera.lookAt(look);
    shops.forEach((s, i) => {
      s.now = THREE.MathUtils.lerp(s.now ?? s.level, s.level * (1 + s.hover * 0.45), calm ? 1 : 1 - Math.exp(-dt * 9));
      s.light(s.now * (s.flicker ? (Math.sin(clock * 60) > 0 ? 1 : 0.15) : 1));
      road.material.uniforms.glow.value[i].set(s.group.position.x, 1.5, 0, s.now);
      road.material.uniforms.tint.value[i].copy(s.lamp);
    });
    for (let i = shops.length; i < 3; i++) road.material.uniforms.glow.value[i].w = 0;
    if (walking) {
      const swing = Math.sin(clock * 9.5);
      walker.legs[0].rotation.x = swing * 0.62;
      walker.legs[1].rotation.x = -swing * 0.62;
      walker.arms[0].rotation.x = -swing * 0.45;
      walker.body.position.y = Math.abs(Math.cos(clock * 9.5)) * 0.035;
    } else {
      for (const limb of [...walker.legs, walker.arms[0]]) limb.rotation.x *= 1 - ease;
      walker.body.scale.y = 1 + Math.sin(clock * 1.9) * 0.006;
    }
    flake.uniforms.time.value = calm ? 5 : clock;
    composer.render(dt);
  }

  let last = 0;
  let onScreen = true;
  let running = false;
  let pace = 16;
  function loop(now) {
    if (!onScreen || document.hidden) {
      running = false;
      return;
    }
    const took = now - last;
    tick(Math.min(0.05, took / 1000 || 0.016));
    // 느린 기기에서는 해상도를 낮춰 움직임을 지킨다
    if (took < 400) pace += (took - pace) * 0.04;
    if (pace > 27 && quality > 0.75) {
      quality -= 0.15;
      resize();
    } else if (pace < 13 && quality < 1 && raised < 2) {
      raised++;
      quality += 0.15;
      resize();
    }
    last = now;
    if (calm && !tweens.size) {
      running = false;
      return;
    }
    requestAnimationFrame(loop);
  }
  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) wake();
  }).observe(canvas);
  document.addEventListener('visibilitychange', () => !document.hidden && wake());
  new ResizeObserver(() => {
    resize();
    wake();
  }).observe(canvas);
  if (!calm && matchMedia('(pointer: fine)').matches)
    addEventListener('pointermove', (event) => {
      mouse.x = (event.clientX / innerWidth) * 2 - 1;
      mouse.y = (event.clientY / innerHeight) * 2 - 1;
    });

  const ray = new THREE.Raycaster();
  /** 화면에서 누른 자리에 있는 가게 */
  function shopAt(event) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
    const at = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.2), new THREE.Vector3());
    if (!at || at.y < -0.3 || at.y > 5.2) return -1;
    return shops.findIndex((s) => Math.abs(at.x - s.group.position.x) < WIDTH / 2);
  }

  return {
    shopAt,
    resize,
    /** 가게를 새로 세운다. 한 집만 넘기면 친구가 받은 화면이 된다. known 이면 문 닫은 집의 셔터를 미리 내려 둔다 */
    show(list, slug, known = false) {
      for (const s of shops) {
        scene.remove(s.group);
        s.dispose();
      }
      for (const t of tweens) t.done();
      tweens.clear();
      const kind = kindOf(slug);
      const start = (-(list.length - 1) * (WIDTH + GAP)) / 2;
      shops = list.map((shop, i) => {
        const built = buildShop({ ...shop, spot: i, tone: list[0].k }, kind);
        built.group.position.x = start + i * (WIDTH + GAP);
        built.clip.constant = 2.62;
        if (known && shop.date) {
          built.shutter.visible = built.paper.visible = true;
          built.shutter.position.y = built.shutterTo;
          built.level = 0.045;
        }
        scene.add(built.group);
        return built;
      });
      const edge = (list.length * (WIDTH + GAP)) / 2;
      sides[0].position.x = -edge - 0.1;
      sides[1].position.x = edge + 0.1;
      pole.position.set(edge + 0.2, 0, 1);
      steps.clear();
      focus = null;
      walker.body.position.set(list.length === 1 ? -1.6 : -WIDTH / 2, 0, 2.5);
      walker.body.rotation.y = 0.25;
      walking = null;
      resize();
      settle();
      wake();
    },
    hover(i) {
      shops.forEach((s, k) => (s.hover = k === i ? 1 : 0));
      wake();
    },
    /** i번째 가게 문 앞까지 걸어간다 */
    async enter(i, near = true) {
      focus = near ? { x: shops[i].group.position.x } : null;
      const from = walker.body.position.clone().setY(0);
      const to = doorOf(i).setZ(1.25);
      const way = to.clone().sub(from);
      const length = way.length();
      let trod = 0;
      walking = true;
      const turn = Math.atan2(-way.x, -way.z);
      const before = walker.body.rotation.y;
      wake();
      await tween(Math.min(1.9, 0.55 + length * 0.27), (k) => {
        const e = smooth(k);
        walker.body.position.x = from.x + way.x * e;
        walker.body.position.z = from.z + way.z * e;
        walker.body.rotation.y = before + (turn - before) * smooth(k * 5);
        if (length * e - trod > 0.42) {
          trod = length * e;
          const mark = new THREE.Mesh(stepShape, new THREE.MeshBasicMaterial({ color: '#03050a', transparent: true, opacity: 0.55, depthWrite: false }));
          const sideways = steps.children.length % 2 ? 0.11 : -0.11;
          mark.rotation.set(-Math.PI / 2, 0, turn);
          mark.position.set(walker.body.position.x + Math.cos(turn) * sideways, 0.014, walker.body.position.z - Math.sin(turn) * sideways);
          steps.add(mark);
        }
      });
      walking = null;
      const settled = walker.body.rotation.y;
      tween(0.3, (k) => (walker.body.rotation.y = settled * (1 - smooth(k))));
    },
    /** 셔터가 떨어지고 불이 나간다 */
    async shut(i, loud = true) {
      const s = shops[i];
      s.shutter.visible = true;
      if (loud) s.flicker = true;
      wake();
      await tween(loud ? 0.34 : 0.7, (k) => {
        s.shutter.position.y = s.shutterFrom + (s.shutterTo - s.shutterFrom) * k * k;
      });
      s.flicker = false;
      s.level = 0.045;
      s.hover = 0;
      if (loud) {
        shake = 1;
        tween(0.22, (k) => (s.shutter.position.y = s.shutterTo + Math.sin(k * Math.PI) * 0.07));
      }
      if (!s.paper) return;
      await tween(0.16, () => {});
      s.paper.visible = true;
      await tween(0.16, (k) => {
        s.paper.position.z = 0.17 + (1 - k) * 1.5;
        s.paper.scale.setScalar(1 + (1 - k) * 0.5);
      });
    },
    /** 문이 열리고 불이 밝아진다 */
    async open(i) {
      const s = shops[i];
      s.level = 1.3;
      focus = null;
      wake();
      await tween(0.6, (k) => (s.door.rotation.y = -smooth(k) * 1.25 * -s.mirrored));
    },
  };
}
