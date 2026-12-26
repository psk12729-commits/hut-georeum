// 화면 조각과 페이지. 자료는 data.mjs 가 만든 것만 받는다
// 페이지는 첫 화면, 동네마다 하나, 폐업한 집마다 하나. 제목과 설명과 공유 그림은 page() 를 부를 때마다 따로 넘긴다
import { cleanName, hash } from './data.mjs';
import { daysBetween } from './lib.mjs';
import { fixAnswer } from './src/fix.js';
import { alleysFor, today } from './src/rounds.js';
import { askedHtml, bookHtml, roundHtml } from './src/street.js';

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (text) => String(text).replace(/[&<>"]/g, (ch) => ENTITIES[ch]);
const url = encodeURIComponent;
const dotted = (date) => date.replace(/-/g, '. ') + '.';
const plain = (text) => text.replace(/[\s()]/g, '');
const lines = (...parts) => parts.filter(Boolean).join('\n');

const SIGN_COLORS = [
  ['#a63a24', '#fff'],
  ['#f3ead2', '#2b2015'],
  ['#1f5a46', '#fff'],
  ['#e8b330', '#2b2015'],
  ['#274b73', '#fff'],
  ['#7c2f3f', '#fff'],
  ['#dfe3dc', '#1d1b18'],
];
const WALLS = ['#4b4038', '#554a3f', '#3f3b36', '#5c4a3c', '#46423f'];
const KIND_NAME = {
  'places-cafes': '카페',
  'places-dining-chinese': '중식집',
  'places-dining-japanese': '일식집',
  'places-dining-korean': '한식집',
  'places-dining-western': '양식집',
};
const FONTS = 'https://fonts.googleapis.com/css2?family=Do+Hyeon&family=Gothic+A1:wght@400;500&display=swap';

const mapLink = (shop, name = cleanName(shop.name)) =>
  `https://map.naver.com/p/search/${url(`${name} ${shop.addr.split(/[,(]/)[0]}`)}`;
const questionLink = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;

/** 긴 인용은 낱말 끝에서 자른다 */
function shorten(text) {
  const tidy = text
    .replace(/\*/g, '')
    .replace(/\s+([.,])/g, '$1')
    .replace(/^\s*\|\s*|\s*\|\s*$/g, '')
    .replace(/\s*\|\s*/g, ', ');
  return tidy.length > 95 ? tidy.slice(0, 93).replace(/\s\S*$/, '') + ' …' : tidy;
}

function distanceText(meters) {
  if (meters < 15) return '같은 건물';
  if (meters < 995) return `${Math.max(10, Math.round(meters / 10) * 10)}m 거리`;
  return `${(meters / 1000).toFixed(1)}km 거리`;
}

/** 문 닫은 집을 불 켜진 집 사이에 고르게 끼운다 */
function interleave(closed, open) {
  const step = Math.max(1, Math.round(open.length / (closed.length || 1)));
  const mixed = closed.flatMap((shop, i) => [shop, ...open.slice(i * step, (i + 1) * step)]);
  return mixed.concat(open.slice(closed.length * step));
}

/** 받침에 맞춰 '은'이나 '는'을 붙인다 */
const topic = (word) => word + ((word.charCodeAt(word.length - 1) - 44032) % 28 > 0 ? '은' : '는');

export function createView(data, SITE) {
  const { regionLabel, ago, pagePath, questionText, modelName } = data;
  const [year, month, day] = data.week.split('-').map(Number);
  const [, licenseMonth, licenseDay] = data.licenseDate.split('-').map(Number);
  const measured =
    `GenRank.com ${year}년 ${month}월 ${day}일 주 측정, ` + `인허가 기록 ${licenseMonth}월 ${licenseDay}일 기준`;
  const anchor = (shop) => 's' + hash.forLook(shop.name + shop.addr).toString(36);

  // ── 골목: 불 켜진 집은 영업 기록이 있고, 셔터 내린 집은 폐업 신고가 끝났다
  function storefront(shop, href) {
    const seed = hash.forLook(shop.name);
    const [sign, signText] = SIGN_COLORS[seed % 7];
    const name = cleanName(shop.name).replace(/\s*\(.*\)/, '');
    const width = Math.max(118, Math.min(250, 60 + name.length * 15));
    const shut = shop.st === 'shut';
    const look = `--h:${190 + (seed % 5) * 17}px;--wall:${WALLS[seed % 5]};--sg:${sign};--sc:${signText}`;
    const note =
      shut &&
      `<span class="note" style="--r:${(seed % 7) - 3}deg">폐업<small>${dotted(shop.d.slice(2))}</small></span>`;
    return [
      `<li style="--g:${width};--b:${width}px">`,
      `<a class="shop${shut ? ' off' : ''}" href="${href}" style="${look}" data-name="${esc(name)}" data-k="${seed}" data-kind="${data.kindOf(shop)}"${shut ? ` data-shut="${dotted(shop.d.slice(2))}"` : ''}>`,
      `<span class="sign">${esc(name)}</span><span class="in">${note || '<i></i><i></i>'}</span></a></li>`,
    ].join('');
  }

  function regionSelect(up, current) {
    const options = data.regionSlugs
      .map((slug) => ({ slug, label: regionLabel(slug) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'ko'))
      .map(({ slug, label }) => {
        const selected = slug === current ? ' selected' : '';
        return `<option value="${up}${slug}/"${selected}>${esc(label)}</option>`;
      });
    return lines(
      '<label for="r">오늘 갈 동네</label>',
      `<select id="r"><option value="">동네 고르기</option>${options.join('')}</select>`,
    );
  }

  function street({ up, title, current = '', fronts, more = '' }) {
    const home = up || './';
    return lines(
      `<div class="night"><div class="w bar"><a href="${home}">헛걸음</a>`,
      `<span><a href="${home}">오늘의 골목</a><a href="${home}check/">동네별 폐업</a></span></div>`,
      `<div class="w say"><h1>${title}</h1><div>${regionSelect(up, current)}${more}</div></div>`,
      `<ul class="w street">${fronts.join('')}</ul><div class="road"></div></div>`,
    );
  }

  /** 인용문 바로 아래에 다는 GenRank.com 원문 링크 */
  const asked = (slug, model) =>
    `<a href="${questionLink(slug)}">“${esc(questionText[slug])}” ${esc(model)}의 답, GenRank.com</a>`;

  // ── 문 닫은 집 한 줄: 언제 닫았나 · AI가 뭐라 했나 · 대신 갈 집
  function quote(shop) {
    const model = modelName[shop.quote.m] || shop.quote.m;
    const hasStory = plain(shop.quote.t).length > plain(cleanName(shop.name)).length + 14;
    return hasStory
      ? `<blockquote>“${esc(shorten(shop.quote.t))}”<cite>${asked(data.questionOf(shop), model)}</cite></blockquote>`
      : `<p>이번 주 답변에서 이름만 댔습니다. ${asked(data.questionOf(shop), model)}</p>`;
  }

  function replacement(shop) {
    if (!shop.now) return '';
    const days = Math.round(daysBetween(shop.d, shop.nowFrom));
    const when = days < 0 || days > 10 ? '지금' : days ? `${days}일 뒤 새로` : '같은 날 새로';
    return `<p>같은 자리에 ${when} 신고된 가게: <b>${esc(shop.now)}</b></p>`;
  }

  const certainty = (shop) =>
    shop.hit
      ? '<p class="sure">이름, 지역, AI가 말한 위치까지 폐업 기록과 같습니다.</p>'
      : '<p class="sure">이름과 지역이 폐업 기록과 같습니다. AI가 말한 위치로는 확인하지 못했습니다.</p>';

  const sources = (slugs) =>
    slugs.map((slug) => `<a href="${questionLink(slug)}">“${esc(questionText[slug])}” GenRank.com 답변</a>`).join('');

  function alternative(shop) {
    const kind = KIND_NAME[data.kindOf(shop)];
    const other = data.alternativeTo(shop);
    if (!other)
      return lines(
        `<div class="go">3km 안에서 대신 권할 ${kind}을 찾지 못했습니다.`,
        `<p class="act"><a href="${questionLink(shop.q[0])}">같은 질문의 다른 답 GenRank.com</a></p></div>`,
      );
    const saying = data.sayingOf(other);
    const hasStory = plain(saying.t).length > plain(other.name).length + 16;
    const link = mapLink(other, cleanName(other.name).replace(/\(.*\)/, ''));
    return lines(
      `<div class="go"><span>대신 갈 ${kind}, ${distanceText(data.distance(other, shop))}</span>`,
      `<b>${esc(cleanName(other.name))}</b><p>${esc(other.addr)}</p>`,
      hasStory && `<p class="why">“${esc(shorten(saying.t))}”<cite>${asked(saying.q, modelName[saying.m])}</cite></p>`,
      `<p class="act"><a class="btn" href="${link}">길찾기</a></p></div>`,
    );
  }

  const closedRow = (shop, up) =>
    lines(
      `<li id="${anchor(shop)}"><p class="when"><strong>${ago(shop.d)}</strong>`,
      `<time datetime="${shop.d}">${dotted(shop.d)} <br>폐업 신고</time></p>`,
      `<div><h3><a href="${up}${pagePath(shop)}">${esc(cleanName(shop.name))}</a></h3><p>${esc(shop.addr)}</p>`,
      quote(shop),
      shop.ms.length > 1 && `<p>AI ${shop.ms.length}곳이 이번 주에 이 집을 말했습니다.</p>`,
      replacement(shop),
      certainty(shop),
      shop.q.length > 1 && `<p class="act">${sources(shop.q.filter((slug) => slug !== data.questionOf(shop)))}</p>`,
      '</div>',
      `${alternative(shop)}</li>`,
    );
  const closedList = (shops, up = '') => `<ul class="list">${shops.map((s) => closedRow(s, up)).join('')}</ul>`;

  // ── 모든 페이지의 겉틀
  function page({ up, path, title, description, body, og, tail = '', script = 'app.js' }) {
    const image = `${SITE}/og/${og || path.replace('/', '') || 'home'}.jpg`;
    const property = (name, content) => `<meta property="og:${name}" content="${esc(content)}">`;
    return lines(
      '<!doctype html><html lang="ko"><head><meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width,initial-scale=1">',
      `<title>${esc(title)}</title><meta name="description" content="${esc(description)}">`,
      `<link rel="canonical" href="${SITE}/${path}">`,
      property('type', 'website') + property('locale', 'ko_KR') + property('url', `${SITE}/${path}`),
      property('title', title) + property('description', description),
      property('image', image) + property('image:width', 1200) + property('image:height', 630),
      '<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0a0f1c">',
      `<link rel="icon" href="${up}icon.svg"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`,
      `<link rel="stylesheet" href="${FONTS}"><link rel="stylesheet" href="${up}style.css"></head>`,
      `<body><div class="old" data-w="${data.week}">`,
      '<div class="w">새 측정을 아직 받지 못해 지난 기록을 보여 드립니다.</div></div>',
      `<main>${body}</main>`,
      '<footer><div class="w"><p>출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a>, 행정안전부 ',
      `<a href="https://www.data.go.kr/data/15096283/standard.do">지방행정 인허가 데이터</a>. ${measured}.</p>`,
      '<p>같은 지역에 같은 이름의 영업 기록이 하나도 없고 2023년 뒤에 폐업 신고한 집만 골랐습니다.',
      'AI가 말한 동네와 신고 주소가 다르거나, 같은 자리에 비슷한 이름이 다시 신고된 집은 뺐습니다.',
      '그래도 이름을 바꿔 옮긴 집은 틀릴 수 있으니 멀리 가신다면 전화로 확인하세요.',
      '기록이 사실과 다르면 <a href="https://github.com/psk12729-commits/hut-georeum/issues">알려 주세요</a>. 확인하고 내립니다.</p></div></footer>',
      tail,
      `<script src="${up}${script}" type="module"></script></body></html>`,
    );
  }

  // ── 답 고치기: src/app.js 가 names.json 으로 받아 쓰고, 첫 화면의 보기도 같은 함수로 만든다
  const signName = (shop) => cleanName(shop.name).replace(/\s*\(.*\)/, '');
  const forFixing = (shop) => ({
    n: signName(shop),
    d: dotted(shop.d),
    alts: data
      .alternativesTo(shop)
      .slice(0, 5)
      .map((o) => ({ n: signName(o), a: o.addr.replace(/\s*[,(].*$/, ''), m: distanceText(data.distance(o, shop)) })),
  });

  function fixingExample() {
    const shop = data.shut.find(
      (s) => data.alternativeTo(s) && plain(s.quote.t).length > 40 && s.quote.t.startsWith(cleanName(s.name)),
    );
    if (!shop) return '';
    const said = shorten(shop.quote.t);
    const { notes, body } = fixAnswer(said, [forFixing(shop)]);
    return lines(
      '<dl class="swap"><dt>이번 주 AI가 한 답</dt>',
      `<dd>${esc(said)}<cite>${asked(data.questionOf(shop), modelName[shop.quote.m])}</cite></dd>`,
      `<dt>고친 답</dt><dd>${esc(notes[0])}<br>${esc(body).replace(/\(폐업[^)]*\)/, '<mark>$&</mark>')}</dd></dl>`,
    );
  }

  // 문 닫은 집인데 AI가 여는 시간이나 쉬는 날까지 적어 준 답
  const HOURS = /\d{1,2}:\d{2}|\d{1,2}시(?!장)|휴무/;
  const hoursOf = (shop) => [shop.quote, data.sayingOf(shop)].find(({ t }) => HOURS.test(t));

  function hoursSection(spare) {
    const all = data.shut.filter(hoursOf);
    const shown = all.filter((shop) => spare.includes(shop)).sort((a, b) => a.d.localeCompare(b.d));
    if (!shown.length) return '';
    const rows = shown.slice(0, 3).map((shop) => {
      const said = hoursOf(shop);
      const slug = said === shop.quote ? data.questionOf(shop) : said.q;
      return lines(
        `<li><b>${ago(shop.d)} 폐업</b><blockquote>“${esc(shorten(said.t))}”</blockquote>`,
        `<p><a href="${pagePath(shop)}">${esc(cleanName(shop.name))} 폐업 기록</a>${asked(slug, modelName[said.m])}</p></li>`,
      );
    });
    return lines(
      `<section id="hours"><h2>AI는 문 닫은 집 ${all.length}곳의 영업시간과 쉬는 날까지 알려 줬습니다</h2>`,
      `<p class="week">이번 주 AI 답변에 나온 식당과 카페 ${data.total.toLocaleString()}곳을 폐업 신고와 맞춰 보고 찾았습니다.`,
      `그럴듯한 말일수록 친구가 잘 속습니다. ${measured}.</p><ul class="hours">${rows.join('')}</ul></section>`,
    );
  }

  /** 첫 화면은 오늘의 골목. 첫 골목은 HTML 에 들어 있고, 날짜에 맞는 골목으로는 src/play.js 가 바꾼다 */
  function homePage(rounds) {
    const first = alleysFor(rounds, today(), data.week)[0];
    const practice = data.sidos
      .filter(({ name }) => rounds.filter((round) => round.sido === name).length >= 3)
      .map(({ name }) => {
        const short = name.replace(/특별자치|특별|광역|통합/g, '');
        return `<button type="button" data-sido="${esc(name)}">${esc(short)}</button>`;
      });
    // 답을 미리 알려 주지 않으려고 골목에 나오지 않는 집만 보여 준다
    const shown = new Set(rounds.flatMap((round) => round.s.map((shop) => shop.u)));
    const spare = data.shut.filter((shop) => !shown.has(pagePath(shop)));
    const towns = data.regionSlugs
      .map((slug) => ({ slug, label: regionLabel(slug), count: data.shutIn(slug).length }))
      .filter(({ count }) => count)
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ko'))
      .map(({ slug, label, count }) => `<a href="${slug}/">${esc(label)} ${count}곳</a>`)
      .join('');
    const inline = JSON.stringify({ week: data.week, rounds }).replace(/</g, '\\u003c');
    return page({
      up: '',
      path: '',
      script: 'play.js',
      tail: `<script type="application/json" id="rounds">${inline}</script>`,
      title: '헛걸음: AI가 한 말로 친구를 속이는 점심 내기',
      description:
        'AI가 추천한 세 집 중 한 집은 폐업했습니다. 먼저 속아 보고, 그 말 그대로 친구에게 보내세요. 믿을지 말지 틀린 사람이 점심을 삽니다.',
      body: lines(
        '<div class="night" id="play"><canvas id="scene" aria-hidden="true"></canvas><div class="w bar"><a href="./">헛걸음</a>',
        '<span><a href="#book" id="tally">점심 장부</a><a href="check/">동네별 폐업</a></span></div>',
        '<div class="w top"><h1>AI가 추천한 세 집,<br>한 집은 <em>문 닫았습니다</em></h1>',
        '<div><p>매일 새 골목 다섯, 그 말로 친구 속이기</p><ol id="steps" aria-label="오늘의 다섯 골목"><li class="now">1</li><li>2</li><li>3</li><li>4</li><li>5</li></ol></div></div>',
        `<p class="w ask"><b id="where" tabindex="-1">${esc(first.g)}</b><span id="ask">${askedHtml(first)}</span></p>`,
        `<div id="stage">${roundHtml(first)}</div></div>`,
        '<div class="w"><section id="book"><h2>점심 장부</h2><p id="settled" role="status"></p>',
        `<div class="rows">${bookHtml()}</div></section>`,
        hoursSection(spare),
        '<section id="how"><h2>속아 본 말로 친구를 속입니다</h2>',
        '<ol class="rules"><li><b>먼저 속아 보기</b>AI가 추천한 세 집 중 한 집은 폐업 신고가 끝났습니다. AI의 말만 읽고 갈 집을 고릅니다.</li>',
        '<li><b>골라서 보내기</b>세 집 중 하나를 친구에게 권합니다. 문 닫은 집으로 속여도 되고, 멀쩡한 집을 보내 의심하게 만들어도 됩니다.</li>',
        '<li><b>믿을까 말까</b>친구에게는 가게 이름과 AI가 한 말만 보입니다. 믿고 갈지 안 갈지 틀린 사람이 점심을 사고, 답장이 오면 두 사람 장부에 적힙니다.</li></ol>',
        `<p class="week">가게 이름과 AI의 말은 ${measured}입니다. 매주 새 측정이 나오면 골목도 새로 만듭니다.</p></section>`,
        `<section id="practice"><h2>동네를 골라 연습</h2><p id="more">${practice.join('')}</p></section>`,
        `<section><h2>${ago(spare.at(-1).d)} 문 닫은 집도 아직 추천합니다</h2>`,
        `<p class="week">이번 주 AI 답변에 나온 식당과 카페 ${data.total.toLocaleString()}곳 가운데`,
        `${data.shut.length}곳은 폐업 신고가 끝난 집입니다.</p>`,
        closedList(spare.slice(-3).reverse()),
        '<p class="act"><a href="check/">AI가 준 답을 붙여 문 닫은 집 찾기</a></p></section>',
        `<section id="towns"><h2>내 동네는 몇 곳이 문 닫았나</h2><p class="towns">${towns}</p></section></div>`,
      ),
    });
  }

  function checkPage() {
    const recent = data.shut.slice(0, 6);
    const nearby = recent.map(data.alternativeTo).filter(Boolean);
    const fronts = interleave(recent, nearby).map((s) =>
      storefront(s, s.st === 'shut' ? `../${pagePath(s)}` : `../${s.region}/`),
    );
    const thisMonth = data.shut.filter((s) => s.d >= data.licenseDate.slice(0, 7)).slice(0, 6);
    const total = data.total.toLocaleString();
    const unknown = data.names.filter(([, , code]) => code === 0).length.toLocaleString();
    const shut = data.shut.length;

    const regionRow = ({ name, slugs }) => {
      const title = regionLabel(slugs[0]) === name ? name : name.replace(/특별자치|특별|광역|통합/g, '');
      const links = slugs.map((slug) => {
        const count = data.shutIn(slug).length;
        return `<a href="../${slug}/">${esc(regionLabel(slug))}${count ? ` ${count}곳` : ''}</a>`;
      });
      return `<div><h3>${esc(title)}</h3><p>${links.join('')}</p></div>`;
    };

    const more = '<a class="hand" href="#paste">AI가 준 답을 통째로 고치기</a><p id="again" role="status" hidden></p>';
    return page({
      up: '../',
      path: 'check/',
      title: '동네별 폐업 확인: AI가 추천했는데 문 닫은 식당과 카페',
      description: `이번 주 AI가 추천한 전국 식당과 카페 중 ${shut}곳은 폐업 신고가 끝난 집입니다. 출발 전에 동네를 골라 확인하세요.`,
      body: lines(
        street({ up: '../', title: `AI가 가 보라던 집,<br><em>${shut}곳</em>은 문 닫았습니다`, fronts, more }),
        '<div class="w"><section id="paste"><h2>AI가 준 답에서 문 닫은 집을 찾아 고쳐 드립니다</h2>',
        '<textarea aria-label="AI에게 받은 맛집 답변" aria-describedby="scope"',
        ' placeholder="강릉 순두부 맛집 알려 달라고 해서 받은 답을 통째로"></textarea>',
        `<p class="week" id="scope">이번 주 AI 답변에 나온 ${total}곳 안에서 찾습니다. 붙인 글은 이 브라우저에만 남습니다.</p>`,
        `<div id="got" aria-live="polite"></div>${fixingExample()}</section>`,
        '<section><h2>문 닫은 지 가장 오래됐는데 아직 추천되는 집</h2>',
        `<p class="week">이번 주 AI 답변에 나온 식당과 카페 ${total}곳을 전국 인허가 기록과 맞춰 봤습니다.`,
        `${data.openCount.toLocaleString()}곳은 영업 기록이 있고, ${shut}곳은 폐업 신고가 끝났습니다.`,
        `나머지 ${unknown}곳은 이름만으로 확인하지 못했습니다. ${measured}.</p>`,
        `${closedList(data.shut.slice(-4).reverse(), '../')}</section>`,
        `<section><h2>이달 들어 닫은 집</h2>${closedList(thisMonth, '../')}</section>`,
        `<section id="all"><h2>동네 전체</h2><div class="reg">${data.sidos.map(regionRow).join('')}</div></section></div>`,
      ),
    });
  }

  function regionPage(region) {
    const label = regionLabel(region);
    const closed = data.shutIn(region);
    const open = data.shops
      .filter((s) => s.st === 'open' && s.region === region)
      .sort((a, b) => b.ai - a.ai || hash.forLook(a.name) - hash.forLook(b.name))
      .slice(0, Math.max(8, 16 - closed.length));
    const fronts = interleave(closed, open).map((s) => storefront(s, s.st === 'shut' ? `#${anchor(s)}` : mapLink(s)));

    const named = data.names.filter(([slug]) => slug === region);
    const count = (code) => named.filter(([, , c]) => c === code).length;
    const summary = lines(
      `<p>이번 주 AI가 말한 ${esc(label)} 식당과 카페는 ${named.length}곳입니다.`,
      `영업 기록이 있는 집 ${count(1)}곳, 폐업 신고가 끝난 집 ${closed.length}곳,`,
      `이름만으로 확인하지 못한 집 ${count(0)}곳입니다.</p>`,
    );

    if (!closed.length)
      return page({
        up: '../',
        path: `${region}/`,
        title: `${label}: AI 추천 식당과 카페 폐업 확인`,
        description: `이번 주 AI가 추천한 ${label} 식당과 카페에서는 폐업 신고한 집을 찾지 못했습니다.`,
        body: lines(
          street({
            up: '../',
            title: `${esc(label)}에서는 폐업 신고를<br>찾지 못했습니다`,
            current: region,
            fronts,
          }),
          `<div class="w"><section><h2>확인한 것과 못 한 것</h2>${summary}`,
          `<p class="week">${measured}. 불 켜진 집을 누르면 지도가 열립니다.</p>`,
          `<p class="act">${sources(data.questionsIn(region))}</p></section></div>`,
        ),
      });

    const names = closed.slice(0, 3).map((s) => cleanName(s.name));
    return page({
      up: '../',
      path: `${region}/`,
      title: `${label}: AI가 추천했는데 폐업한 집 ${closed.length}곳`,
      description: `${names.join(', ')}. AI가 이번 주에도 추천한 ${label} 가게지만 폐업 신고가 끝났습니다. 가까운 다른 집도 알려 드립니다.`,
      body: lines(
        street({
          up: '../',
          title: `${esc(label)}에서 <em>${closed.length}곳</em>은<br>가지 마세요`,
          current: region,
          fronts,
        }),
        `<div class="w"><section><h2>문 닫은 집과 대신 갈 집</h2>${summary}<p class="week">${measured}</p>`,
        `<p class="act">${sources(data.questionsIn(region))}</p>`,
        `${closedList(closed, '../')}</section></div>`,
      ),
    });
  }

  function shopPage(shop) {
    const path = pagePath(shop);
    const label = regionLabel(shop.region);
    const name = cleanName(shop.name);
    const neighbors = data.shops
      .filter((o) => o.st === 'open' && o.x && shop.x && o.region === shop.region)
      .sort((a, b) => data.distance(a, shop) - data.distance(b, shop))
      .slice(0, 5);
    const fronts = interleave([shop], neighbors).map((s) => storefront(s, s === shop ? `#${anchor(s)}` : mapLink(s)));
    const crumbs = [
      ['헛걸음', ''],
      [label, `${shop.region}/`],
      [name, path],
    ];
    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([title, item], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: title,
        item: `${SITE}/${item}`,
      })),
    };
    return page({
      up: '../../',
      path,
      og: shop.region,
      title: `${name} 폐업: ${label}, ${dotted(shop.d)} 신고`,
      description: `${label} ${topic(name)} ${dotted(shop.d)} 폐업 신고가 끝났습니다. AI는 이번 주에도 이 집을 말했습니다. 가까운 다른 집을 알려 드립니다.`,
      body: lines(
        street({
          up: '../../',
          title: `${esc(name)},<br><em>${ago(shop.d)}</em> 폐업했습니다`,
          current: shop.region,
          fronts,
        }),
        `<div class="w"><section>${closedList([shop], '../../')}<p class="week">${measured}</p>`,
        `<p class="act"><a href="../">${esc(label)}의 다른 집 보기</a></p></section></div>`,
        `<script type="application/ld+json">${JSON.stringify(breadcrumb)}</script>`,
      ),
    });
  }

  const notFoundPage = () =>
    page({
      up: '/',
      path: '404',
      og: 'home',
      title: '없는 주소입니다 | 헛걸음',
      description: '주소가 바뀌었거나 이번 주 자료에 없는 동네입니다.',
      body: street({
        up: '/',
        title: '이 골목은<br>없는 주소입니다',
        fronts: data.shut.slice(0, 6).map((s) => storefront(s, `/${pagePath(s)}`)),
      }),
    });

  return { forFixing, homePage, checkPage, regionPage, shopPage, notFoundPage };
}
