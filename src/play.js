import { openLane, signFonts } from './lane.js';
import {
  ago,
  alleysFor,
  cleanWho,
  distance,
  fromLink,
  fromReply,
  judge,
  payBook,
  today,
  toLink,
  toReply,
  visit,
  writeBook,
} from './rounds.js';
import { afterHtml, askedHtml, bookHtml, daredHtml, dareHtml, dotted, esc, roundHtml } from './street.js';

const $ = (selector) => document.querySelector(selector);
const { week, rounds } = JSON.parse($('#rounds').textContent);
const [stage, ask, where, title, steps] = ['#stage', '#ask', '#where', 'h1', '#steps'].map($);
const day = today();
const daily = alleysFor(rounds, day, week);
const KEY = 'hut-georeum-alley';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => setTimeout(done, calm ? 0 : ms));

let game = { list: daily, picks: [], daily: true };
let busy = false;

// ── 3D 골목. 못 띄우는 기기에서는 street.js 가 그린 골목을 그대로 쓴다
const play = $('#play');
const canvas = $('#scene');
let scene = null;
let opening = null; // 3D 를 다 불러오면 끝나는 약속
let armed = 0; // 새 골목이 선 직후에 겹쳐 누른 것은 이 시각까지 버린다
let shown = null;
let standing = null; // 가게가 다 서면 끝나는 약속

/** 가게가 들어갈 자리. 휴대폰에서는 카드 위까지만 그린다 */
function hole() {
  const alley = $('.alley');
  if (!alley) return null;
  const top = play.getBoundingClientRect().top;
  const under = matchMedia('(max-width: 760px)').matches ? $('.track') : play;
  canvas.style.height = `${under.getBoundingClientRect().bottom - top}px`;
  return alley.getBoundingClientRect();
}

async function build(list, slug) {
  shown = [list, slug];
  if (!scene) return;
  await signFonts(list.map((shop) => shop.n));
  if (shown[0] !== list) return;
  hole();
  scene.show(list.map((shop) => ({ n: shop.n, k: shop.k, date: shop.d && dotted(shop.d) })), slug);
  const track = $('.track');
  if (track) track.innerHTML = '';
  play.classList.add('ready');
}

/** 3D 가 뜨는 중이면 기다린다. 너무 오래 걸리면 그냥 걷는다 */
async function settled() {
  if (play.classList.contains('real')) await Promise.race([opening, new Promise((done) => setTimeout(done, 5000))]);
  await standing;
}

async function openScene() {
  play.classList.add('real');
  try {
    scene = await openLane(canvas, { calm, windowOf: hole });
    if (shown) await build(...shown);
  } catch {
    scene = null;
    play.classList.remove('real');
  }
}

const saved = {
  read() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || {};
    } catch {
      return {};
    }
  },
  write(change) {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...saved.read(), ...change }));
    } catch {
      // 저장을 막아 둔 브라우저에서는 새로 고치면 처음부터 한다
    }
  },
};

// ── 점심 장부. 이 브라우저에만 남는다
const book = $('#book');
function drawBook() {
  const { people = {} } = saved.read().book || {};
  book.querySelector('.rows').innerHTML = bookHtml(people);
  const sum = (sign) => Object.values(people).reduce((all, { n }) => all + Math.max(0, n * sign), 0);
  const [get, owe] = [sum(1), sum(-1)];
  $('#tally').textContent = get || owe ? `살 점심 ${owe}, 얻어먹을 점심 ${get}` : '점심 장부';
}
function settle(result) {
  saved.write({ book: writeBook(saved.read().book, result) });
  drawBook();
}
book.onclick = (event) => {
  const who = event.target.closest('[data-paid]')?.dataset.paid;
  if (!who) return;
  saved.write({ book: payBook(saved.read().book, who) });
  drawBook();
};

