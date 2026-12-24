// 공유 그림: 만든 페이지의 첫 화면을 1200x630 으로 찍는다 (playwright-core + 크롬)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const { chromium } = createRequire(import.meta.url)(process.env.STUDIO_PLAYWRIGHT || 'playwright-core'),
  b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] }),
  p = await b.newPage({ viewport: { width: 1200, height: 630 } });
// 3D 골목은 file:// 에서 안 열려 dist 를 가짜 주소로 내준다
await p.route('http://og.local/**', (route) =>
  route.fulfill({ path: path.join('dist', decodeURIComponent(new URL(route.request().url()).pathname).replace(/\/$/, '/index.html')) }),
);
for (const d of [
  '',
  ...fs
    .readdirSync('dist', { withFileTypes: true })
    .filter((x) => x.isDirectory() && x.name !== 'og')
    .map((x) => x.name),
]) {
  await p.goto(`http://og.local/${d ? `${d}/` : ''}`);
  await p.waitForSelector(d ? '.built' : '.ready');
  await p.addStyleTag({
    content:
      '.say>div,.bar span,.old{display:none!important}.say{padding:14px 0 26px!important}.lane{height:352px!important}.say h1{font-size:76px!important}' +
      '.top>div,.ask,.says,.told{display:none!important}.top{padding:0!important}.top h1{font-size:72px!important}#play{min-height:630px!important}',
  });
  await p.waitForTimeout(d ? 700 : 1500);
  await p.evaluate(async () => {
    await document.fonts.ready;
    const L = [...document.querySelectorAll('.street li')],
      b = (e) => e.getBoundingClientRect().bottom,
      y = L[0] && b(L[0]);
    for (const l of L) if (b(l) > y + 5) l.remove();
    if (L[0]) document.querySelector('.street').style.zoom = 1.15;
  });
  await p.screenshot({ path: `dist/og/${d || 'home'}.jpg`, type: 'jpeg', quality: 82 });
}
await b.close();
