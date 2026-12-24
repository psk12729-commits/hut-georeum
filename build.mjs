// data/match.json 으로 정적 페이지를 만든다. SITE=https://주소 node build.mjs
import fs from 'fs';
import path from 'path';
import { buildSync } from 'esbuild';
import { hash, siteData } from './data.mjs';
import { buildRounds } from './rounds.mjs';
import { createView } from './view.mjs';

const SITE = (process.env.SITE || '').replace(/\/$/, '');
const data = siteData();
const rounds = buildRounds(data);
const view = createView(data, SITE);

const write = (file, text) => {
  const target = path.join('dist', file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, text);
};

fs.rmSync('dist', { recursive: true, force: true });
fs.mkdirSync('dist/og', { recursive: true });
for (const file of fs.readdirSync('src')) fs.copyFileSync(`src/${file}`, `dist/${file}`);

buildSync({ entryPoints: ['scene/index.js'], bundle: true, minify: true, format: 'esm', outfile: 'dist/scene.js' });

write('index.html', view.homePage(rounds));
write('check/index.html', view.checkPage());
write('404.html', view.notFoundPage());
for (const region of data.regionSlugs) write(`${region}/index.html`, view.regionPage(region));
for (const shop of data.shut) write(`${decodeURIComponent(data.pagePath(shop))}index.html`, view.shopPage(shop));

// 붙여넣기 칸이 쓰는 자료. GenRank.com 의 이름 목록을 그대로 풀지 않으려고 폐업한 집 말고는 해시만 싣는다
const [UNKNOWN, OPEN] = [0, 1];
const hashesByRegion = (code) =>
  Object.fromEntries(
    data.regionSlugs.map((region) => {
      const names = data.names.filter(([r, , c]) => r === region && c === code).map(([, name]) => name);
      return [region, [...new Set(names.map(hash.forBrowser))]];
    }),
  );
write(
  'names.json',
  JSON.stringify({
    date: data.licenseDate,
    shut: data.shut.map((shop) => ({
      ...view.forFixing(shop),
      g: data.regionLabel(shop.region),
      r: shop.region,
      a: data.ago(shop.d),
      w: data.placeWords(shop),
      u: data.pagePath(shop),
    })),
    reg: data.regionSlugs.map((slug) => [data.regionLabel(slug), slug]),
    open: hashesByRegion(OPEN),
    unknown: hashesByRegion(UNKNOWN),
  }),
);

const pages = ['', 'check/', ...data.regionSlugs.map((slug) => `${slug}/`), ...data.shut.map(data.pagePath)];
const entries = pages.map((p) => `<url><loc>${SITE}/${p}</loc><lastmod>${data.licenseDate}</lastmod></url>`);
write(
  'sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join('')}</urlset>`,
);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log('페이지', pages.length, '폐업', data.shut.length, '골목', rounds.length);
