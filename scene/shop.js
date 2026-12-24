// 가게 한 채를 짓는다. 업종이 앞에 놓인 물건을, 가게 이름이 벽과 간판과 차양을 정한다
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WALLS, curtains, menu, notice, random, sign, stripes, wood } from './textures.js';

export const WIDTH = 4.3;
const DEPTH = 3;
const DOOR = { w: 1.12, h: 2.3 };
const LINTEL = 2.62;

const LOOKS = {
  cafe: { lamp: '#ffc27a', wood: '#6b4a31', trims: ['#26352f', '#e9e1d0', '#3b2a22', '#8c4d3a'] },
  korean: { lamp: '#ffb765', wood: '#7a5232', trims: ['#4a3222', '#6d4a2d', '#2f2a24', '#5b2f22'] },
  chinese: { lamp: '#ff9c55', wood: '#5a1f17', trims: ['#8f1f18', '#5f1512', '#a3271c', '#3a1512'] },
  japanese: { lamp: '#ffbf7d', wood: '#4a3324', trims: ['#2b211b', '#3a2a20', '#20262f', '#50382a'] },
  western: { lamp: '#ffc98a', wood: '#5d3b2a', trims: ['#1f3b33', '#5c1f27', '#24344d', '#e6dcc8'] },
};
const SIGNS = [
  { bg: '#fff4d8', fg: '#2a1c12', font: "'Do Hyeon'", glow: 0.36 },
  { bg: '#14392f', fg: '#ffe6b0', font: "'Song Myung'", frame: true },
  { bg: '#b3261b', fg: '#fff3dc', font: "'Black Han Sans'", glow: 0.6 },
  { bg: '#20262f', fg: '#ffd98f', font: "'Jua'" },
  { bg: '#f6c548', fg: '#241a10', font: "'Black Han Sans'", glow: 0.42 },
  { bg: '#4a2f1e', fg: '#ffe9c6', font: "'Song Myung'", frame: true },
  { bg: '#e9efe9', fg: '#1b4a6b', font: "'Do Hyeon'", glow: 0.34 },
];

const std = (props) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...props });

/** 같은 재질끼리 한 덩어리로 묶어 그리는 횟수를 줄인다 */
class Builder {
  parts = new Map();
  add(geometry, material, x = 0, y = 0, z = 0, turn = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }
  box(w, h, d, material, x, y, z, turn) {
    this.add(new THREE.BoxGeometry(w, h, d), material, x, y, z, turn);
  }
  soft(w, h, d, material, x, y, z, radius = 0.03, turn) {
    this.add(new RoundedBoxGeometry(w, h, d, 2, radius), material, x, y, z, turn);
  }
  tube(top, bottom, h, material, x, y, z, sides = 18, turn) {
    this.add(new THREE.CylinderGeometry(top, bottom, h, sides), material, x, y, z, turn);
  }
  turned(points, material, x, y, z) {
    const profile = points.map(([r, h]) => new THREE.Vector2(r, h));
    this.add(new THREE.LatheGeometry(profile, 22), material, x, y, z);
  }
  /** 벽은 넓이에 맞춰 무늬가 늘어나지 않게 바깥 좌표로 입힌다 */
  wall(w, h, d, material, x, y, z) {
    const g = new THREE.BoxGeometry(w, h, d);
    const { position, normal, uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) {
      const side = Math.abs(normal.getX(i)) > 0.5;
      uv.setXY(i, ((side ? position.getZ(i) : position.getX(i)) + x) / 2, (position.getY(i) + y) / 2);
    }
    this.add(g, material, x, y, z);
  }
  finish(group) {
    for (const [material, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), material);
      mesh.castShadow = mesh.receiveShadow = !material.transparent;
      group.add(mesh);
      for (const g of list) g.dispose();
    }
  }
}

function plant(b, r, x, z, size) {
  const pot = std({ color: ['#8d5a3f', '#4a4d4c', '#cfc6b4'][Math.floor(r() * 3)] });
  const leaf = std({ color: ['#2f5a37', '#3f6b3a', '#264a34'][Math.floor(r() * 3)], roughness: 0.6, side: THREE.DoubleSide });
  b.tube(0.17 * size, 0.12 * size, 0.3 * size, pot, x, 0.15 * size, z);
  for (let i = 0; i < 26; i++) {
    const g = new THREE.SphereGeometry(0.13 * size, 6, 4);
    g.scale(0.42, 1.5, 0.1);
    g.translate(0, 0.2 * size, 0);
    const lean = 0.25 + r() * 0.75;
    b.add(g, leaf, x, (0.28 + r() * 0.42) * size, z, [Math.sin(i * 2.4) * lean, i * 2.4, Math.cos(i * 2.4) * lean]);
  }
}

