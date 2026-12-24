// 벽돌, 타일, 나무, 간판 같은 겉면을 캔버스에 그려 만든다. 받아 오는 그림 파일은 없다
import * as THREE from 'three';

export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(w, h, draw) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  draw(el.getContext('2d'), w, h);
  return el;
}

function texture(el, repeat = true, color = true) {
  const map = new THREE.CanvasTexture(el);
  if (color) map.colorSpace = THREE.SRGBColorSpace;
  if (repeat) map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  return map;
}

const shade = (hex, amount) => {
  const c = new THREE.Color(hex);
  const hsl = c.getHSL({});
  return `#${c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(0, hsl.l + amount))).getHexString()}`;
};

function speckle(g, w, h, r, count, alpha) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${r() * alpha})`;
    g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

/** 줄눈이 있는 벽: 벽돌이나 타일. 색 그림과 높낮이 그림을 같은 자리에서 만든다 */
function blocks(color, bw, bh, offset, seed, wobble) {
  const size = 512;
  const gap = 4;
  const r = random(seed);
  const cells = [];
  for (let y = 0, row = 0; y < size; y += bh, row++)
    for (let x = row % 2 ? -bw * offset : 0; x < size; x += bw) cells.push([x, y, (r() - 0.5) * wobble]);
  const map = canvas(size, size, (g) => {
    g.fillStyle = shade(color, -0.13);
    g.fillRect(0, 0, size, size);
    for (const [x, y, tone] of cells) {
      g.fillStyle = shade(color, tone);
      g.fillRect(x + gap / 2, y + gap / 2, bw - gap, bh - gap);
      g.fillStyle = 'rgba(255,255,255,.07)';
      g.fillRect(x + gap / 2, y + gap / 2, bw - gap, 3);
    }
    speckle(g, size, size, r, 5000, 0.09);
  });
  const bump = canvas(size, size, (g) => {
    g.fillStyle = '#222';
    g.fillRect(0, 0, size, size);
    for (const [x, y, tone] of cells) {
      const v = Math.round(190 + tone * 300);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + gap / 2, y + gap / 2, bw - gap, bh - gap);
    }
  });
  return { map: texture(map), bumpMap: texture(bump, true, false), bumpScale: 1.6 };
}

function plaster(color, seed) {
  const r = random(seed);
  const map = canvas(512, 512, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      const y = r() * h;
      const radius = 30 + r() * 110;
      const blot = g.createRadialGradient(x, y, 0, x, y, radius);
      blot.addColorStop(0, `rgba(${r() > 0.5 ? '255,240,220' : '20,16,12'},.07)`);
      blot.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = blot;
      g.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    }
    // 빗물 자국
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(20,18,14,${0.02 + r() * 0.05})`;
      g.fillRect(r() * w, 0, 2 + r() * 9, h * (0.2 + r() * 0.8));
    }
    speckle(g, w, h, r, 9000, 0.08);
  });
  const t = texture(map);
  return { map: t, bumpMap: t, bumpScale: 0.5 };
}

function planks(color, seed, width = 64) {
  const r = random(seed);
  const map = canvas(512, 512, (g, w, h) => {
    for (let x = 0; x < w; x += width) {
      g.fillStyle = shade(color, (r() - 0.5) * 0.07);
      g.fillRect(x, 0, width, h);
      for (let i = 0; i < 16; i++) {
        g.strokeStyle = `rgba(15,8,2,${0.05 + r() * 0.14})`;
        g.lineWidth = 0.6 + r() * 1.6;
        const at = x + r() * width;
        g.beginPath();
        g.moveTo(at, 0);
        g.bezierCurveTo(at + (r() - 0.5) * 14, h * 0.3, at + (r() - 0.5) * 14, h * 0.7, at, h);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(x, 0, 3, h);
    }
  });
  const t = texture(map);
  return { map: t, bumpMap: t, bumpScale: 0.9 };
}

export const WALLS = [
  (s) => blocks('#8d4a37', 64, 24, 0.5, s, 0.1),
  (s) => plaster('#d8cbb2', s),
  (s) => blocks('#cfd3cb', 32, 32, 0, s, 0.04),
  (s) => planks('#5b3d2a', s),
  (s) => plaster('#7f8a86', s),
  (s) => blocks('#5b5753', 64, 24, 0.5, s, 0.07),
  (s) => blocks('#2f5a50', 48, 24, 0.5, s, 0.05),
  (s) => plaster('#b98a5e', s),
];
export const wood = (color, seed) => planks(color, seed, 128);

/** 간판. 글자가 길면 줄이고, 재질에 따라 바탕과 글꼴을 달리한다 */
export function sign(name, { bg, fg, font, frame, lit = true }) {
  const w = 1024;
  const h = 224;
  const paint = (g, glow) => {
    g.fillStyle = glow && !lit ? '#000' : bg;
    g.fillRect(0, 0, w, h);
    if (frame) {
      g.strokeStyle = fg;
      g.lineWidth = 7;
      g.strokeRect(20, 20, w - 40, h - 40);
    }
    let size = 142;
    do g.font = `${(size -= 4)}px ${font}`;
    while (g.measureText(name).width > w - 120 && size > 40);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, w / 2, h / 2 + size * 0.04);
  };
  return {
    map: texture(canvas(w, h, (g) => paint(g, false)), false),
    glow: texture(canvas(w, h, (g) => paint(g, true)), false),
  };
}

