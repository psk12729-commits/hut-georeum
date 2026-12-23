// 폐업으로 적어도 되는지 정하는 규칙. 파일을 읽지 않는 순수 함수만 두고 test/rules.test.mjs 로 시험한다.
// 원칙: 멀쩡한 가게를 폐업으로 적지 않는다. 의심스러우면 뺀다.
import { normalize, normalizeAll, withoutParens, daysBetween } from './lib.mjs';

const OLDEST_CLOSURE = '2023-01-01';
const MIN_DAYS_OPEN = 90;
const MOVE_WINDOW_DAYS = 240;
const REOPEN_WINDOW_DAYS = 120;

const words = (address, count) => address.split(' ').slice(0, count).join(' ');
export const sidoOf = (address) => words(address, 1);
export const districtOf = (address) => words(address, 2);
export const roadOf = (address) => (address.match(/[가-힣0-9]+(?:로|길) ?\d+(?:-\d+)?/) || [''])[0].replace(/\s/g, '');
export const dongsOf = (address) => address.match(/[가-힣]+\d*(?:동|읍|면|가)(?=[\s,)\d]|$)/g) || [];

const unitOf = (address) => address.match(/(\d+)호/)?.[1];
const floorOf = (address) => address.match(/(?:지상|지하|지)?\d+층/)?.[0];

/** 지점명을 뗀 본이름. '세븐버거 두정점' → '세븐버거' */
export const coreName = (name) => normalizeAll(withoutParens(name).replace(/\s+\S*점$/, ''));

/**
 * 영업 중인 가게 이름이 AI가 말한 이름과 어떤 사이인지 본다.
 * 'branch' 는 같은 상호의 지점, 'partial' 은 글자만 겹치는 남의 가게일 수 있다. ('행궁애' 와 '행궁애월')
 */
export function nameRelation(said, licensed) {
  const at = licensed.indexOf(said);
  if (at < 0) return null;
  if (licensed === said) return 'same';
  return at === 0 && /점\)?$/.test(licensed.slice(said.length)) ? 'branch' : 'partial';
}

/** 축제 부스처럼 잠깐 낸 허가와 오래된 폐업은 근거로 쓰지 않는다. */
export function isUsableClosure(record) {
  if (!record?.d || record.d < OLDEST_CLOSURE) return false;
  if (/축제|행사|부스|팝업|박람회|한시/.test(record.nm + record.addr)) return false;
  return daysBetween(record.from, record.d) >= MIN_DAYS_OPEN;
}

/** 영업 중인 기록 row 가 폐업한 shop 이 옮겨 간 곳으로 보이는가. */
export function looksMoved(shop, row) {
  const core = coreName(shop.name);
  const name = normalizeAll(row.name);
  if (core.length < 3 || !name.startsWith(core)) return false;
  const address = row.road || row.jibun;
  const gap = daysBetween(shop.d, row.licensedAt);
  const sameLicense = name === normalizeAll(shop.nm) && row.licensedAt === shop.from;
  const sameDistrict = core.length >= 4 && districtOf(address) === districtOf(shop.addr);
  const openedNearby = sidoOf(address) === sidoOf(shop.addr) && Math.abs(gap) < MOVE_WINDOW_DAYS;
  return sameLicense || sameDistrict || openedNearby;
}

/** 같은 건물에서 폐업 무렵이나 그 뒤에 신고된 가게인가. 호수나 층이 다르면 다른 자리로 본다. */
export function isSameSpot(shop, other) {
  if (daysBetween(shop.d, other.from) <= -REOPEN_WINDOW_DAYS) return false;
  const [unitA, unitB] = [unitOf(other.a), unitOf(shop.addr)];
  if (unitA && unitB) return unitA === unitB;
  const [floorA, floorB] = [floorOf(other.a), floorOf(shop.addr)];
  return !floorA || !floorB || floorA === floorB;
}

