// AI가 추천한 가게 이름을 인허가 기록과 맞춘다. 규칙은 엄하게: 같은 지역에 비슷한 이름의 '영업' 기록이 하나라도 있으면 폐업으로 보지 않는다.
import fs from 'fs';import rl from 'readline';import {Transform} from 'stream';
const food=JSON.parse(fs.readFileSync('data/food.json')),regs=JSON.parse(fs.readFileSync('data/regions.json')).regions,byId=Object.fromEntries(regs.map(r=>[r.id,r]));
export const nz=s=>s.normalize('NFC').toLowerCase().replace(/[\s·.,'’"&\-_/!:+~]/g,'');
const forms=n=>{const s=new Set,base=n.replace(/\s*[(\[（].*?[)\]）]/g,'');for(const x of [n.replace(/[()\[\]]/g,''),base,base.replace(/\s+(본점|본관)$/,'')])if(nz(x).length>=2)s.add(nz(x));const k=base.replace(/[A-Za-z\u4e00-\u9fff]+/g,'').trim();if(nz(k).length>=3)s.add(nz(k));return[...s]};
const sido=s=>s.replace(/특별자치|특별|광역/g,'').replace(/(시|도)$/,'').replace('충청북','충북').replace('충청남','충남').replace('전라북','전북').replace('전라남','전남').replace('경상북','경북').replace('경상남','경남');
const shops=new Map;for(const r of food){const g=byId[r.question.region_id]||regs.find(x=>x.slug===r.region);for(const a of r.responses)for(const e of a.entities){const k=r.region+'|'+e.id,o=shops.get(k)||{name:e.name,slug:e.slug,region:r.region,reg:g,q:new Set,ai:new Set,f:forms(e.name),open:0,like:0,closed:[]};o.q.add(r.question.slug);o.ai.add(a.model_id);shops.set(k,o)}}
const idx=new Map;for(const s of shops.values())for(const f of s.f)(idx.get(f)||idx.set(f,[]).get(f)).push(s);
const chain=g=>{const c=[];for(let x=g;x;x=byId[x.parent_id])c.push(x);return c};
// 주소에는 '충북'이 아니라 '충청북도'로 적혀 있다
const LONG={충북:'충청북도',충남:'충청남도',전북:'전라북도',전남:'전라남도',경북:'경상북도',경남:'경상남도'};
const inReg=(s,addr)=>{s.pats??=chain(s.reg).map(x=>x.level==='sido'?sido(x.name_ko):x.name_ko.replace(/^.*\s/,'')).filter((x,i)=>chain(s.reg)[i].level!=='district');return s.pats.every(p=>addr.includes(p)||LONG[p]&&addr.includes(LONG[p]))};
const split=l=>{const o=[];let c='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o};
const sig=[...new Set([...shops.values()].map(s=>s.f[0]))].filter(f=>f?.length>=3);const pre=new Map;for(const f of sig){const k=f.slice(0,2);(pre.get(k)||pre.set(k,[]).get(k)).push(f)}
let rows=0,maxUpd='';for(const file of fs.readdirSync('data/license')){const dec=new TextDecoder('euc-kr');const R=rl.createInterface({input:fs.createReadStream('data/license/'+file).pipe(new Transform({transform(b,e,cb){cb(null,dec.decode(b,{stream:true}))}}))});let H;
 for await(const l of R){const c=split(l);if(!H){H=Object.fromEntries(c.map((x,i)=>[x.replace(/^\ufeff/,''),i]));continue}if(c.length<H['지번주소'])continue;rows++;const nm=nz(c[H['사업장명']]||''),op=c[H['영업상태명']].startsWith('영업'),addr=c[H['도로명주소']]+' '+c[H['지번주소']];const u=c[H['데이터갱신시점']];if(u>maxUpd)maxUpd=u;const alt=nz((c[H['사업장명']]||'').replace(/\(.*?\)/g,''));
  for(const s of new Set([...(idx.get(nm)||[]),...(alt!==nm?idx.get(alt)||[]:[])]))if(inReg(s,addr)){const rec={d:c[H['폐업일자']],from:c[H['인허가일자']],addr:(c[H['도로명주소']]||c[H['지번주소']]).trim(),nm:c[H['사업장명']],x:+c[H['좌표정보(X)']]||0,y:+c[H['좌표정보(Y)']]||0};if(op){s.open++;(s.opens??=[]).push(rec)}else s.closed.push(rec)}
  if(op)for(let i=0;i<nm.length-1;i++)for(const f of pre.get(nm.substr(i,2))||[])if(nm.startsWith(f,i))for(const s of idx.get(f))if(!s.like&&inReg(s,addr))s.like=1}}
// 축제·행사 부스처럼 잠깐 낸 허가와 오래된 기록은 폐업 판정에 쓰지 않는다
const SINCE='2023-01-01',life=r=>(Date.parse(r.d)-Date.parse(r.from))/864e5,temp=r=>/축제|행사|부스|팝업|박람회|한시/.test(r.nm+r.addr)||life(r)<90;
const all=[...shops.values()];for(const s of all){s.closed.sort((a,b)=>b.d.localeCompare(a.d));const c=s.closed[0];s.st=s.open||s.like?'open':c&&c.d>=SINCE&&!temp(c)&&s.f[0]?.length>=3?'shut':'unknown'}
const n=k=>all.filter(s=>s.st===k).length;
fs.writeFileSync('data/match1.json',JSON.stringify({rows,maxUpd,week:food[0].week_start,total:all.length,open:n('open'),shut:n('shut'),names:all.map(s=>[s.region,s.name,s.st==='open'?1:s.st==='shut'?2:0]),shops:all.filter(s=>s.st==='shut'||s.opens?.length===1).map(s=>({name:s.name,slug:s.slug,region:s.region,q:[...s.q],ai:s.ai.size,st:s.st,...(s.st==='shut'?s.closed[0]:s.opens[0])}))}));
console.log({rows,maxUpd,전체:all.length,영업:n('open'),폐업:n('shut'),확인못함:n('unknown')});
