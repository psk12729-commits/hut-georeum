// match.mjs 가 찾은 폐업 후보에 근거를 모으고 rules.mjs 의 규칙으로 다시 거른다.
import fs from 'fs';
import { licenseRows, normalizeAll, withoutParens } from './lib.mjs';
import { districtOf, dongsOf, isSameSpot, looksMoved, rejectReason, roadOf, similarNames } from './rules.mjs';

const result = JSON.parse(fs.readFileSync('data/match1.json'));
const answers = JSON.parse(fs.readFileSync('data/food.json'));
const candidates = result.shops.filter((s) => s.st === 'shut');
const pushTo = (map, key, value) => (map.has(key) ? map.get(key).push(value) : map.set(key, [value]));

// ── 1. 인허가 기록을 다시 훑어 옮긴 집, 같은 자리의 새 가게, 전국 동명 수를 모은다
const spotOf = (address) => `${districtOf(address)}|${roadOf(address)}`;
const bySpot = new Map();
const byRecordName = new Map();
const dongsByDistrict = new Map();
for (const shop of candidates) {
  Object.assign(shop, { nat: 0, moved: false, jib: '', kind: '', sameRoad: [] });
  pushTo(bySpot, spotOf(shop.addr), shop);
  pushTo(byRecordName, normalizeAll(shop.nm), shop);
  dongsByDistrict.set(districtOf(shop.addr), new Set());
}
for await (const row of licenseRows()) {
  for (const shop of byRecordName.get(normalizeAll(row.name)) || []) {
    shop.nat++;
    if (row.closedAt === shop.d && row.licensedAt === shop.from)
      Object.assign(shop, { jib: row.jibun, kind: row.kind });
  }
  const dongs = dongsByDistrict.get(districtOf(row.road || row.jibun));
  if (dongs) for (const dong of dongsOf(row.jibun)) dongs.add(dong);
  if (!row.open) continue;
  for (const shop of candidates) if (!shop.moved && looksMoved(shop, row)) shop.moved = true;
  for (const shop of bySpot.get(spotOf(row.road)) || [])
    shop.sameRoad.push({ nm: row.name, from: row.licensedAt, a: row.road });
}

