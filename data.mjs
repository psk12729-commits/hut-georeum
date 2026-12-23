// 대조 결과와 GenRank.com 답변을 화면이 쓰기 좋은 꼴로 묶는다
import fs from 'fs';
import { daysBetween } from './lib.mjs';

const read = (name) => JSON.parse(fs.readFileSync(`data/${name}.json`));

export const cleanName = (name) => name.replace(/\s*\((카페|장소|식당)\)\s*$/, '');

export const hash = {
  /** 색과 높이를 정하는 고정된 난수 */
  forLook: (text) => [...text].reduce((h, ch) => (h * 31 + ch.codePointAt(0)) >>> 0, 7),
  /** src/app.js 의 hash 와 같은 값이 나와야 한다 */
  forBrowser(name) {
    const plain = cleanName(name)
      .replace(/\(.*\)/, '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^가-힣a-z0-9]/g, '');
    let h = 2166136261;
    for (const ch of plain) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return h.toString(36);
  },
};

// 대신 갈 집을 고를 때 음식이 겹치는지 보는 말
const TASTES = [
  '삼겹|갈비|한우|고기구이|목살|스테이크',
  '두부',
  '국밥|순대|곰탕|설렁탕',
  '한정식|한상|정식',
  '백반|가정식|들밥|쌀밥',
  '짬뽕|짜장|탕수육',
  '딤섬',
  '마라|훠궈|양꼬치',
  '스시|초밥|오마카세|사시미|회 ',
  '라멘|라면',
  '돈카츠|돈까스|텐동|덴푸라',
  '덮밥|소바|우동',
  '이자카야|사케|선술집',
  '파스타|리조또',
  '피자|화덕',
  '브런치|샌드위치',
  '빵|베이커리|크루아상',
  '케이크|디저트|푸딩|젤라또|빙수',
  '핸드드립|로스터|스페셜티|원두',
  '전망|뷰|노을|일몰',
].map((pattern) => new RegExp(pattern));

export function siteData() {
  const match = read('match');
  const regions = read('regions').regions;
  const answers = read('food');

  const regionBySlug = Object.fromEntries(regions.map((r) => [r.slug, r]));
  const regionById = Object.fromEntries(regions.map((r) => [r.id, r]));
  const questionText = Object.fromEntries(answers.map((a) => [a.question.slug, a.question.text]));
  const modelName = Object.fromEntries(answers.flatMap((a) => a.models).map((m) => [m.model_id, m.name]));
  const regionSlugs = [...new Set(answers.map((a) => a.region))];

  const regionLabel = (slug) =>
    answers.find((a) => a.region === slug).question.text.replace(/\s*(카페|중식|일식|한식|양식).*$/, '');

  // 같은 허가를 두 이름으로 부른 답은 한 집으로 센다
  const samePermit = (a, b) => a.st === 'shut' && b.st === 'shut' && a.d === b.d && a.addr === b.addr;
  const shops = match.shops.filter((s, i, all) => s.st !== 'shut' || all.findIndex((o) => samePermit(o, s)) === i);
  for (const shop of shops)
    if (shop.st === 'shut' && /호점\)?$/.test(shop.nm)) shop.name = shop.nm.replace(/\((.*)\)/, ' $1');
  const shut = shops.filter((s) => s.st === 'shut').sort((a, b) => b.d.localeCompare(a.d));

  /** 지역과 가게마다 AI가 한 말 한 줄. 가게 이름으로 시작하는 긴 줄을 고른다. */
  const sayings = new Map();
  for (const { region, question, responses } of answers)
    for (const { model_id, response_text, entities } of responses) {
      const lines = response_text.split('\n').map((line) => ({ line, plain: line.replace(/[\s*()]/g, '') }));
      for (const { name } of entities) {
        const plainName = name.replace(/\s*\(.*?\)/g, '').replace(/\s/g, '');
        const found = lines.find(({ plain }) => plain.includes(plainName));
        if (!found) continue;
        const text = found.line
          .replace(/\*\*|^#+ /g, '')
          .replace(/^\s*(?:[-*•]|\d+\.)\s+/, '')
          .replace(/\(?\[[^\]]*\]\([^)]*\)?\)?/g, '')
          .replace(/\s+/g, ' ')
          .trim();
        const key = `${region}|${name}`;
        const old = sayings.get(key);
        if (!old || (text.startsWith(name.slice(0, 3)) && text.length > old.t.length))
          sayings.set(key, { m: model_id, t: text, q: question.slug });
      }
    }
  const sayingOf = (shop) => sayings.get(`${shop.region}|${shop.name}`) || { t: '' };

  /** 인용문이 나온 질문. 옆에 GenRank.com 원문 링크를 달 때 쓴다 */
  function questionOf(shop) {
    const name = cleanName(shop.name).replace(/\s*\(.*\)/, '');
    const from = answers.find(
      ({ region, question, responses }) =>
        region === shop.region &&
        shop.q.includes(question.slug) &&
        responses.some((r) => r.model_id === shop.quote.m && r.response_text.includes(name)),
    );
    return from ? from.question.slug : shop.q[0];
  }

  const kindOf = (shop) => shop.q[0].split('--')[0];
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const tastesOf = (shop) => {
    const text = `${shop.name} ${shop.quote?.t || ''} ${sayingOf(shop).t}`;
    return TASTES.filter((taste) => taste.test(text));
  };

  /** 3km 안에서 영업 기록이 있는 같은 종류의 가게. 음식이 겹치는 집을 먼저, 그다음 가까운 집. */
  function alternativesTo(shop) {
    if (!shop.x) return [];
    const tastes = tastesOf(shop);
    const nearby = shops
      .filter((o) => o.st === 'open' && o.region === shop.region && o.x && kindOf(o) === kindOf(shop))
      .filter((o) => distance(o, shop) < 3000 && o.nm !== shop.now)
      .map((o) => ({ shop: o, meters: distance(o, shop), alike: tastesOf(o).some((t) => tastes.includes(t)) }))
      .sort((a, b) => b.alike - a.alike || a.meters - b.meters);
    return nearby.map((o) => o.shop);
  }
  const alternativeTo = (shop) => alternativesTo(shop)[0] || null;

  function ago(date) {
    const days = Math.floor(daysBetween(date, match.maxUpd.slice(0, 10)));
    if (days < 31) return `${days}일 전`;
    const years = Math.floor(days / 365.25);
    const months = Math.floor((days % 365.25) / 30.5);
    if (!years) return `${months}개월 전`;
    return `${years}년${months ? ` ${months}개월` : ''} 전`;
  }

  const pagePath = (shop) => {
    const slug = cleanName(shop.name)
      .replace(/[\s()/]+/g, '-')
      .replace(/-$/, '');
    return `${shop.region}/${encodeURIComponent(slug)}/`;
  };

  /** 붙인 글에 이 말이 있으면 바로 그 집이라고 본다 */
  const placeWords = (shop) => [
    ...new Set([
      regionLabel(shop.region),
      ...(shop.addr.match(/[가-힣]+(?:동|읍|면)(?=[\s,)]|$)/g) || []),
      ...(shop.addr.match(/[가-힣]{2,}(?=[시구군] )/g) || []),
    ]),
  ];

  const sidoIdOf = (slug) => {
    let region = regionBySlug[slug];
    while (region.parent_id) region = regionById[region.parent_id];
    return region.id;
  };

  return {
    week: match.week,
    licenseDate: match.maxUpd.slice(0, 10),
    total: match.total,
    openCount: match.open,
    names: match.names,
    shops,
    shut,
    shutIn: (region) => shut.filter((s) => s.region === region),
    regionSlugs,
    regionLabel,
    sidos: regions
      .filter((r) => r.level === 'sido')
      .map((r) => ({ name: r.name_ko, slugs: regionSlugs.filter((slug) => sidoIdOf(slug) === r.id) }))
      .filter((s) => s.slugs.length),
    questionsIn: (region) => [...new Set(answers.filter((a) => a.region === region).map((a) => a.question.slug))],
    questionText,
    modelName,
    kindOf,
    distance,
    sayingOf,
    questionOf,
    alternativesTo,
    alternativeTo,
    ago,
    pagePath,
    placeWords,
  };
}
