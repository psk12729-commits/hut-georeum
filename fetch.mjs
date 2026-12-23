// GenRank.com API v2 에서 지역별 식당·카페 질문의 답을 받아 data/food.json 에 둔다. 새 주가 끝났을 때만 받는다(--force 면 무조건).
import fs from 'fs';
const KEY = process.env.GENRANK_API_KEY;
if (!KEY) {
  console.error('.env 에 GENRANK_API_KEY 를 넣어 주세요');
  process.exit(1);
}
const api = async (p, n = 0) => {
  const r = await fetch('https://www.genrank.com/api/v2' + p, { headers: { Authorization: 'Bearer ' + KEY } });
  if ((r.status === 429 || r.status >= 500) && n < 5) {
    await new Promise((k) => setTimeout(k, (+r.headers.get('retry-after') || 20) * 1000));
    return api(p, n + 1);
  }
  if (!r.ok) throw Error(r.status + ' ' + p);
  return r.json();
};
const LEAF = [
  'places-cafes',
  'places-dining-chinese',
  'places-dining-japanese',
  'places-dining-korean',
  'places-dining-western',
];
const had = fs.existsSync('data/food.json') ? JSON.parse(fs.readFileSync('data/food.json'))[0]?.week_start : '';
const runs = (await api('/runs?language=ko&scope=regional')).runs,
  done = runs.find((r) => r.status === 'completed')?.week_start;
console.log('가진 주', had, '/ 끝난 주', done);
if (done === had && !process.argv.includes('--force')) process.exit(3);
const { regions } = await api('/regions?language=ko'),
  out = [];
for (const g of regions) {
  let j;
  try {
    j = await api(
      `/questions/results?slugs=${LEAF.map((l) => l + '--' + g.slug).join(',')}&language=ko&region_id=${g.slug}`,
    );
  } catch (e) {
    console.log('건너뜀', g.slug, e.message);
    continue;
  }
  for (const r of j.results || [])
    if (r.responses?.length) out.push({ region: g.slug, name: g.name_ko, parent: g.parent_id, ...r });
}
// 받은 양이 지난번보다 크게 적으면 옛 자료를 그대로 둔다
if (out.length < 200) throw Error('받은 질문이 너무 적음 ' + out.length);
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync('data/regions.json', JSON.stringify({ regions }));
fs.writeFileSync('data/food.json', JSON.stringify(out));
console.log('질문', out.length, '주', out[0].week_start);
