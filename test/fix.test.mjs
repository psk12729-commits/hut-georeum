import test from 'node:test';
import assert from 'node:assert/strict';
import { fixAnswer, mentions } from '../src/fix.js';

const hill = { n: '언덕식당', a: '강릉시 경포로 1', m: '300m 거리' };
const lake = { n: '호수식당', a: '강릉시 경포로 9', m: '700m 거리' };
const closed = { n: '바다식당', d: '2025. 6. 1.', alts: [hill, lake] };

// 실제 AI 답에서 자주 나오는 모양
const SHAPES = [
  '- **바다식당** — 포남동\n  회가 좋아요.\n- 솔밭집',
  '**1. 바다식당 (포남동)**\n회가 좋아요.\n**2. 솔밭집**',
  '### 바다식당\n- 위치: 포남동 12\n\n### 솔밭집\n- 위치: 초당동 3',
  '1️⃣ 바다식당\n📍 포남동 12\n2️⃣ 솔밭집',
  '| 가게 | 동네 |\n|---|---|\n| 바다식당 | 포남동 |\n| 솔밭집 | 초당동 |',
  '바다식당은 회가 좋고, 솔밭집은 두부가 좋아요.',
];

for (const shape of SHAPES)
  test(`글을 지우지 않고 표시만 더한다: ${shape.slice(0, 14).replace(/\n/g, ' ')}`, () => {
    const { notes, body } = fixAnswer(shape, [closed]);
    assert.match(body, /바다식당\(폐업, 대신 언덕식당\)/);
    assert.equal(body.replace('(폐업, 대신 언덕식당)', ''), shape.replace(/\*\*|^#+ /gm, ''));
    assert.deepEqual(notes, ['바다식당: 2025. 6. 1. 폐업 신고. 대신 언덕식당 (강릉시 경포로 1, 300m 거리)']);
  });

test('두 번째부터는 폐업했다고만 적는다', () => {
  const { body } = fixAnswer('1. 바다식당\n하나만 고르면 바다식당이요.', [closed]);
  assert.match(body, /고르면 바다식당\(폐업\)이요/);
});

test('답에 이미 있는 가게와 앞에서 권한 가게는 다시 권하지 않는다', () => {
  assert.match(fixAnswer('바다식당, 언덕식당', [closed]).notes[0], /대신 호수식당/);
  const other = { ...closed, n: '파도식당' };
  const { notes } = fixAnswer('바다식당, 파도식당', [closed, other]);
  assert.match(notes[0], /언덕식당/);
  assert.match(notes[1], /호수식당/);
});

test('대신 갈 집이 없는 까닭을 구분해서 적는다', () => {
  assert.match(fixAnswer('바다식당', [{ ...closed, alts: [] }]).notes[0], /찾지 못했습니다/);
  assert.match(fixAnswer('바다식당, 언덕식당', [{ ...closed, alts: [hill] }]).notes[0], /이미 있습니다/);
});

test('조사가 붙은 이름은 찾고 다른 이름의 일부는 건드리지 않는다', () => {
  for (const said of ['바다식당입니다', '바다식당의', '바다식당처럼', '바다식당이요']) assert.ok(mentions(said, '바다식당'), said);
  for (const other of ['큰바다식당', '바다식당가 골목', '바다식당회관']) assert.ok(!mentions(other, '바다식당'), other);
});