/** 이름 칸. 한 번 적으면 다음부터 채워져 있다 */
const nameField = (label) =>
  `<label class="who">${label} <input id="me" maxlength="10" autocomplete="nickname" placeholder="이름" value="${esc(saved.read().me || '')}"></label>`;
document.addEventListener('input', (event) => {
  if (event.target.id === 'me') saved.write({ me: cleanWho(event.target.value) });
});
const linkTo = (query) => {
  const me = saved.read().me;
  return `${location.origin}${location.pathname}?${query}${me ? `&by=${encodeURIComponent(me)}` : ''}`;
};

/** 새 장면으로 넘어가면 읽는 자리와 화면을 질문으로 옮긴다 */
function lookAtQuestion() {
  where.focus({ preventScroll: true });
  $('#play').scrollIntoView({ behavior: 'instant' });
}

function drawSteps() {
  steps.innerHTML = game.list
    .map((round, i) => {
      if (i >= game.picks.length) return `<li class="${i === game.picks.length ? 'now' : ''}">${i + 1}</li>`;
      return visit(round, game.picks[i]).fooled ? '<li class="bad">속음</li>' : '<li class="ok">도착</li>';
    })
    .join('');
}

function drawRound() {
  const round = game.list[game.picks.length];
  drawSteps();
  where.textContent = round.g;
  ask.innerHTML = askedHtml(round);
  stage.className = '';
  stage.innerHTML = roundHtml(round);
  armed = performance.now() + 450;
  play.classList.remove('over');
  standing = build(round.s, round.q);
}

/** 길바닥에 가게까지 발자국을 찍는다. from 이 없으면 골목 끝에서 걸어온다 */
async function walk(from, to, wrong) {
  if (scene) return scene.enter([...stage.querySelectorAll('.front')].indexOf(to), !wrong);
  const track = $('.track');
  const left = track.getBoundingClientRect().left;
  const middle = (front) => {
    const box = front.getBoundingClientRect();
    return box.left + box.width / 2 - left;
  };
  const start = from ? middle(from) : 0;
  const end = middle(to);
  const count = Math.max(3, Math.round(Math.abs(end - start) / 26));
  for (let i = 1; i <= count; i++) {
    const foot = document.createElement('i');
    foot.className = `${i % 2 ? 'l' : 'r'}${end < start ? ' back' : ''}${wrong ? ' wrong' : ''}`;
    foot.style.left = `${start + ((end - start) * i) / count}px`;
    track.append(foot);
    await wait(420 / count + 18);
  }
}

function dropShutter(front, shop) {
  front.querySelector('.roll').innerHTML = `<span class="note">폐업<small>${dotted(shop.d)}</small></span>`;
  front.classList.add('shut');
}

/** 무엇으로 폐업이라고 보는지. 위치까지 맞춰 본 집과 아닌 집을 나눠 적는다 */
const record = (shop) =>
  `<a href="${shop.u}">${esc(shop.n)}</a>, ${ago(shop.d, day)} 폐업 신고. ` +
  `행정안전부 기록에 ${shop.sure ? '이름과 위치가' : '이름과 지역이'} 똑같은 집이 있습니다.`;

