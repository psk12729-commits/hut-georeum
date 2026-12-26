// 골목을 그린다. 첫 HTML(view.mjs)과 브라우저(play.js)가 같은 함수를 쓴다
export const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
export const dotted = (date) => date.slice(2).replace(/-/g, '. ') + '.';

const SIGNS = [
  ['#a63a24', '#fff'],
  ['#f3ead2', '#2b2015'],
  ['#1f5a46', '#fff'],
  ['#e8b330', '#2b2015'],
  ['#274b73', '#fff'],
  ['#7c2f3f', '#fff'],
];
const WALLS = ['#4b4038', '#554a3f', '#3f3b36', '#5c4a3c'];

/** 한 골목에 같은 색 간판이 나란히 서지 않게 자리마다 색을 민다 */
function look(shop, i, round) {
  const [sign, text] = SIGNS[((round.s[0].k % 6) + i * 2 + (i === 2 ? 1 : 0)) % 6];
  return `--sg:${sign};--sc:${text};--wall:${WALLS[shop.k % 4]};--up:${shop.k % 4}`;
}

/** 셔터는 비워 둔다. 폐업 딱지는 고른 뒤에 play.js 가 붙인다 */
const front = (shop, i, round) =>
  `<li style="${look(shop, i, round)}">` +
  `<button type="button" class="front" data-i="${i}" tabindex="-1" aria-hidden="true">` +
  `<span class="sign">${esc(shop.n)}</span>` +
  '<span class="in"><i></i><i></i><span class="roll"></span></span></button></li>';

export const words = (shop) => `<span>“${esc(shop.t)}”</span><small>${esc(shop.m)}의 답</small>`;

export function roundHtml(round) {
  const says = round.s.map(
    (shop, i) =>
      `<li><button type="button" class="pick" data-i="${i}"><b>${esc(shop.n)}</b>${words(shop)}</button></li>`,
  );
  return (
    `<ul class="w alley">${round.s.map((shop, i) => front(shop, i, round)).join('')}</ul>` +
    '<div class="track" aria-hidden="true"></div><div class="w told" id="told" aria-live="polite"></div>' +
    `<ul class="w says">${says.join('')}</ul>`
  );
}

/** 친구가 권한 한 집만 선 골목 */
export const dareHtml = (round, i) =>
  `<ul class="w alley one">${front(round.s[i], i, round)}</ul><div class="track" aria-hidden="true"></div>` +
  '<div class="w told" id="told" aria-live="polite"></div>' +
  `<div class="w dare"><p class="pick"><b>${esc(round.s[i].n)}</b>${words(round.s[i])}</p>` +
  '<div class="call"><button type="button" data-trust="1">믿고 간다</button>' +
  '<button type="button" data-trust="">안 간다</button></div></div>';

const question = (round) =>
  `<a href="https://www.genrank.com/ko-kr/q/${round.q}">“${esc(round.ask)}”</a>`;

/** 골목마다 답이 나온 GenRank.com 질문 페이지로 잇는다 */
export const askedHtml = (round) =>
  `${question(round)} 하고 물었더니 AI가 이 세 집을 권했습니다. 어디로 갈까요?`;
export const afterHtml = (round) => `${question(round)}에 AI는 문 닫은 집도 똑같이 권했습니다.`;
export const daredHtml = (round) =>
  `이번 주 AI가 ${question(round)}에 진짜로 한 말입니다. 문 닫은 집일 수도 있습니다.`;

/** 점심 장부. 첫 HTML 에는 빈 장부가 들어 있고, 승부가 나면 play.js 가 같은 함수로 채운다 */
export function bookHtml(people = {}) {
  const rows = Object.entries(people)
    .filter(([, { n }]) => n)
    .map(
      ([who, { n, shop }]) =>
        `<li class="${n < 0 ? 'owe' : ''}"><b>${esc(who)}</b>` +
        `<span>${n < 0 ? '내가 살 점심' : '얻어먹을 점심'} <strong>${Math.abs(n)}</strong>번<small>마지막 승부: ${esc(shop)}</small></span>` +
        `<button type="button" data-paid="${esc(who)}">한 번 먹었음</button></li>`,
    );
  return rows.length
    ? `<ul class="book">${rows.join('')}</ul>`
    : '<p class="week">아직 비어 있습니다. 아래 순서로 첫 승부를 내면 친구 이름과 점심 횟수가 여기 쌓이고, 밥을 먹으면 한 번씩 지웁니다.</p>';
}
