// AI가 추천한 가게 이름을 인허가 기록과 맞춰 영업, 폐업 후보, 확인 못 함으로 나눈다.
import fs from 'fs';
import { licenseRows, normalize, withoutParens } from './lib.mjs';
import { isDistinctName, isUsableClosure, nameRelation } from './rules.mjs';

const answers = JSON.parse(fs.readFileSync('data/food.json'));
const regions = JSON.parse(fs.readFileSync('data/regions.json')).regions;
const regionById = Object.fromEntries(regions.map((r) => [r.id, r]));

/** 한 가게를 부르는 여러 표기. '김밥집 (Kimbap) 본점' → 괄호·본점·영문을 뺀 꼴까지 */
function nameForms(name) {
  const base = name.replace(/\s*[([（].*?[)\]）]/g, '');
  const forms = [name.replace(/[()[\]]/g, ''), base, base.replace(/\s+(본점|본관)$/, '')]
    .map(normalize)
    .filter((f) => f.length >= 2);
  const korean = normalize(base.replace(/[A-Za-z\u4e00-\u9fff]+/g, ''));
  if (korean.length >= 3) forms.push(korean);
  return [...new Set(forms)];
}

// ── AI 답변에 나온 가게를 지역별로 모은다
const shops = new Map();
for (const { question, region, responses } of answers) {
  const regionInfo = regionById[question.region_id] || regions.find((r) => r.slug === region);
  for (const { model_id, entities } of responses)
    for (const entity of entities) {
      const key = `${region}|${entity.id}`;
      if (!shops.has(key))
        shops.set(key, {
          name: entity.name,
          slug: entity.slug,
          region,
          regionInfo,
          questions: new Set(),
          models: new Set(),
          forms: nameForms(entity.name),
          opens: [],
          closed: [],
          branchOpen: false,
          partialOpen: false,
        });
      shops.get(key).questions.add(question.slug);
      shops.get(key).models.add(model_id);
    }
}

// ── 지역 비교: 상위 지역 이름이 주소에 모두 있어야 같은 지역이다
const LONG_SIDO = {
  충북: '충청북도',
  충남: '충청남도',
  전북: '전라북도',
  전남: '전라남도',
  경북: '경상북도',
  경남: '경상남도',
};
const SHORT_SIDO = Object.fromEntries(Object.entries(LONG_SIDO).map(([s, l]) => [l.slice(0, -1), s]));
const shortSido = (name) => {
  const bare = name.replace(/특별자치|특별|광역/g, '').replace(/(시|도)$/, '');
  return SHORT_SIDO[bare] || bare;
};
function regionWords(region) {
  const names = [];
  for (let r = region; r; r = regionById[r.parent_id])
    if (r.level !== 'district') names.push(r.level === 'sido' ? shortSido(r.name_ko) : r.name_ko.replace(/^.*\s/, ''));
  return names;
}
const inRegion = (shop, address) =>
  (shop.regionWords ??= regionWords(shop.regionInfo)).every(
    (word) => address.includes(word) || (LONG_SIDO[word] && address.includes(LONG_SIDO[word])),
  );

// ── 이름 색인. 같은 이름은 바로 찾고, 이름이 들어간 간판은 앞 두 글자로 좁혀 찾는다
const pushTo = (map, key, value) => (map.has(key) ? map.get(key).push(value) : map.set(key, [value]));
const shopsByForm = new Map();
for (const shop of shops.values()) for (const form of shop.forms) pushTo(shopsByForm, form, shop);
const formsByPrefix = new Map();
for (const form of new Set([...shops.values()].map((s) => s.forms[0])))
  if (form?.length >= 3) pushTo(formsByPrefix, form.slice(0, 2), form);

let rows = 0;
let maxUpd = '';
for await (const row of licenseRows()) {
  rows++;
  if (row.updatedAt > maxUpd) maxUpd = row.updatedAt;
  const name = normalize(row.name);
  const address = `${row.road} ${row.jibun}`;

  const sameName = new Set([
    ...(shopsByForm.get(name) || []),
    ...(shopsByForm.get(normalize(withoutParens(row.name))) || []),
  ]);
  for (const shop of sameName) {
    if (!inRegion(shop, address)) continue;
    (row.open ? shop.opens : shop.closed).push({
      d: row.closedAt,
      from: row.licensedAt,
      addr: (row.road || row.jibun).trim(),
      nm: row.name,
      x: row.x,
      y: row.y,
    });
  }

  if (!row.open) continue;
  for (let i = 0; i < name.length - 1; i++)
    for (const form of formsByPrefix.get(name.slice(i, i + 2)) || []) {
      if (!name.startsWith(form, i)) continue;
      const flag = nameRelation(form, name) === 'partial' ? 'partialOpen' : 'branchOpen';
      for (const shop of shopsByForm.get(form)) if (!shop[flag] && inRegion(shop, address)) shop[flag] = true;
    }
}

// ── 판정. 글자만 겹치는 영업 가게가 있으면 영업이라고도 폐업이라고도 하지 않는다
for (const shop of shops.values()) {
  shop.closed.sort((a, b) => b.d.localeCompare(a.d));
  if (shop.opens.length || shop.branchOpen) shop.status = 'open';
  else if (!shop.partialOpen && isUsableClosure(shop.closed[0]) && isDistinctName(shop.forms[0] || ''))
    shop.status = 'shut';
  else shop.status = 'unknown';
}

const all = [...shops.values()];
const count = (status) => all.filter((s) => s.status === status).length;
const STATUS_CODE = { unknown: 0, open: 1, shut: 2 };
fs.writeFileSync(
  'data/match1.json',
  JSON.stringify({
    rows,
    maxUpd,
    week: answers[0].week_start,
    total: all.length,
    open: count('open'),
    names: all.map((s) => [s.region, s.name, STATUS_CODE[s.status]]),
    shops: all
      .filter((s) => s.status === 'shut' || s.opens.length === 1)
      .map((s) => ({
        name: s.name,
        slug: s.slug,
        region: s.region,
        q: [...s.questions],
        ai: s.models.size,
        st: s.status,
        ...(s.status === 'shut' ? s.closed[0] : s.opens[0]),
      })),
  }),
);
console.log({
  rows,
  maxUpd,
  전체: all.length,
  영업: count('open'),
  폐업후보: count('shut'),
  확인못함: count('unknown'),
});
