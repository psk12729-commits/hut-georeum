(() => {
  const $ = (selector) => document.querySelector(selector);
  const plain = (text) =>
    text
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^가-힣a-z0-9]/g, '');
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

  /** 이름 앞뒤가 낱말 경계일 때만 가게 이름으로 본다 */
  function mentions(text, name) {
    const body = [...plain(name)].join("[\\s·.'’&-]*");
    const end = '(?=$|[^가-힣A-Za-z0-9]|[은는이가도](?:[^가-힣]|$))';
    return new RegExp(`(?<![가-힣A-Za-z0-9])${body}${end}`, 'i').test(text);
  }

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
      ...sure.map((s) => `<b>${esc(s.n)}</b> ${s.a} 폐업했습니다. <a href="${s.u}">대신 갈 곳 보기</a>`),
      ...maybe.map(
        (s) =>
          `${esc(s.n)}, 혹시 ${esc(s.g)}에 있는 집인가요? 그 집은 ${s.a} 폐업했습니다. ` +
          `<a href="${s.u}">주소 확인하기</a>`,
      ),
    ];
    if (open.size) lines.push(`영업 기록이 있는 집: ${list(open)}`);
    if (unknown.size) lines.push(`확인하지 못한 집: ${list(unknown)}`);
    if (!regions.length) lines.push('동네 이름을 함께 적으면 영업 중인 집까지 찾아 드립니다.');
    else if (lines.length) lines.push('여기 안 나온 집은 이번 주 자료에 없습니다. 전화로 확인하세요.');
    else lines.push('붙인 글에서 이번 주 자료와 맞는 가게를 찾지 못했습니다.');
    return lines.map((line) => `<p>${line}</p>`).join('');
  }

  input.oninput = async () => {
    const mine = ++turn;
    const text = input.value;
    if (plain(text).length < 3) {
      out.textContent = '';
      return;
    }
    if (!records) {
      out.textContent = '기록을 불러오는 중입니다.';
      try {
        const response = await fetch('names.json');
        if (!response.ok) throw new Error(response.status);
        records = await response.json();
      } catch {
        out.textContent = '기록을 불러오지 못했습니다. 인터넷 연결을 확인하고 글자를 하나 고쳐 다시 시도해 주세요.';
        return;
      }
      if (mine !== turn) return;
    }
    out.innerHTML = report(text);
  };
})();
