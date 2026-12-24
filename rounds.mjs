// 골목을 만든다. 골목 하나는 같은 질문에서 AI가 추천한 세 집이고, 그 가운데 한 집은 폐업 신고가 끝났다
// 문 닫은 집과 문 연 집의 말을 같은 함수로 뽑고 자리도 고르게 나눠, 글 모양이나 자리로 답이 새지 않게 한다
import { cleanName, hash } from './data.mjs';

export const signName = (shop) =>
  cleanName(shop.name)
    .replace(/\s*\(.*\)/, '')
    .trim();

const LONGEST = 84;
const SCORES = /평점|별점|★|후기|리뷰|다이닝코드|식신|카카오/;
// 폐업을 귀띔하거나, 앞말이 있어야 뜻이 통하거나, 점심에 열지 않는 집의 말
const UNUSABLE = new RegExp(
  [
    '폐업|영업 ?종료|아닐 수|목록|검색|순위|분류되|함께 언급|이 곳|^같은|같은 자료',
    '이자카야|술집|선술집|안주|(1[4-9]|2\\d):\\d\\d ?[~–-]',
    '[|/…]',
  ].join('|'),
);

// 여는 시간이나 위치만 알려 주는 말은 믿을지 말지 가늠할 거리가 없다
const DULL = new RegExp(
  [
    '^(영업시간|브레이크|매일|평일|매주|[월화수목금토일]~)|휴무입니다|문을 (엽니다|열어)|요일까지|아침 식사도 가능',
    '(로|길|동|역|자락) ?(근처|쪽)?(의|에 있는) [^,]*(집|식당|카페|전문점)(입니다|이에요|예요)\\.$',
  ].join('|'),
);

const count = (text, ch) => text.split(ch).length;
const squeeze = (text) => text.replace(/\s/g, '');

/** 간판에 이미 적힌 가게 이름을 떼고, AI가 그 집을 두고 한 말에서 한 문장만 고른다. 쓸 말이 없으면 빈 글 */
export function onlySaying(name, text) {
  let at = 0;
  for (const letter of squeeze(name)) {
    while (text[at] === ' ') at++;
    if (text[at] !== letter) return '';
    at++;
  }
  // 이름 바로 뒤가 쌍점이나 줄표일 때만 그 집을 두고 한 말로 본다
  const rest = text.slice(at).replace(/\[\d+\]|\*/g, '');
  const told = /^\s*(?:본점\s*)?(?:\([^)]*\)\s*)?[:—–|-]\s*(.+)$/.exec(rest);
  if (!told) return '';
  const sentences = told[1]
    .replace(/^[^.:()]{1,14}(\([^)]*\))?\s?: /, '')
    .split(/(?<=[가-힣)]\.)\s+/)
    .map((sentence) => sentence.trim())
    .filter((s) => s.length >= 14 && s.length <= LONGEST && /(다\.|요\.?|곳\.?|\)\.?)$/.test(s))
    .filter((s) => count(s, '(') === count(s, ')') && !UNUSABLE.test(s) && !squeeze(s).includes(squeeze(name)));
  const picked = sentences.find((s) => !SCORES.test(s) && !DULL.test(s));
  return picked ? picked.replace(/\s*\([^)]*\)\.?$/, '').replace(/\.?$/, '.') : '';
}

const FARTHEST = 5000;

export function buildRounds(data) {
  const store = (shop, { said, m }) => ({
    n: signName(shop).replace(/(?<=[가-힣])[A-Za-z][A-Za-z ]+$/, ''), // 한글 이름 뒤에 붙은 영문 이름은 간판에서 뺀다
    t: said,
    m: data.modelName[m] || m,
    a: shop.addr.replace(/\s*[,(].*$/, ''),
    k: hash.forLook(shop.name),
  });
  /** 원문에서 고른 말을 먼저 보고, 없으면 폐업 목록에 쓴 인용을 본다 */
  const wordsOf = (shop) => {
    const { t, m, q } = data.sayingOf(shop);
    const said = onlySaying(signName(shop), t);
    if (said || !shop.quote) return { said, m, q };
    return { said: onlySaying(signName(shop), shop.quote.t), m: shop.quote.m, q: data.questionOf(shop) };
  };

  const used = new Set();
  const rounds = data.shut.flatMap((shop) => {
    const words = wordsOf(shop);
    if (!words.said || !shop.x) return [];
    const seen = new Set([signName(shop)]);
    const open = data.shops
      .filter((o) => o.st === 'open' && o.region === shop.region && o.x && o.q.includes(words.q))
      .map((o) => ({ o, name: signName(o), meters: Math.round(data.distance(o, shop)), words: wordsOf(o) }))
      .filter((c) => c.words.said && c.words.q === words.q && c.meters < FARTHEST)
      .filter((c) => !used.has(shop.region + c.name))
      .sort((a, b) => a.meters - b.meters)
      .filter((c) => !seen.has(c.name) && seen.add(c.name))
      .slice(0, 2);
    if (open.length < 2) return [];
    for (const c of open) used.add(shop.region + c.name);
    return [
      {
        id: hash.forBrowser(shop.name + shop.region),
        g: data.regionLabel(shop.region),
        sido: data.sidos.find((s) => s.slugs.includes(shop.region)).name,
        q: words.q,
        ask: data.questionText[words.q],
        shut: { ...store(shop, words), d: shop.d, u: data.pagePath(shop), sure: Boolean(shop.hit) },
        open: open.map((c) => ({ ...store(c.o, c.words), w: c.meters })),
      },
    ];
  });

  // 문 닫은 집의 자리를 왼쪽, 가운데, 오른쪽에 고르게 나눈다
  return rounds
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ shut, open, ...round }, i) => ({ ...round, s: open.toSpliced(i % 3, 0, shut) }));
}
