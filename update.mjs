// 매일 돌려도 된다. 새 주가 끝났으면 받기 → 대조 → 거르기 → 만들기 → 올리기까지 한 번에 한다.
import { spawnSync } from 'child_process';
const run = (...a) => {
  console.log('>', a.join(' '));
  return spawnSync(process.execPath, a, { stdio: 'inherit', env: process.env }).status;
};
const s = run('fetch.mjs', ...process.argv.slice(2));
if (s === 3) {
  console.log('새 주 없음');
  process.exit(0);
}
if (s) process.exit(s);
for (const a of [
  ['license.mjs'],
  ['--max-old-space-size=6000', 'match.mjs'],
  ['--max-old-space-size=4000', 'verify.mjs'],
  ['build.mjs'],
  ['og.mjs'],
  ...(process.env.WRANGLER ? [[process.env.WRANGLER, 'deploy']] : []),
]) {
  const c = run(...a);
  if (c) {
    console.error('멈춤', a[0]);
    process.exit(c);
  }
}
