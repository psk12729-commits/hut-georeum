// AI가 준 답에 폐업한 집과 대신 갈 집을 적어 넣는다. 화면 없이 돌아가는 순수 함수만 둔다.
// 답의 문장은 지우거나 바꾸지 않는다. 새 가게 이름 밑에 옛 가게 주소가 남으면 폐업한 집으로 가게 되기 때문이다.

export const plain = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^가-힣a-z0-9]/g, '');

const EITHER = '도|만|의|에|에서|에는|부터|까지|처럼|보다|하고|한테|입니다';
const WITH_FINAL = '은|이|을|과|으로|이나|이랑|이요|이에요|이라는|이라면|이며|이고';
const NO_FINAL = '는|가|를|와|로|나|랑|요|예요|라는|라면|며|고';

/** 이름 앞뒤가 낱말 경계일 때만 가게 이름으로 본다. 뒤에는 이름의 받침에 맞는 조사만 올 수 있다. */
function pattern(name, flags) {
  const letters = plain(name);
  const last = letters.charCodeAt(letters.length - 1) - 44032;
  const particles = last < 0 ? `${WITH_FINAL}|${NO_FINAL}` : last % 28 ? WITH_FINAL : NO_FINAL;
  const body = [...letters].join("[\\s·.'’&-]*");
  return new RegExp(
    `(?<![가-힣A-Za-z0-9])${body}(?=$|[^가-힣A-Za-z0-9]|(?:${particles}|${EITHER})(?:[^가-힣]|$))`,
    flags,
  );
}

export const mentions = (text, name) => pattern(name, 'i').test(text);

/** 채팅방에 보내기 좋게 굵은 글씨, 제목, 링크 기호를 걷어 낸다 */
const withoutMarkup = (text) =>
  text
    .replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, '$1')
    .replace(/\*\*|__/g, '')
    .replace(/^[ \t]*#+[ \t]+/gm, '')
    .replace(/^([ \t]*)\*[ \t]+/gm, '$1- ');

/**
 * 폐업한 집마다 안내 한 줄을 만들고, 답에 나온 이름 뒤에 폐업했다고 적는다.
 * closed 의 alts 는 가까운 순서로 줄 세운 영업 중 가게. 답에 이미 있거나 앞에서 권한 가게는 건너뛴다.
 */
export function fixAnswer(text, closed) {
  let body = withoutMarkup(text);
  const used = new Set();
  const notes = closed.map((shop) => {
    const alt = shop.alts.find((a) => !used.has(a.n) && !mentions(text, a.n));
    if (alt) used.add(alt.n);
    let first = true;
    body = body.replace(pattern(shop.n, 'gi'), (name) => {
      const mark = first && alt ? `(폐업, 대신 ${alt.n})` : '(폐업)';
      first = false;
      return name + mark;
    });
    const gone = `${shop.n}: ${shop.d} 폐업 신고.`;
    if (alt) return `${gone} 대신 ${alt.n} (${alt.a}, ${alt.m})`;
    return `${gone} ${shop.alts.length ? '대신 갈 만한 집은 이 답에 이미 있습니다.' : '3km 안에서 대신 갈 집을 찾지 못했습니다.'}`;
  });
  return { notes, body };
}
