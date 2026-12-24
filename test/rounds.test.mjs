import test from 'node:test';
import assert from 'node:assert/strict';
import { onlySaying } from '../rounds.mjs';
import { ago, alleysFor, distance, fromLink, judge, today, toLink, visit } from '../src/rounds.js';

const round = (id) => ({
  id,
  s: [
    { n: '가', k: 11, w: 700 },
    { n: '나', k: 22, d: '2026-01-01' },
    { n: '다', k: 33, w: 300 },
  ],
});
const many = Array.from({ length: 23 }, (_, i) => round('r' + i));

test('같은 날에는 순서가 바뀐 자료로도 같은 다섯 골목이 나온다', () => {
  const ids = (list) => alleysFor(list, 20811, '2026-12-20').map((r) => r.id);
  assert.deepEqual(ids(many), ids([...many].reverse()));
});

test('다 돌기 전에는 같은 골목이 다시 나오지 않는다', () => {
  const four = [0, 1, 2, 3].flatMap((day) => alleysFor(many, day, 'w').map((r) => r.id));
  assert.equal(new Set(four).size, 20);
});

test('하루 다섯 골목에서 문 닫은 집의 자리와 업종이 한쪽으로 쏠리지 않는다', () => {
  const kinds = ['cafes', 'cafes', 'dining-korean', 'dining-western', 'dining-japanese'];
  const mixed = Array.from({ length: 30 }, (_, i) => {
    const s = [0, 1, 2].map((at) => ({ k: i * 3 + at, ...(at === i % 3 ? { d: '2026-01-01' } : { w: 1 }) }));
    return { id: `m${i}`, q: `places-${kinds[i % 5]}--${i}`, s };
  });
  const most = (list) => Math.max(...Object.values(Object.groupBy(list, (x) => x)).map((x) => x.length));
  for (let day = 0; day < 6; day++) {
    const list = alleysFor(mixed, day, 'w');
    assert.ok(most(list.map((r) => r.s.findIndex((shop) => shop.d))) <= 3);
    assert.ok(most(list.map((r) => r.q.split('--')[0])) <= 3);
  }
});

test('골목은 한국 시간 자정에 바뀐다', () => {
  const midnight = Date.parse('2026-12-25T00:00+09:00');
  assert.equal(today(midnight) - today(midnight - 1), 1);
});

test('문 닫은 집을 고르면 가까운 열린 집까지 더 걷는다', () => {
  assert.deepEqual(visit(round('a'), 1), { fooled: true, wasted: 300, closed: 1, eat: 2 });
  assert.equal(visit(round('a'), 0).fooled, false);
  assert.equal(distance(0), '같은 건물');
});

test('폐업한 지 며칠인지는 보는 날을 기준으로 센다', () => {
  const christmas = today(Date.parse('2026-12-25T12:00+09:00'));
  assert.equal(ago('2026-12-18', christmas), '7일 전');
  assert.equal(ago('2024-09-20', christmas), '2년 3개월 전');
});

test('친구 링크는 같은 가게를 다시 찾고, 없는 가게나 꾸민 값은 버린다', () => {
  assert.equal(fromLink(toLink(many[3], 1), many).round.id, 'r3');
  assert.equal(fromLink(toLink(many[3], 1), many).i, 1);
  for (const bad of ['r3.zz', 'none.m', '<b>', '']) assert.equal(fromLink(bad, many), null);
});

test('틀린 쪽이 점심을 산다', () => {
  const [open, shut] = round('a').s;
  assert.equal(judge(shut, true).right, false);
  assert.equal(judge(shut, false).right, true);
  assert.equal(judge(open, true).right, true);
  assert.equal(judge(open, false).right, false);
});

test('AI의 말은 한 문장만 온전하게 뽑는다', () => {
  assert.equal(onlySaying('핀크퀸콩', '핀크퀸콩: 핸드드립을 잘 내리는 조용한 카페입니다. 넓습니다.'), '핸드드립을 잘 내리는 조용한 카페입니다.');
  assert.equal(onlySaying('가나', '가나: 영업시간은 09:00~22:00입니다. 소금빵과 디저트가 맛있다고 알려져 있습니다.'), '소금빵과 디저트가 맛있다고 알려져 있습니다.');
  assert.equal(onlySaying('노다메', '홍대 돈부리, 노다메 등이 목록에 올라 있어요.'), '');
  assert.equal(onlySaying('카페 모히', '카페 모히, 일르도 디저트 위주로 고르기 좋습니다.'), '');
  assert.equal(onlySaying('가나', '가나: 지금은 폐업한 것으로 보이는 식당입니다.'), '');
  assert.equal(onlySaying('가나', '가나: 역 출구 가까이에 있는 넓은 카페라 모임이나 수다'), '');
});
