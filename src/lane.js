// 3D 골목을 불러온다. 첫 화면(play.js)과 동네, 가게 페이지(app.js)가 같이 쓴다
const FAMILIES = ['Do Hyeon', 'Black Han Sans', 'Song Myung', 'Jua', 'Gothic A1'];
const SHEET =
  'https://fonts.googleapis.com/css2?family=Black+Han+Sans&family=Jua&family=Song+Myung&display=swap';
const within = (ms, job) => Promise.race([job, new Promise((done) => setTimeout(done, ms))]).catch(() => {});

export async function openLane(canvas, options) {
  const sheet = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: SHEET });
  const styled = new Promise((done) => (sheet.onload = sheet.onerror = done));
  document.head.append(sheet);
  const { createScene } = await import('./scene.js');
  await within(1500, styled);
  return createScene(canvas, options);
}

/** 간판에 쓸 글자가 글꼴에 다 들어올 때까지. 오래 걸리면 있는 글꼴로 쓴다 */
export function signFonts(names) {
  const text = `폐업0123456789. ${names.join('')}`;
  return within(2500, Promise.all(FAMILIES.map((family) => document.fonts.load(`40px "${family}"`, text))));
}
