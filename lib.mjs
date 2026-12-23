// 여러 단계가 같이 쓰는 도구: 이름 다듬기, 인허가 파일 읽기
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { Transform } from 'stream';

export const LICENSE_DIR = 'data/license';
export const DAY = 864e5;

/** 띄어쓰기와 문장부호를 뺀 이름. 괄호는 지점명 구분에 쓰므로 남긴다. */
export const normalize = (text) =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s·.,'’"&\-_/!:+~]/g, '');

/** 괄호까지 뺀 이름. */
export const normalizeAll = (text) => normalize(text).replace(/[()[\]]/g, '');

export const withoutParens = (text) => text.replace(/\s*\(.*?\)/g, '');

export const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / DAY;

export function splitCsv(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

/** 인허가 CSV(EUC-KR, 약 940MB)를 한 줄씩 읽는다. */
export async function* licenseRows() {
  for (const file of fs.readdirSync(LICENSE_DIR).filter((f) => f.endsWith('.csv'))) {
    const decoder = new TextDecoder('euc-kr');
    const toUtf8 = new Transform({
      transform(chunk, _encoding, done) {
        done(null, decoder.decode(chunk, { stream: true }));
      },
    });
    const input = fs.createReadStream(path.join(LICENSE_DIR, file)).pipe(toUtf8);
    let column;
    for await (const line of readline.createInterface({ input })) {
      const cells = splitCsv(line);
      if (!column) {
        column = Object.fromEntries(cells.map((name, i) => [name.replace(/^\ufeff/, ''), i]));
        continue;
      }
      if (cells.length < column['지번주소']) continue;
      yield {
        name: cells[column['사업장명']] || '',
        kind: cells[column['업태구분명']],
        open: cells[column['영업상태명']].startsWith('영업'),
        licensedAt: cells[column['인허가일자']],
        closedAt: cells[column['폐업일자']],
        road: cells[column['도로명주소']],
        jibun: cells[column['지번주소']],
        x: Number(cells[column['좌표정보(X)']]) || 0,
        y: Number(cells[column['좌표정보(Y)']]) || 0,
        updatedAt: cells[column['데이터갱신시점']],
      };
    }
  }
}