// ── 2. AI 답변에서 그 가게를 말한 줄을 찾는다
const stripMarkup = (line) =>
  line
    .replace(/\*\*|^#+ /g, '')
    .replace(/^\s*(?:[-*•]|\d+\.)\s+/, '')
    .replace(/\[강조 표시 (?:시작|끝)\]/g, '')
    .trim();

function findMention(text, name) {
  const lines = text.split('\n');
  const plain = (line) => normalizeAll(line.replace(/\*/g, ''));
  const at = lines.findIndex((line) => plain(line).includes(name));
  if (at < 0) return null;
  // 이름만 있는 제목 줄이면 바로 아래 설명을 붙인다
  const next = lines.slice(at + 1, at + 3).find((line) => line.trim());
  if (plain(lines[at]).length < name.length + 6 && next && !/\*\*/.test(next.slice(0, 12)))
    lines[at] += ': ' + next.replace(/^[\s*•-]+/, '');
  return { line: stripMarkup(lines[at]), around: lines.slice(at, at + 4).join(' ') };
}

function mentionsOf(shop) {
  const name = normalizeAll(withoutParens(shop.name));
  return answers
    .filter((a) => a.region === shop.region)
    .flatMap((a) => a.responses)
    .filter((r) => r.entities.some((e) => e.name === shop.name))
    .map((r) => ({ model: r.model_id, ...findMention(r.response_text, name) }))
    .filter((m) => m.line);
}

// ── 3. AI가 말한 위치와 신고 주소를 견줄 근거를 만든다
const ROAD_IN_TEXT = /[가-힣]+\d*(?:번?[가-힣]?길|로|길)(?:\d+번길)? ?\d+(?:-\d+)?/g;

function addLocationEvidence(shop) {
  shop.fullAddress = `${shop.addr} ${shop.jib}`;
  const text =
    shop.mentions.map((m) => `${m.line} ${m.around.split('**').slice(0, 3).join(' ')}`).join(' ') + ' ' + shop.name;

  shop.saidRoads = shop.mentions
    .flatMap((m) => m.line.match(ROAD_IN_TEXT) || [])
    .filter((road) => !road.startsWith('도보로'))
    .map((road) => road.replace(/\s/g, ''));

  const saysDong = (dong) =>
    shop.name.includes(dong) ||
    shop.mentions.some(
      ({ line }) =>
        line.includes(dong) || (/[읍면]$/.test(dong) && new RegExp(`[(\\s]${dong.slice(0, -1)}[)\\s,]`).test(line)),
    );
  shop.saidDongs = [...dongsByDistrict.get(districtOf(shop.addr))].filter((d) => d.length > 2 && saysDong(d));

  const ownPlaces = [
    ...dongsOf(shop.fullAddress),
    ...(shop.fullAddress.match(/[가-힣]+\d*(?:로|길)/g) || []).filter((road) => road.length > 2),
  ];
  const bareDong = (place) => place.replace(/\d*(동|읍|면|가)$/, '');
  shop.hit =
    ownPlaces.some((p) => text.includes(p) || (p.length > 3 && text.includes(bareDong(p)))) ||
    text.replace(/\s/g, '').includes(roadOf(shop.addr));

  const here = shop.sameRoad.filter((other) => isSameSpot(shop, other));
  shop.reopened = here.filter((other) => similarNames(shop.nm, other.nm));
  const replacement = here.length === 1 && !shop.reopened.length ? here[0] : null;
  shop.now = replacement?.nm || '';
  shop.nowFrom = replacement?.from || '';
}

/** 화면에 실을 한 문장. 가게 설명이 있는 답을 먼저 고른다. */
function pickQuote(shop) {
  const name = normalizeAll(withoutParens(shop.name));
  const quotes = shop.mentions.map(({ model, line }) => {
    const sentences = line.split(/(?<=[.요다])\s+(?=[가-힣A-Z])/);
    const best = sentences.find((s) => normalizeAll(s).includes(name) && normalizeAll(s).length > name.length + 8);
    const t = (best || line)
      .replace(/\(?\[[^\]]*\]\([^)]*\)?\)?|\(네이버 블로그[^)]*\)/g, '')
      .replace(/\(?https?:\S+/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return { m: model, t };
  });
  return quotes.find((quote) => quote.t.length > name.length + 12) || quotes[0];
}

// ── 4. 거르고 저장한다
const removed = {};
for (const shop of candidates) {
  shop.mentions = mentionsOf(shop);
  addLocationEvidence(shop);
  const reason = rejectReason(shop);
  if (reason) {
    shop.st = 'unknown';
    (removed[reason] ??= []).push(shop.name);
    const entry = result.names.find(([region, name]) => region === shop.region && name === shop.name);
    if (entry) entry[2] = 0;
  } else {
    shop.ms = [...new Set(shop.mentions.map((m) => m.model))];
    shop.quote = pickQuote(shop);
  }
  for (const key of ['sameRoad', 'moved', 'mentions', 'saidRoads', 'saidDongs', 'reopened', 'fullAddress'])
    delete shop[key];
}
result.shops = result.shops.filter((s) => s.st !== 'unknown');
const shut = result.shops.filter((s) => s.st === 'shut');
result.shut = shut.length;
fs.writeFileSync('data/match.json', JSON.stringify(result));

for (const [reason, names] of Object.entries(removed)) console.log(`${reason} ${names.length}: ${names.join(', ')}`);
console.log(`\n남은 집 ${shut.length}, AI가 말한 위치까지 맞은 집 ${shut.filter((s) => s.hit).length}`);