async function choose(pick) {
  if (busy || performance.now() < armed) return;
  busy = true;
  await settled();
  const round = game.list[game.picks.length];
  const { fooled, wasted, closed, eat } = visit(round, pick);
  const fronts = stage.querySelectorAll('.front');
  const picks = stage.querySelectorAll('.pick');
  stage.classList.add('done');
  picks[pick].classList.add('mine');
  // 아래쪽 카드를 누르느라 골목이 화면 위로 올라가 있으면 다시 보이게 한다
  $('.alley').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  await walk(null, fronts[pick], false);
  dropShutter(fronts[closed], round.s[closed]);
  if (scene) await scene.shut(closed, fooled);
  picks[closed].classList.add('gone');
  if (fooled) {
    stage.classList.add('slam');
    await wait(scene ? 950 : 620);
    await walk(fronts[closed], fronts[eat], true);
  }
  fronts[eat].classList.add('eat');
  scene?.open(eat);
  game.picks.push(pick);
  if (game.daily) saved.write({ day, week, picks: game.picks });
  drawSteps();
  const last = game.picks.length === game.list.length;
  const further = wasted < 15 ? '같은 건물 다른 집으로 갑니다' : `${distance(wasted)} 더 걷습니다`;
  $('#told').innerHTML =
    `<div><h2>${fooled ? `헛걸음! ${further}` : '안 속았습니다! 열린 집입니다'}</h2><p>${record(round.s[closed])}</p></div>` +
    `<button type="button" id="next">${last ? '오늘 결과 보기' : '다음 골목'}</button>`;
  stage
    .querySelector('.says')
    .insertAdjacentHTML('beforebegin', `<div class="w lure"><span role="status">이제 친구를 속일 차례. 어느 집을 보낼까요?</span>${nameField('보내는 사람')}</div>`);
  ask.innerHTML = afterHtml(round);
  picks.forEach((card) => card.insertAdjacentHTML('beforeend', '<em>친구에게 보내기</em>'));
  scene?.resize();
  $('#next').onclick = () => {
    if (last) drawEnd();
    else drawRound();
    lookAtQuestion();
  };
  $('#next').focus({ preventScroll: true });
  $('#told').scrollIntoView({ block: 'nearest' });
  stage.classList.remove('slam');
  busy = false;
}

// ── 친구 속이기
const lureText = (round, i) =>
  `점심 여기 어때? ${round.g} ${round.s[i].n}\n“${round.s[i].t}”\n믿고 갈지 말지 골라 봐. 틀리면 네가 점심 사\n` +
  linkTo(`go=${toLink(round, i)}`);

/** 휴대폰에서는 보내기 창을, 아니면 복사를. 어느 쪽도 막혀 있으면 글을 보여 준다 */
async function send(text, tell) {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text });
      tell('보냈습니다');
      return;
    }
    await navigator.clipboard.writeText(text);
    tell('복사했습니다. 단톡방에 붙여 넣으세요');
  } catch (error) {
    if (error.name === 'AbortError') return;
    prompt('복사가 막혀 있습니다. 이 글을 복사해 보내세요.', text);
  }
}

async function answerDare({ round, i, by }, trusted) {
  if (busy) return;
  busy = true;
  saved.write({ dares: { ...saved.read().dares, [toLink(round, i)]: trusted } });
  await settled();
  const shop = round.s[i];
  const { shut, right } = judge(shop, trusted);
  if (by && by !== saved.read().me)
    settle({ key: `in.${toLink(round, i)}.${by}`, who: by, iPay: !right, shop: shop.n });
  const front = stage.querySelector('.front');
  stage.classList.add('done');
  $('.call').remove();
  $('.alley').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  if (trusted) await walk(null, front, false);
  if (shut) {
    dropShutter(front, shop);
    scene?.shut(0, trusted);
    if (trusted) stage.classList.add('slam');
    await wait(scene ? 1000 : 500);
  } else {
    front.classList.add('eat');
    await scene?.open(0);
  }
  const head = shut
    ? trusted
      ? '속았습니다'
      : '안 속았습니다'
    : trusted
      ? '믿길 잘했습니다'
      : '괜한 의심이었습니다';
  const pays = right ? `점심은 ${by ? `${esc(by)} 님이` : '친구가'} 삽니다` : '점심은 내가 삽니다';
  const proof = shut ? record(shop) : `${esc(shop.n)}에는 영업 기록이 있습니다. ${esc(shop.a)}`;
  where.textContent = '승부 끝';
  ask.textContent = 'AI는 두 경우 모두 똑같이 자신 있게 권합니다.';
  $('#told').innerHTML =
    `<div><h2>${head}.<br><em>${pays}</em></h2><p>${proof}</p></div>` +
    '<div class="both"><button type="button" id="mine">나도 속일 집 찾기</button>' +
    `<button type="button" id="reply" class="quiet">결과 답장하기</button>${nameField('답장하는 사람')}</div>`;
  $('#mine').onclick = () => {
    history.replaceState(null, '', location.pathname);
    title.innerHTML = home;
    steps.hidden = false;
    start();
    lookAtQuestion();
  };
  $('#reply').onclick = (event) => {
    const text = `${shop.n}, ${head}. ${right ? '점심은 네가 사' : '점심은 내가 살게'}\n장부에 적기: ${linkTo(`re=${toReply(round, i, trusted)}`)}`;
    send(text, (done) => (event.target.textContent = done));
  };
  scene?.resize();
  $('#mine').focus({ preventScroll: true });
  $('#told').scrollIntoView({ block: 'nearest' });
  stage.classList.remove('slam');
  busy = false;
}