function stool(b, x, z, color) {
  const plastic = std({ color, roughness: 0.45 });
  b.tube(0.15, 0.17, 0.05, plastic, x, 0.44, z);
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
    b.box(0.045, 0.43, 0.045, plastic, x + dx * 0.11, 0.21, z + dz * 0.11, [dz * -0.09, 0, dx * 0.09]);
}

function table(b, x, z, top, leg) {
  b.tube(0.34, 0.34, 0.04, top, x, 0.72, z, 28);
  b.tube(0.03, 0.03, 0.7, leg, x, 0.36, z, 10);
  b.tube(0.2, 0.22, 0.03, leg, x, 0.015, z);
}

function lantern(b, x, y, z, paper, cap, size = 1) {
  const profile = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    profile.push([(0.05 + Math.sin(a) * 0.17 + (i % 2 ? 0.006 : 0)) * size, -Math.cos(a) * 0.23 * size]);
  }
  b.turned(profile, paper, x, y, z);
  b.tube(0.07 * size, 0.07 * size, 0.05 * size, cap, x, y + 0.24 * size, z);
  b.tube(0.07 * size, 0.07 * size, 0.05 * size, cap, x, y - 0.24 * size, z);
  b.tube(0.008, 0.008, 0.5, cap, x, y + 0.5 * size, z, 5);
}

/** 업종마다 가게 앞에 내놓는 것. side 는 문이 있는 쪽이라, 메뉴판과 겹치지 않게 반대쪽부터 놓는다 */
const FRONTS = {
  cafe(b, r, at, m, side) {
    plant(b, r, at - 0.98 * side, 0.42, 1.2);
    table(b, at - 0.25 * side, 0.85, m.pale, m.metal);
    stool(b, at - 0.8 * side, 0.98, '#2d3a36');
    stool(b, at + 0.3 * side, 1.0, '#2d3a36');
    b.tube(0.045, 0.035, 0.09, m.pale, at - 0.17 * side, 0.79, 0.88);
  },
  korean(b, r, at, m, side) {
    const jar = std({ color: '#3a2219', roughness: 0.28, metalness: 0.1 });
    for (const [x, z, s] of [[-1.0, 0.5, 1.1], [-0.42, 0.42, 0.85], [-0.66, 0.95, 0.7]]) {
      b.turned([[0, 0], [0.17, 0], [0.27, 0.16], [0.31, 0.34], [0.25, 0.52], [0.2, 0.58]].map(([a, c]) => [a * s, c * s]), jar, at + x * side, 0, z);
      b.turned([[0, 0.12], [0.05, 0.12], [0.22, 0.03], [0.24, 0]].map(([a, c]) => [a * s, c * s]), jar, at + x * side, 0.58 * s, z);
    }
    stool(b, at + 0.28 * side, 0.6, '#b3261b');
  },
  chinese(b, r, at, m, side) {
    for (const x of [-1.13, 0.95]) lantern(b, at + x * side, 2.12, 0.55, m.redPaper, m.gold, 1.15);
    const stone = std({ color: '#8f8a80' });
    for (const x of [-0.85, 0.1]) {
      b.soft(0.44, 0.34, 0.44, stone, at + x * side, 0.17, 0.55);
      plant(b, r, at + x * side, 0.55, 1.15);
    }
  },
  japanese(b, r, at, m, side) {
    lantern(b, at + 1.02 * side, 1.95, 0.5, m.warmPaper, m.black, 1.35);
    const barrel = std({ color: '#d9c49a' });
    const rope = std({ color: '#9b7b45' });
    for (const [x, y] of [[-0.95, 0.24], [-0.45, 0.24], [-0.7, 0.72]]) {
      b.tube(0.24, 0.23, 0.46, barrel, at + x * side, y, 0.5, 24);
      b.tube(0.248, 0.248, 0.04, rope, at + x * side, y + 0.12, 0.5, 24);
      b.tube(0.243, 0.243, 0.04, rope, at + x * side, y - 0.12, 0.5, 24);
    }
    plant(b, r, at + 0.25 * side, 0.5, 0.95);
  },
  western(b, r, at, m, side) {
    const x = at - 0.85 * side;
    b.turned([[0, 0], [0.24, 0], [0.31, 0.35], [0.31, 0.45], [0.24, 0.8], [0, 0.8]], m.wood, x, 0, 0.7);
    for (const y of [0.15, 0.3, 0.52, 0.67]) b.tube(0.305, 0.305, 0.03, m.metal, x, y, 0.7, 24);
    b.turned([[0, 0], [0.045, 0], [0.045, 0.2], [0.016, 0.27], [0.016, 0.36], [0, 0.36]], std({ color: '#12301f', roughness: 0.2 }), x, 0.8, 0.7);
    plant(b, r, at - 0.28 * side, 0.45, 1.05);
    plant(b, r, at + 0.24 * side, 0.45, 1.3);
  },
};

