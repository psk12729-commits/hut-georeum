// 행정안전부 인허가 자료(전국 일반음식점·휴게음식점·제과점)를 공공데이터포털 화면에서 내려받는다. 로그인 필요 없음.
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)(process.env.STUDIO_PLAYWRIGHT || 'playwright-core'),
  T = 'data/license.new';
fs.rmSync(T, { recursive: true, force: true });
fs.mkdirSync(T, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' }),
  c = await b.newContext({ acceptDownloads: true, locale: 'ko-KR' }),
  p = await c.newPage();
await p.goto('https://www.data.go.kr/data/15096283/standard.do', { waitUntil: 'domcontentloaded' });
const [q] = await Promise.all([c.waitForEvent('page'), p.locator('a[href*="file.localdata"]').first().click()]);
await q.waitForTimeout(3000);
q.on('dialog', (d) => d.accept());
for (const [n, min] of [
  ['식품_일반음식점', 5e8],
  ['식품_휴게음식점', 1e8],
  ['식품_제과점영업', 1e7],
]) {
  if (n !== '식품_일반음식점') {
    await q.evaluate((n) => [...document.querySelectorAll('a')].find((a) => a.textContent.trim() === n).click(), n);
    await q.waitForTimeout(5000);
  }
  const [d] = await Promise.all([
      q.waitForEvent('download', { timeout: 240000 }),
      q.getByText('전국 파일 다운로드').click(),
    ]),
    f = `${T}/${n}.csv`;
  await d.saveAs(f);
  const s = fs.statSync(f).size;
  if (s < min) throw Error(n + ' 파일이 너무 작음 ' + s);
  console.log(n, Math.round(s / 1e6) + 'MB');
}
await b.close();
fs.rmSync('data/license', { recursive: true, force: true });
fs.renameSync(T, 'data/license');