const home = title.innerHTML;
function drawDare(dare) {
  title.innerHTML = `${dare.by ? `${esc(dare.by)} 님이` : '친구가'} 점심에<br><em>여기 가자</em>고 합니다`;
  steps.hidden = true;
  where.textContent = dare.round.g;
  ask.innerHTML = daredHtml(dare.round);
  stage.className = '';
  stage.innerHTML = dareHtml(dare.round, dare.i);
  standing = build([dare.round.s[dare.i]], dare.round.q);
  $('.call').onclick = (event) => {
    const button = event.target.closest('button');
    if (button) answerDare(dare, Boolean(button.dataset.trust));
  };
  // 한 번 답한 링크는 다시 고를 수 없다
  const before = saved.read().dares?.[toLink(dare.round, dare.i)];
  if (typeof before === 'boolean') answerDare(dare, before);
}

// ── 다섯 골목이 끝난 뒤
function drawEnd() {
  const trips = game.list.map((round, i) => visit(round, game.picks[i]));
  const fooled = trips.filter((trip) => trip.fooled).length;
  drawSteps();
  where.textContent = game.daily ? '오늘 결과' : '연습 결과';
  ask.textContent = '아래 다섯 집은 모두 폐업했고, 이번 주에도 AI가 추천했습니다.';
  const rows = game.list.map((round, i) => {
    const { closed } = trips[i];
    const open = round.s.reduce((a, b, k) => (k !== closed && (a < 0 || b.w < round.s[a].w) ? k : a), -1);
    const shop = round.s[closed];
    return (
      `<li class="${trips[i].fooled ? 'bad' : ''}"><div><b>${esc(shop.n)}</b> <small>${esc(round.g)}, ${ago(shop.d, day)} 폐업</small>` +
      `<p>“${esc(shop.t)}”</p><a href="${shop.u}">기록과 가까운 다른 집</a></div>` +
      `<div class="two"><button type="button" data-round="${i}" data-i="${closed}">이 집으로 속이기</button>` +
      `<button type="button" class="quiet" data-round="${i}" data-i="${open}">열린 집 보내기<small>${esc(round.s[open].n)}</small></button></div></li>`
    );
  });
  stage.className = 'over';
  play.classList.add('over');
  stage.innerHTML =
    `<div class="w end"><div><h2>${fooled ? `AI 말에<br>${fooled}번 속았습니다` : 'AI 말에<br>한 번도 안 속았습니다'}</h2>` +
    '<p>이제 친구 차례입니다. 문 닫은 집으로 속이거나, 열린 집을 보내 의심하게 만드세요. 틀린 사람이 점심을 삽니다.</p>' +
    `<p class="tomorrow">${game.daily ? '새 골목은 내일 0시에 열립니다.' : '<a href="./">오늘 골목으로 돌아가기</a>'}</p></div>` +
    `<ol>${rows.join('')}</ol></div>`;
}