/** 이름에 두 글자 넘게 겹치는 말이 있으면 간판만 바꾼 같은 집일 수 있다. */
export function similarNames(a, b) {
  const simplify = (name) => normalizeAll(name.replace(/\s\S+점$/, '')).replace(/카페|커피|cafe|coffee|식당/g, '');
  const [x, y] = [simplify(a), simplify(b)];
  for (let i = 0; i < x.length - 1; i++) if (y.includes(x.slice(i, i + 2))) return true;
  return false;
}

/** 법인 명의만 폐업하고 가게는 이어질 수 있다. */
export const isCompanyRecord = (recordName) => /\(주\)|㈜|주식회사/.test(recordName);

/** AI는 '본점'을 말했거나 지점을 말하지 않았는데 기록은 다른 지점인가. */
export function isOtherBranch(saidName, recordName, placeMatched) {
  const branch = recordName.match(/\(([^)]*점)\)/)?.[1];
  if (!branch || /^본점$/.test(branch)) return false;
  if (/본점/.test(saidName)) return true;
  return !placeMatched && !/점\)?$/.test(saidName);
}

function kindMismatch(kind = '', questions) {
  const asked = questions[0];
  if (questions.every((q) => q.startsWith('places-cafes')))
    return /한식|일식|중국식|호프|소주방|식육|횟집|뷔페|김밥|분식|탕류/.test(kind);
  if (/일식|횟집/.test(kind)) return /western|chinese|korean/.test(asked);
  if (/중국식/.test(kind)) return /western|japanese|korean/.test(asked);
  return false;
}

function parenMismatch(shop) {
  const inside = shop.name.match(/\((.*?)\)/)?.[1];
  if (!inside || /본점|카페|^[A-Za-z ]+$/.test(inside)) return false;
  return !inside
    .replace(/(점|동)$/, '')
    .split(/[\s,]+/)
    .some(
      (part) => shop.fullAddress.includes(part.replace(/(점|동)$/, '')) || shop.nm.includes(part.replace(/점$/, '')),
    );
}

// 사람이 답변을 읽고 뺀 집
const READ_AND_REMOVED = {
  어스피스: '답변은 중앙동 야외 테라스를 가리킴',
  우리동네소금빵: '답변은 송도유원지를 가리킴',
  풍뉴가: '같은 자리 풍류 소제가 이름만 바꾼 집일 수 있음',
  유쿄니: '다른 지점을 가리킴',
};

/** 위에서부터 보고 처음 걸린 까닭으로 뺀다. */
const RULES = [
  ['옮긴 듯함', (s) => s.moved],
  ['법인 명의 기록', (s) => isCompanyRecord(s.nm)],
  ['다른 지점 기록', (s) => isOtherBranch(s.name, s.nm, s.hit)],
  [
    '주소가 다름',
    (s) => s.saidRoads.length > 0 && !s.saidRoads.some((r) => normalizeAll(s.fullAddress).includes(normalizeAll(r))),
  ],
  ['읽고 뺌', (s) => READ_AND_REMOVED[s.name]],
  ['흔한 이름', (s) => (s.nat > 5 && !s.saidRoads.length) || (!s.hit && s.nat > 2)],
  ['동네가 다름', (s) => s.saidDongs.length > 0 && !s.saidDongs.some((d) => s.fullAddress.includes(d))],
  ['지점이 다름', parenMismatch],
  ['같은 자리에 비슷한 이름', (s) => s.reopened.length > 0],
  ['업종이 다름', (s) => kindMismatch(s.kind, s.q)],
  ['본문에서 못 찾음', (s) => !s.mentions.length],
];

export const rejectReason = (shop) => RULES.find(([, test]) => test(shop))?.[0] ?? null;

/** 폐업 후보로 삼을 만큼 이름이 뚜렷한가. 두 글자 이름은 남의 가게와 쉽게 겹친다. */
export const isDistinctName = (name) => normalize(name).length >= 3;