/** 업종마다 다른 안쪽 벽 */
const BACKS = {
  shelves(b, r, x, m, rows, pick) {
    for (const y of rows) {
      b.box(2.2, 0.05, 0.24, m.wood, x, y, -2.24);
      for (let at = -1; at < 1; at += 0.13 + r() * 0.07) {
        const h = 0.12 + r() * 0.17;
        const ware = std({ color: pick(['#e8dcc4', '#7b3b2a', '#365c50', '#b98a3c', '#2d4059', '#d9d9d2']), roughness: 0.35 });
        b.tube(0.035 + r() * 0.02, 0.045, h, ware, x + at, y + 0.03 + h / 2, -2.24, 10);
      }
    }
  },
  // 벽에 줄지어 붙인 차림표
  papers(b, r, x, seed) {
    for (let i = 0; i < 7; i++) {
      const paper = std({ map: menu(seed + i, i % 3 ? '#f7eed8' : '#f2c94f', '#3a2418') });
      b.add(new THREE.PlaneGeometry(0.24, 0.62), paper, x - 0.99 + i * 0.33, 1.78, -2.36, [0, 0, (r() - 0.5) * 0.05]);
    }
  },
  // 붉은 벽판과 금색 둥근 창
  moon(b, x, m) {
    b.box(2.36, 1.3, 0.03, std({ color: '#9c2a1e' }), x, 1.75, -2.36);
    b.add(new THREE.TorusGeometry(0.5, 0.035, 8, 40), m.gold, x, 1.78, -2.32);
    for (const [w, h, dx, dy] of [[0.9, 0.03, 0, 0.17], [0.9, 0.03, 0, -0.17], [0.03, 0.9, 0.17, 0], [0.03, 0.9, -0.17, 0]])
      b.box(w, h, 0.03, m.gold, x + dx, 1.78 + dy, -2.32);
    for (const dx of [-0.85, 0.85]) b.box(0.24, 0.86, 0.03, m.gold, x + dx, 1.78, -2.33);
  },
  // 포도주 병을 뉘어 꽂은 장
  wine(b, x, m) {
    b.box(2.2, 1.02, 0.06, m.wood, x, 1.8, -2.34);
    const bottle = std({ color: '#2b4a35', roughness: 0.25 });
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 11; i++) b.tube(0.05, 0.05, 0.12, (row + i) % 3 ? bottle : m.gold, x - 0.95 + i * 0.19, 1.45 + row * 0.23, -2.26, 10, [Math.PI / 2, 0, 0]);
  },
};