/** 셔터에 붙는 종이 */
export function notice(date) {
  return texture(
    canvas(512, 400, (g, w, h) => {
      g.fillStyle = '#fbf6e8';
      g.fillRect(0, 0, w, h);
      const fold = g.createLinearGradient(0, 0, w, h);
      fold.addColorStop(0.48, 'rgba(0,0,0,0)');
      fold.addColorStop(0.5, 'rgba(0,0,0,.09)');
      fold.addColorStop(0.52, 'rgba(255,255,255,.2)');
      g.fillStyle = fold;
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#c5301d';
      g.textAlign = 'center';
      g.font = "190px 'Black Han Sans', sans-serif";
      g.fillText('폐업', w / 2, 220);
      g.fillStyle = '#26211b';
      g.font = "62px 'Gothic A1', sans-serif";
      g.fillText(date, w / 2, 325);
      g.fillStyle = 'rgba(214,196,140,.85)';
      g.fillRect(w / 2 - 60, 0, 120, 34);
    }),
    false,
  );
}

/** 가게 앞 메뉴판. 읽히지 않는 글줄만 긋는다 */
export function menu(seed, bg, ink) {
  const r = random(seed);
  return texture(
    canvas(256, 384, (g, w, h) => {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
      g.fillStyle = ink;
      g.fillRect(50, 34, w - 100, 20);
      for (let y = 90; y < h - 30; y += 32) {
        g.globalAlpha = 0.8;
        g.fillRect(28, y, 60 + r() * 60, 7);
        g.fillRect(w - 66, y, 38, 7);
      }
    }),
    false,
  );
}

/** 불 켜진 이층 창: 위쪽 등과 양옆 커튼, 창살 */
export function curtains() {
  return texture(
    canvas(128, 160, (g, w, h) => {
      const room = g.createRadialGradient(w / 2, 30, 4, w / 2, 40, 130);
      room.addColorStop(0, '#fff');
      room.addColorStop(1, '#5a5048');
      g.fillStyle = room;
      g.fillRect(0, 0, w, h);
      for (const side of [0, 1])
        for (let i = 0; i < 5; i++) {
          g.fillStyle = i % 2 ? '#8a7a68' : '#6d5f50';
          g.fillRect(side ? w - 8 * (i + 1) : 8 * i, 0, 8, h);
        }
      g.fillStyle = '#000';
      g.fillRect(w / 2 - 3, 0, 6, h);
      g.fillRect(0, h * 0.36, w, 5);
      g.strokeRect(0, 0, w, h);
    }),
    false,
  );
}

export function stripes(a, b, count = 9) {
  return texture(
    canvas(512, 64, (g, w, h) => {
      for (let i = 0; i < count; i++) {
        g.fillStyle = i % 2 ? b : a;
        g.fillRect((i * w) / count, 0, w / count + 1, h);
      }
    }),
    false,
  );
}

export function radial(inner, outer) {
  return texture(
    canvas(128, 128, (g) => {
      const blot = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      blot.addColorStop(0, inner);
      blot.addColorStop(1, outer);
      g.fillStyle = blot;
      g.fillRect(0, 0, 128, 128);
    }),
    false,
  );
}