const shopUnder = (event) => (scene && event.target.closest('.alley') ? scene.shopAt(event) : -1);
stage.onpointermove = (event) => {
  if (!scene || busy || event.pointerType !== 'mouse') return;
  const i = +(event.target.closest('.pick')?.dataset.i ?? shopUnder(event));
  scene.hover(stage.classList.contains('done') || $('.dare') ? -1 : i);
  stage.classList.toggle('over-shop', i >= 0);
};
stage.onpointerleave = () => scene?.hover(-1);

stage.onclick = (event) => {
  const button = event.target.closest('[data-i]');
  const i = button ? +button.dataset.i : shopUnder(event);
  if (!(i >= 0) || busy || $('.dare')) return;
  if (stage.classList.contains('over')) {
    const round = game.list[button.dataset.round];
    send(lureText(round, i), (done) => (button.textContent = done));
  } else if (stage.classList.contains('done')) {
    const round = game.list[game.picks.length - 1];
    send(lureText(round, i), (done) => ($('.lure span').textContent = `${round.s[i].n}, ${done}. 친구가 답장하면 장부에 적힙니다.`));
  } else choose(i);
};

$('#more').onclick = (event) => {
  const sido = event.target.closest('button')?.dataset.sido;
  if (!sido || busy) return;
  const pool = rounds
    .filter((round) => round.sido === sido && !daily.includes(round))
    .map((round) => ({ round, at: Math.random() }))
    .sort((a, b) => a.at - b.at);
  game = { list: pool.slice(0, 5).map(({ round }) => round), picks: [], daily: false };
  title.innerHTML = home;
  steps.hidden = false;
  drawRound();
  lookAtQuestion();
};
// 오늘 골목을 빼고 두 골목도 안 남는 지역은 연습에서 감춘다
for (const button of $('#more').children)
  button.hidden = rounds.filter((r) => r.sido === button.dataset.sido && !daily.includes(r)).length < 2;

// 측정한 주에서 12일이 지나면 묵은 자료라고 알린다
const old = $('.old');
if (Date.now() - Date.parse(old.dataset.w + 'T00:00+09:00') > 12 * 864e5) old.style.display = 'block';

/** 친구가 보낸 답장을 열면 누가 사는지 알리고 장부에 적는다 */
function drawReply() {
  const says = $('#settled');
  const who = by || '친구';
  if (reply) {
    const shop = reply.round.s[reply.i];
    const { right } = judge(shop, reply.trusted);
    settle({ key: `out.${query.get('re')}.${who}`, who, iPay: right, shop: shop.n });
    says.textContent = `${who} 님은 ${shop.n}에 ${reply.trusted ? '믿고 갔습니다' : '안 갔습니다'}. 점심은 ${right ? '내가' : `${who} 님이`} 삽니다.`;
  } else says.textContent = '지난주 골목의 답장이라 승부를 확인할 수 없습니다. 새 집으로 다시 붙어 보세요.';
  history.replaceState(null, '', location.pathname);
  book.scrollIntoView({ behavior: 'instant' });
}

function start() {
  const last = saved.read();
  const picks = last.day === day && last.week === week && Array.isArray(last.picks) ? last.picks : [];
  game = { list: daily, picks: picks.slice(0, daily.length), daily: true };
  if (game.picks.length === game.list.length) drawEnd();
  else drawRound();
}

const query = new URLSearchParams(location.search);
const by = cleanWho(query.get('by'));
const asked = query.get('go');
const dare = asked && fromLink(asked, rounds);
const reply = query.has('re') && fromReply(query.get('re'), rounds);
drawBook();
if (dare) drawDare({ ...dare, by });
else {
  start();
  if (query.has('re')) drawReply();
  if (asked) ask.insertAdjacentHTML('afterbegin', '친구가 보낸 집은 이번 주 자료에서 빠졌습니다. 대신 오늘 골목을 걸어 보세요.<br>');
}
opening = openScene();