export function buildShop(shop, kind) {
  const r = random(shop.k);
  const pick = (list) => list[Math.floor(r() * list.length)];
  const style = LOOKS[kind];
  const group = new THREE.Group();
  const b = new Builder();
  const mirrored = r() > 0.5 ? -1 : 1;
  const doorX = 1.15 * mirrored;
  const windowX = -0.62 * mirrored;
  const windowW = 2.45;

  const wallLook = WALLS[(shop.tone + shop.spot * 3) % WALLS.length](shop.k);
  const trim = std({ color: pick(style.trims), roughness: 0.55 });
  const m = {
    wall: std({ ...wallLook, roughness: 0.92 }),
    trim,
    wood: std({ ...wood(style.wood, shop.k), roughness: 0.7 }),
    metal: std({ color: '#33363a', metalness: 0.8, roughness: 0.4 }),
    pale: std({ color: '#ded5c4', roughness: 0.5 }),
    black: std({ color: '#17151a', roughness: 0.6 }),
    gold: std({ color: '#c79a45', metalness: 0.7, roughness: 0.35 }),
    redPaper: std({ color: '#c02a1c', emissive: '#ff3a18', emissiveIntensity: 1.5 }),
    warmPaper: std({ color: '#f3dcb4', emissive: '#ffa24d', emissiveIntensity: 1.35 }),
    bulb: std({ color: '#fff', emissive: style.lamp, emissiveIntensity: 7 }),
    room: std({ color: '#c59a6b', emissive: style.lamp, emissiveIntensity: 0.34, roughness: 1 }),
    floor: std({ ...wood('#8a6244', shop.k + 5), emissive: style.lamp, emissiveIntensity: 0.05 }),
    dark: std({ color: '#101114', roughness: 0.25, metalness: 0.4 }),
    snow: std({ color: '#dfe7f2', roughness: 0.95 }),
  };

  // 건물 몸통: 가게 앞을 비워 두고 둘러 짓는다
  const top = 5.1 + (shop.k % 4) * 0.28;
  const half = WIDTH / 2;
  const wl = windowX - windowW / 2;
  const wr = windowX + windowW / 2;
  const dl = doorX - DOOR.w / 2;
  const dr = doorX + DOOR.w / 2;
  const sill = 0.62;
  b.wall(WIDTH, top - LINTEL, DEPTH, m.wall, 0, (top + LINTEL) / 2, -DEPTH / 2);
  b.wall(windowW, sill, 0.22, m.wall, windowX, sill / 2, -0.11);
  const posts = [[-half, Math.min(wl, dl)], [Math.min(wr, dr), Math.max(wl, dl)], [Math.max(wr, dr), half]];
  for (const [from, to] of posts) if (to - from > 0.01) b.wall(to - from, LINTEL, 0.3, m.wall, (from + to) / 2, LINTEL / 2, -0.15);
  b.wall(0.12, LINTEL, DEPTH, m.wall, -half + 0.06, LINTEL / 2, -DEPTH / 2);
  b.wall(0.12, LINTEL, DEPTH, m.wall, half - 0.06, LINTEL / 2, -DEPTH / 2);

  // 안쪽
  b.box(WIDTH - 0.24, LINTEL, 0.05, m.room, 0, LINTEL / 2, -2.4);
  b.box(WIDTH - 0.24, 0.05, 2.4, m.floor, 0, 0.02, -1.2);
  b.box(WIDTH - 0.24, 0.05, 2.4, m.room, 0, LINTEL - 0.03, -1.2);
  b.soft(2.1, 1, 0.5, m.wood, windowX, 0.5, -1.85);
  b.box(2.2, 0.06, 0.6, m.pale, windowX, 1.03, -1.85);
  if (kind === 'korean') BACKS.papers(b, r, windowX, shop.k);
  else if (kind === 'chinese') BACKS.moon(b, windowX, m);
  else if (kind === 'western') BACKS.wine(b, windowX, m);
  else BACKS.shelves(b, r, windowX, m, kind === 'japanese' ? [1.75] : [1.55, 1.98], pick);
  for (const x of pick([[-0.72, 0, 0.72], [-0.5, 0.5], [-0.86, -0.29, 0.29, 0.86]])) {
    b.tube(0.006, 0.006, 0.55, m.black, windowX + x, 2.33, -0.95, 5);
    b.turned([[0.03, 0.17], [0.05, 0.15], [0.17, 0]], trim, windowX + x, 1.92, -0.95);
    b.add(new THREE.SphereGeometry(0.062, 12, 10), m.bulb, windowX + x, 1.95, -0.95);
  }
  for (const x of [-0.62, 0.55]) {
    table(b, windowX + x, -0.9, m.wood, m.metal);
    stool(b, windowX + x - 0.4, -0.85, '#4a3222');
    stool(b, windowX + x + 0.4, -0.85, '#4a3222');
  }

  // 안쪽 벽의 액자와 메뉴 종이, 자리에 앉은 손님
  for (let i = 0, n = 2 + Math.floor(r() * 3); i < n; i++) {
    const w = 0.2 + r() * 0.16;
    b.box(w, 0.3 + r() * 0.12, 0.03, std({ color: pick(['#e9dfc8', '#93402f', '#38564e', '#d6b25e', '#efe9dc']) }), doorX - 0.36 + i * 0.3, 1.5 + r() * 0.35, -2.36);
  }
  for (const x of [-1.02, -0.22, 0.15, 0.95]) {
    if (r() > 0.62) continue;
    const wear = std({ color: pick(['#4d5d78', '#7a3f38', '#c9bfa9', '#3e5646', '#8a6a48']), roughness: 0.9 });
    const facing = x === -1.02 || x === 0.15 ? 1 : -1;
    b.add(new THREE.CapsuleGeometry(0.15, 0.34, 4, 12), wear, windowX + x, 0.78, -0.86, [0, 0, -0.12 * facing]);
    b.add(new THREE.SphereGeometry(0.115, 16, 12), std({ color: '#d9a583' }), windowX + x + 0.05 * facing, 1.2, -0.86);
    b.add(new THREE.SphereGeometry(0.128, 16, 12, 0, 6.3, 0, 1.75), std({ color: pick(['#1d1614', '#3a241a', '#2a2023']) }), windowX + x + 0.035 * facing, 1.225, -0.885, [-0.35, 0, 0.45 * facing]);
  }

  // 창틀과 유리
  const frame = (x, y, w, h, bar = 0.07) => {
    b.box(w, bar, 0.14, trim, x, y - h / 2 + bar / 2, -0.04);
    b.box(w, bar, 0.14, trim, x, y + h / 2 - bar / 2, -0.04);
    b.box(bar, h, 0.14, trim, x - w / 2 + bar / 2, y, -0.04);
    b.box(bar, h, 0.14, trim, x + w / 2 - bar / 2, y, -0.04);
  };
  const winH = LINTEL - sill;
  frame(windowX, sill + winH / 2, windowW, winH);
  const lattice = { korean: [7, 3], japanese: [13, 0], chinese: [5, 2], cafe: [2, 0], western: [4, 3] }[kind];
  for (let i = 1; i < lattice[0]; i++) b.box(0.028, winH, 0.05, trim, wl + (windowW * i) / lattice[0], sill + winH / 2, -0.03);
  for (let i = 1; i < lattice[1]; i++) b.box(windowW, 0.028, 0.05, trim, windowX, sill + (winH * i) / lattice[1], -0.03);
  b.box(windowW + 0.16, 0.07, 0.3, trim, windowX, sill, 0.05);
  b.box(windowW + 0.1, 0.03, 0.2, m.snow, windowX, sill + 0.05, 0.09);
  frame(doorX, LINTEL / 2, DOOR.w + 0.12, LINTEL, 0.1);

  // 처마, 간판, 이층
  const cap = std({ color: '#2b2928', roughness: 0.7 });
  b.box(WIDTH + 0.14, 0.12, DEPTH + 0.2, cap, 0, top + 0.05, -DEPTH / 2);
  b.soft(WIDTH + 0.1, 0.13, DEPTH + 0.14, m.snow, 0, top + 0.15, -DEPTH / 2, 0.06);
  b.box(WIDTH, 0.09, 0.22, trim, 0, 3.52, 0.06);
  b.box(WIDTH - 0.1, 0.05, 0.18, m.snow, 0, 3.59, 0.07);
  const glowUp = r() > 0.45;
  const upstairs = std({ color: '#1a1d26', emissive: glowUp ? '#ffb46a' : '#22304a', emissiveIntensity: glowUp ? 0.8 : 0.35, emissiveMap: glowUp ? curtains() : null, roughness: 0.2 });
  for (const x of [-1.1, 1.1]) {
    b.box(1.02, 1.05, 0.05, upstairs, x, 4.28, 0.005);
    for (const bar of [-0.5, 0, 0.5]) b.box(0.05, 1.1, 0.08, trim, x + bar, 4.28, 0.03);
    b.box(1.12, 0.06, 0.2, trim, x, 3.73, 0.08);
    b.box(1.08, 0.04, 0.16, m.snow, x, 3.78, 0.09);
  }
  if (r() > 0.35) {
    const unit = std({ color: '#b9bab4', roughness: 0.6 });
    b.soft(0.72, 0.5, 0.3, unit, 0, 4.12, 0.2);
    b.add(new THREE.TorusGeometry(0.17, 0.014, 6, 24), m.black, -0.1, 4.12, 0.36);
    b.tube(0.15, 0.15, 0.02, m.black, -0.1, 4.12, 0.345, 20, [Math.PI / 2, 0, 0]);
    b.box(0.7, 0.04, 0.28, m.snow, 0, 4.39, 0.2);
  }
  b.tube(0.045, 0.045, top - 0.2, m.metal, half - 0.13, top / 2, 0.07, 10);

  // 차양: 줄무늬, 민무늬, 일본식 천
  const cloth = (props) => std({ roughness: 0.9, side: THREE.DoubleSide, ...props });
  if (kind === 'japanese') {
    const color = pick(['#23344f', '#6b1f22', '#e4dac5']);
    const fabric = cloth({ color, emissive: color, emissiveIntensity: 0.12 });
    for (let i = 0; i < 4; i++) {
      const g = new THREE.PlaneGeometry(0.265, 0.74, 5, 5);
      for (let v = 0; v < g.attributes.position.count; v++)
        g.attributes.position.setZ(v, Math.sin(g.attributes.position.getX(v) * 16 + i) * 0.03 * (0.4 - g.attributes.position.getY(v)));
      g.computeVertexNormals();
      b.add(g, fabric, doorX - 0.42 + i * 0.28, 2.18, 0.16);
    }
    b.tube(0.018, 0.018, 1.3, m.wood, doorX, 2.56, 0.16, 8, [0, 0, Math.PI / 2]);
  } else if (kind !== 'chinese' && r() > 0.25) {
    const [a, c] = pick([['#a93a2a', '#f0e4cc'], ['#1f4d40', '#efe6d2'], ['#26405f', '#f1ead9'], ['#c98a2b', '#f5ecd7']]);
    const fabric = cloth(r() > 0.35 ? { map: stripes(a, c, 13) } : { color: a });
    const slope = new THREE.PlaneGeometry(WIDTH - 0.3, 0.92);
    b.add(slope, fabric, 0, 2.62, 0.45, [-1.12, 0, 0]);
    const lip = new THREE.PlaneGeometry(WIDTH - 0.3, 0.2, 52, 1);
    for (let v = 53; v < 106; v++) lip.attributes.position.setY(v, -0.06 - Math.abs(Math.sin(((v - 53) / 52) * Math.PI * 13)) * 0.07);
    b.add(lip, fabric, 0, 2.34, 0.865);
  }
  if (kind === 'chinese') {
    const lacquer = std({ color: '#a3211a', roughness: 0.35 });
    for (const x of [-half + 0.14, half - 0.14]) b.tube(0.1, 0.1, LINTEL, lacquer, x, LINTEL / 2, 0.12, 16);
    b.box(WIDTH, 0.12, 0.34, m.gold, 0, LINTEL + 0.02, 0.1);
  }

  const face = SIGNS[(shop.tone + shop.spot * 2) % SIGNS.length];
  const glow = face.glow ?? 0.72;
  const board = sign(shop.n, { ...face, font: `${face.font}, 'Do Hyeon'` });
  const signFace = std({ map: board.map, emissive: '#fff', emissiveMap: board.glow, emissiveIntensity: glow, roughness: 0.6 });
  b.soft(3.72, 0.84, 0.2, m.black, 0, 3.02, 0.13, 0.04);
  b.box(3.6, 0.035, 0.16, m.snow, 0, 3.46, 0.14);
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.74), signFace);
  signMesh.position.set(0, 3.02, 0.236);
  group.add(signMesh);

  // 메뉴판과 업종 소품
  const chalk = std({ map: menu(shop.k, '#20312b', '#f2ead8') });
  b.box(0.52, 0.86, 0.05, m.wood, doorX - 0.92 * mirrored, 0.45, 0.72, [-0.16, 0.15 * mirrored, 0]);
  b.add(new THREE.PlaneGeometry(0.44, 0.74), chalk, doorX - 0.92 * mirrored, 0.455, 0.755, [-0.16, 0.15 * mirrored, 0]);
  FRONTS[kind](b, r, windowX, m, mirrored);
  b.box(DOOR.w + 0.5, 0.08, 0.55, std({ color: '#6c6a66' }), doorX, 0.04, 0.26);
  b.finish(group);

  const glass = new THREE.MeshPhysicalMaterial({ color: '#dfe9ee', transparent: true, opacity: 0.13, roughness: 0.06, metalness: 0.1, clearcoat: 1 });
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(windowW, winH), glass);
  pane.position.set(windowX, sill + winH / 2, -0.02);
  group.add(pane);

  // 열리는 문
  const door = new THREE.Group();
  door.position.set(doorX - (DOOR.w / 2) * mirrored, 0.08, -0.06);
  const leaf = new Builder();
  const dx = (DOOR.w / 2) * mirrored;
  for (const [w, h, x, y] of [[DOOR.w, 0.14, 0, 0.07], [DOOR.w, 0.5, 0, 0.32], [DOOR.w, 0.12, 0, LINTEL - 0.16], [0.12, LINTEL - 0.1, -DOOR.w / 2 + 0.06, LINTEL / 2 - 0.05], [0.12, LINTEL - 0.1, DOOR.w / 2 - 0.06, LINTEL / 2 - 0.05]])
    leaf.box(w, h, 0.07, kind === 'korean' || kind === 'japanese' ? m.wood : trim, dx + x, y, 0);
  leaf.tube(0.02, 0.02, 0.5, m.gold, dx + 0.4 * mirrored, 1.15, 0.08, 10);
  leaf.finish(door);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.w - 0.2, LINTEL - 0.8), glass);
  doorGlass.position.set(dx, 1.5, 0);
  door.add(doorGlass);
  group.add(door);

  // 셔터: 물결진 철판이 앞을 덮으며 내려온다
  const sw = WIDTH - 0.26;
  const sh = LINTEL;
  const slats = new THREE.PlaneGeometry(sw, sh, 1, 200);
  for (let v = 0; v < slats.attributes.position.count; v++) {
    const phase = ((slats.attributes.position.getY(v) + sh / 2) / 0.13) % 1;
    slats.attributes.position.setZ(v, Math.sqrt(Math.max(0, Math.sin(phase * Math.PI))) * 0.035);
  }
  slats.computeVertexNormals();
  // 간판 뒤 상자에서 풀려나오듯 위쪽은 잘라 보이지 않게 한다
  const clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), LINTEL);
  const steel = std({ color: '#8d9298', metalness: 0.75, roughness: 0.42, clippingPlanes: [clip], side: THREE.DoubleSide });
  const shutter = new THREE.Group();
  const curtain = new THREE.Mesh(slats, steel);
  curtain.castShadow = true;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.09, 0.09), steel);
  rail.position.y = -sh / 2 + 0.045;
  shutter.add(curtain, rail);
  shutter.position.set(0, sh * 1.5 + 0.02, 0.09);
  shutter.visible = false;
  group.add(shutter);

  let paper = null;
  if (shop.date) {
    paper = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 1.14), new THREE.MeshBasicMaterial({ map: notice(shop.date), color: '#d8d2c6', side: THREE.DoubleSide }));
    paper.position.set(windowX * 0.5, 1.7, 0.17);
    paper.rotation.z = -0.05;
    paper.visible = false;
    group.add(paper);
  }

  // 안에서 새어 나오는 불빛
  const inside = new THREE.PointLight(style.lamp, 9, 7, 1.7);
  inside.position.set(windowX * 0.4, 1.95, -0.9);
  const spill = new THREE.SpotLight(style.lamp, 26, 9, 1.05, 0.9, 1.5);
  spill.position.set(0, 2.5, 0.5);
  spill.target.position.set(0, 0, 3);
  group.add(inside, spill, spill.target);

  const glowing = [
    [m.bulb, 7],
    [m.room, 0.34],
    [m.floor, 0.05],
    [m.redPaper, 1.5],
    [m.warmPaper, 1.35],
    [signFace, glow],
  ];
  return {
    group,
    shop,
    door,
    doorX,
    mirrored,
    shutter,
    shutterFrom: sh * 1.5 + 0.02,
    shutterTo: sh / 2 + 0.02,
    clip,
    paper,
    lamp: new THREE.Color(style.lamp),
    level: 1,
    hover: 0,
    light(level) {
      for (const [material, full] of glowing) material.emissiveIntensity = full * level;
      signFace.color.setScalar(0.25 + 0.75 * Math.min(1, level));
      inside.intensity = 9 * level;
      spill.intensity = 26 * level;
    },
    dispose() {
      group.traverse((node) => {
        node.geometry?.dispose();
        if (!node.material) return;
        for (const key of ['map', 'bumpMap', 'emissiveMap']) node.material[key]?.dispose();
        node.material.dispose();
      });
    },
  };
}
