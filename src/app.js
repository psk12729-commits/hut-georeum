import { fixAnswer, mentions, plain } from './fix.js';

(() => {
  const $ = (selector) => document.querySelector(selector);
  const esc = (text) => text.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
  // data.mjs 의 hash.forBrowser 와 같은 값이 나와야 한다
  const hash = (text) => {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    return h.toString(36);
  };

  // 동네 고르기. 화살표 키로 훑는 동안에는 넘어가지 않고 Enter 를 눌렀을 때 간다
  const select = $('select');
  if (select) {
    let byKeyboard = false;
    const go = () => {
      if (select.value) location.href = select.value;
    };
    select.onpointerdown = () => (byKeyboard = false);
    select.onkeydown = (event) => {
      if (event.key === 'Enter' && select.value) {
        event.preventDefault();
        go();
      } else byKeyboard = true;
    };
    select.onchange = () => {
      if (!byKeyboard) go();
    };
  }

  // 측정한 주에서 12일이 지나면 묵은 자료라고 알린다
  const old = $('.old');
  if (old && Date.now() - Date.parse(old.dataset.w + 'T00:00+09:00') > 12 * 864e5) old.style.display = 'block';

  // 받은 답 붙이기. 붙인 글은 이 안에서만 읽고 어디로도 보내지 않는다
  const input = $('textarea');
  if (!input) return;
  const out = $('#got');
  const LONGEST_NAME = 6; // 낱말 여섯 개까지 이어 붙여 가게 이름으로 본다
  let records;
  let turn = 0;

  /** 붙인 글의 낱말을 이어 보며 영업 기록이 있는 이름과 확인하지 못한 이름을 찾는다 */
  function sortNames(text, regions) {
    const listed = (kind, key) => regions.some((region) => records[kind][region].includes(key));
    const words = text.split(/[\s,.:;*()[\]"“”'‘’\n/|]+/).filter(plain);
    const found = { open: new Set(), unknown: new Set() };
    for (let i = 0; i < words.length; i++)
      for (let size = Math.min(LONGEST_NAME, words.length - i); size > 0; size--) {
        const name = words.slice(i, i + size).join(' ');
        if (plain(name).length < 3) continue;
        const key = hash(plain(name));
        const kind = ['open', 'unknown'].find((k) => listed(k, key));
        if (!kind) continue;
        found[kind].add(name);
        i += size - 1;
        break;
      }
    return found;
  }

  function report(text) {
    const closed = records.shut.filter((shop) => mentions(text, shop.n));
    const sure = closed.filter((shop) => shop.w.some((word) => text.includes(word)));
    const maybe = closed.filter((shop) => !sure.includes(shop));
    const named = records.reg.filter(([label]) => text.includes(label)).map(([, slug]) => slug);
    const regions = [...new Set([...named, ...sure.map((shop) => shop.r)])];
    const { open, unknown } = sortNames(text, regions);
    const list = (names) => [...names].map(esc).join(', ');

    const lines = [
      ...sure.map((s) => `<b>${esc(s.n)}</b> ${s.a} 폐업했습니다. <a href="../${s.u}">대신 갈 곳 보기</a>`),
      ...maybe.map(
        (s) =>
          `${esc(s.n)}, 혹시 ${esc(s.g)}에 있는 집인가요? 그 집은 ${s.a} 폐업했습니다. ` +
          `<a href="../${s.u}">주소 확인하기</a>`,
      ),
    ];
    if (open.size) lines.push(`영업 기록이 있는 집: ${list(open)}`);
    if (unknown.size) lines.push(`확인하지 못한 집: ${list(unknown)}`);
    if (!regions.length) lines.push('동네 이름을 함께 적으면 영업 중인 집까지 찾아 드립니다.');
    else if (lines.length) lines.push('여기 안 나온 집은 이번 주 자료에 없습니다. 전화로 확인하세요.');
    else lines.push('붙인 글에서 이번 주 자료와 맞는 가게를 찾지 못했습니다.');
    const html = lines.map((line) => `<p>${line}</p>`).join('');
    if (!sure.length) return { html, closed: [], open: [...open] };
    const { notes, body } = fixAnswer(text, sure);
    const marked = esc([...notes, '', body].join('\n')).replace(/\(폐업[^)]*\)/g, '<mark>$&</mark>');
    const fixed = `<h3>고친 답</h3><pre>${marked}</pre><button type="button">고친 답 복사</button>`;
    return { html: html + fixed, closed: sure.map((shop) => shop.n), open: [...open] };
  }

  // 붙인 답을 이 브라우저에 남겨 두고, 새 기록이 나온 뒤 다시 오면 그사이 문 닫은 집이 있는지 본다
  const KEY = 'hut-georeum';
  const saved = {
    read() {
      try {
        return JSON.parse(localStorage.getItem(KEY));
      } catch {
        return null;
      }
    },
    write(value) {
      try {
        if (value) localStorage.setItem(KEY, JSON.stringify(value));
        else localStorage.removeItem(KEY);
      } catch {
        // 저장을 막아 둔 브라우저에서는 이어 보기만 빠진다
      }
    },
  };

  async function load() {
    if (records) return;
    const response = await fetch(new URL('names.json', import.meta.url));
    if (!response.ok) throw new Error(response.status);
    records = await response.json();
  }

  function show(text) {
    const { html, closed, open } = report(text);
    out.innerHTML = html;
    return { text, closed, open, date: records.date };
  }

  out.onclick = async (event) => {
    if (!event.target.matches('button')) return;
    const fixed = $('#got pre');
    try {
      await navigator.clipboard.writeText(fixed.textContent);
      event.target.textContent = '복사했습니다';
    } catch {
      getSelection().selectAllChildren(fixed);
      event.target.textContent = '복사가 막혀 글을 골라 두었습니다';
    }
  };

  async function lookAgain() {
    const last = saved.read();
    if (!last?.text) return;
    try {
      await load();
    } catch {
      return;
    }
    input.value = last.text;
    const now = show(last.text);
    const news = now.closed.filter((name) => !last.closed.includes(name));
    // 지난번에는 영업 기록을 봤는데 이번 주 자료에 이름이 없는 집은 괜찮다고 말하지 않는다
    const lost = last.open.filter((name) => !now.open.includes(name) && !news.includes(name));
    const [, month, day] = records.date.split('-').map(Number);
    const again = $('#again');
    again.hidden = false;
    again.innerHTML =
      last.date === records.date
        ? '<a href="#paste">지난번에 붙인 답 이어 보기</a>'
        : `지난번에 붙인 답을 ${month}월 ${day}일 기록으로 다시 봤습니다. ` +
          (news.length ? `새로 문 닫은 집: <b>${news.map(esc).join(', ')}</b>. ` : '') +
          (lost.length ? `이번 주 자료에 없어 다시 확인하지 못한 집: ${lost.map(esc).join(', ')}. ` : '') +
          (news.length || lost.length ? '' : '새로 문 닫은 집은 없습니다. ') +
          '<a href="#paste">보기</a>';
    // 눌러 볼 때까지는 다음에 와도 같은 소식을 다시 알린다
    again.querySelector('a').onclick = () => saved.write(now);
  }
  lookAgain();

  input.oninput = async () => {
    const mine = ++turn;
    const text = input.value;
    if (plain(text).length < 3) {
      out.textContent = '';
      saved.write(null);
      return;
    }
    if (!records) {
      out.textContent = '기록을 불러오는 중입니다.';
      try {
        await load();
      } catch {
        out.textContent = '기록을 불러오지 못했습니다. 인터넷 연결을 확인하고 글자를 하나 고쳐 다시 시도해 주세요.';
        return;
      }
      if (mine !== turn) return;
    }
    saved.write(show(text));
  };
})();

// ── 골목의 앞 세 집을 3D 로 세운다. 못 띄우면 첫 HTML 의 골목이 그대로 남는다
const street = document.querySelector('.street');
if (street) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'lane' });
  canvas.setAttribute('aria-hidden', 'true');
  street.before(canvas);
  const links = [...street.querySelectorAll('.shop')].slice(0, 3);
  const shops = links.map(({ dataset }) => ({ n: dataset.name, k: +dataset.k, date: dataset.shut }));
  try {
    const { openLane, signFonts } = await import('./lane.js');
    const scene = await openLane(canvas, { calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
    await signFonts(shops.map((shop) => shop.n));
    street.parentElement.classList.add('built');
    scene.show(shops, links[0].dataset.kind, true);
    canvas.onclick = (event) => links[scene.shopAt(event)]?.click();
    canvas.onpointermove = (event) => {
      const i = scene.shopAt(event);
      scene.hover(i);
      canvas.style.cursor = i < 0 ? '' : 'pointer';
    };
  } catch {
    canvas.remove();
  }
}
