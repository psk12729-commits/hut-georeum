// 공유 그림: 만든 페이지의 첫 화면을 1200x630 으로 찍는다 (playwright-core + 크롬)
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';
const { chromium } = createRequire(import.meta.url)(process.env.STUDIO_PLAYWRIGHT || 'playwright-core'),
  b = await chromium.launch({ channel: 'chrome' }),
  p = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const d of [
  '',
  ...fs
    .readdirSync('dist', { withFileTypes: true })
    .filter((x) => x.isDirectory() && x.name !== 'og')
    .map((x) => x.name),
]) {
  await p.goto(pathToFileURL(path.resolve('dist', d, 'index.html')).href);
  await p.addStyleTag({
    content:
      '.say>div,.bar span,.old{display:none!important}.say{padding:34px 0 60px!important}.say h1{font-size:76px!important}',
  });
  await p.evaluate(async () => {
    await document.fonts.ready;
    const L = [...document.querySelectorAll('.street li')],
      b = (e) => e.getBoundingClientRect().bottom,
      y = b(L[0]);
    for (const l of L) if (b(l) > y + 5) l.remove();
    document.querySelector('.street').style.zoom = 1.15;
  });
  await p.screenshot({ path: `dist/og/${d || 'home'}.jpg`, type: 'jpeg', quality: 82 });
}
await b.close();
