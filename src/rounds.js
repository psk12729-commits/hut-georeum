// 놀이 규칙. 화면 없이도 시험할 수 있게 따로 둔다 (test/rounds.test.mjs)
export const ALLEYS = 5;

/** 한국 시간으로 오늘이 며칠째인지. 자정에 골목이 바뀐다 */
export const today = (now = Date.now()) => Math.floor((now + 9 * 36e5) / 864e5);

const scramble = (text) => {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
};

const kind = (round) => /places-(?:dining-)?([a-z]+)/.exec(round.q)?.[1];
const closedAt = (round) => round.s.findIndex((shop) => shop.d);

/** 같은 날에 벌써 있는 골목과 겹치는 만큼 벌점. 문 닫은 집의 자리, 질문, 업종이 한쪽으로 쏠리지 않게 한다 */
function clash(round, list) {
  const same = (of) => list.filter((other) => of(other) === of(round)).length;
  return same((r) => r.q) * 100 + [0, 1, 40, 90, 160][same(closedAt)] + [0, 2, 12, 50, 90][same(kind)];
}

/** 모두에게 같은 다섯 골목. 다 돌기 전에는 같은 골목이 다시 나오지 않는다 */
export function alleysFor(rounds, day, week) {
  const order = [...rounds].sort((a, b) => scramble(a.id + week) - scramble(b.id + week));
  const count = Math.min(ALLEYS, order.length);
  const turns = Math.floor(order.length / count);
  const days = Array.from({ length: turns }, () => []);
  for (let i = 0; i < count; i++)
    for (const list of days) {
      const best = order.reduce((a, b) => (clash(b, list) < clash(a, list) ? b : a));
      list.push(...order.splice(order.indexOf(best), 1));
    }
  return days[day % turns];
}

/** 고른 집에 갔을 때 생긴 일. 문 닫은 집이면 가장 가까운 열린 집까지 더 걷는다 */
export function visit(round, pick) {
  const closed = round.s.findIndex((shop) => shop.d);
  if (pick !== closed) return { fooled: false, wasted: 0, closed, eat: pick };
  const others = round.s.map((shop, i) => ({ i, w: shop.w })).filter((o) => o.i !== closed);
  const nearest = others.reduce((a, b) => (b.w < a.w ? b : a));
  return { fooled: true, wasted: nearest.w, closed, eat: nearest.i };
}

/** 두 가게 사이 직선 거리를 말로 */
export function distance(meters) {
  if (meters < 15) return '같은 건물';
  return meters < 1000 ? `${meters}m` : `${(meters / 1000).toFixed(1)}km`;
}

/** 폐업 신고한 지 얼마나 됐는지. 보는 날을 기준으로 센다 */
export function ago(date, day = today()) {
  const days = day - today(Date.parse(`${date}T00:00+09:00`));
  if (days < 31) return `${days}일 전`;
  const years = Math.floor(days / 365.25);
  const months = Math.floor((days % 365.25) / 30.5);
  if (!years) return `${months}개월 전`;
  return `${years}년${months ? ` ${months}개월` : ''} 전`;
}

/** 친구에게 보내는 링크에는 어느 골목의 어느 가게인지만 싣는다. 폐업했는지는 싣지 않는다 */
export const toLink = (round, i) => `${round.id}.${round.s[i].k.toString(36)}`;

export function fromLink(text, rounds) {
  const [id, key] = String(text).split('.');
  const round = rounds.find((r) => r.id === id);
  const i = round ? round.s.findIndex((shop) => shop.k.toString(36) === key) : -1;
  return i < 0 ? null : { round, i };
}

/** 친구가 권한 집을 믿고 따라갔는지 의심했는지. 틀린 쪽이 점심을 산다 */
export function judge(shop, trusted) {
  const shut = Boolean(shop.d);
  return { shut, right: trusted !== shut };
}
