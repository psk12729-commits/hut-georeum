import test from 'node:test';
import assert from 'node:assert/strict';
import * as rules from '../rules.mjs';

const shop = (over = {}) => ({
  name: '바다식당',
  nm: '바다식당',
  d: '2025-06-01',
  from: '2020-01-01',
  addr: '강원특별자치도 강릉시 난설헌로 142, 1층 (포남동)',
  fullAddress: '강원특별자치도 강릉시 난설헌로 142, 1층 (포남동)',
  kind: '한식',
  q: ['places-dining-korean--gangneung'],
  nat: 1,
  hit: true,
  moved: false,
  saidRoads: [],
  saidDongs: [],
  reopened: [],
  mentions: [{ model: 'a', line: '바다식당' }],
  ...over,
});
const row = (over = {}) => ({
  name: '바다식당',
  licensedAt: '2025-07-01',
  road: '강원특별자치도 강릉시 경포로 1',
  jibun: '',
  ...over,
});

test('의심할 것이 없으면 폐업으로 남긴다', () => assert.equal(rules.rejectReason(shop()), null));

test('글자만 겹치는 남의 가게를 영업 중인 지점으로 보지 않는다', () => {
  assert.equal(rules.nameRelation('행궁애', '행궁애월'), 'partial');
  assert.equal(rules.nameRelation('명가원', '동명가원식당'), 'partial');
  assert.equal(rules.nameRelation('역대짬뽕', '역대짬뽕세종점'), 'branch');
});

test('본점을 말했는데 다른 지점이 닫은 기록이면 뺀다', () => {
  assert.equal(rules.rejectReason(shop({ name: '김씨화덕 본점', nm: '김씨화덕(삼계점)' })), '다른 지점 기록');
  assert.equal(rules.isOtherBranch('강민주의 들밥', '강민주의들밥(김포점)', true), false);
  assert.equal(rules.isOtherBranch('뚝배기이탈리아', '뚝배기 이탈리아(북부점)', false), true);
});

test('법인 명의만 닫은 기록이면 뺀다', () =>
  assert.equal(rules.rejectReason(shop({ nm: '(주)바다식당' })), '법인 명의 기록'));

test('폐업 무렵 같은 시도에 같은 이름이 새로 열면 옮긴 집이다', () => {
  assert.equal(rules.looksMoved(shop(), row()), true);
  assert.equal(rules.looksMoved(shop(), row({ name: '바다횟집' })), false);
  assert.equal(rules.looksMoved(shop({ name: '새벽집' }), row({ name: '새벽집', licensedAt: '2019-01-01' })), false);
});

test('AI가 말한 도로명이나 동네가 신고 주소와 다르면 뺀다', () => {
  assert.equal(rules.rejectReason(shop({ saidRoads: ['경포로365'] })), '주소가 다름');
  assert.equal(rules.rejectReason(shop({ saidDongs: ['초당동'] })), '동네가 다름');
});

test('같은 자리에 비슷한 이름이 다시 신고되면 뺀다', () => {
  assert.equal(rules.similarNames('풍뉴가 카페', '풍뉴 소제'), true);
  assert.equal(rules.similarNames('해변 카페', '산골 카페'), false);
  assert.equal(rules.isSameSpot(shop(), { from: '2025-08-01', a: '강릉시 난설헌로 142, 2층' }), false);
});

test('위치를 모르는 흔한 이름은 뺀다', () => {
  assert.equal(rules.rejectReason(shop({ hit: false, nat: 3 })), '흔한 이름');
  assert.equal(rules.rejectReason(shop({ hit: true, nat: 3 })), null);
});

test('축제 부스, 석 달을 못 채운 허가, 2023년 전 폐업은 근거로 쓰지 않는다', () => {
  assert.equal(rules.isUsableClosure(shop()), true);
  assert.equal(rules.isUsableClosure(shop({ addr: '강릉 단오축제 행사장' })), false);
  assert.equal(rules.isUsableClosure(shop({ from: '2025-05-01' })), false);
  assert.equal(rules.isUsableClosure(shop({ d: '2022-12-31' })), false);
});

test('카페를 물었는데 고깃집 기록이면 뺀다', () =>
  assert.equal(rules.rejectReason(shop({ q: ['places-cafes--gangneung'], kind: '식육(숯불구이)' })), '업종이 다름'));
