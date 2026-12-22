// match.mjs 가 찾은 폐업 후보를 한 번 더 거른다. AI가 말한 위치·전국 동명 수·같은 자리 재신고·업종을 본다.
import fs from 'fs';import rl from 'readline';
const M=JSON.parse(fs.readFileSync('data/match1.json')),F=JSON.parse(fs.readFileSync('data/food.json'));
const nz=s=>s.normalize('NFC').toLowerCase().replace(/[\s·.,'’"&\-_/!:+~()\[\]]/g,''),split=l=>{const o=[];let c='',q=false;for(const ch of l){if(ch==='"')q=!q;else if(ch===','&&!q){o.push(c);c=''}else c+=ch}o.push(c);return o};
const road=a=>(a.match(/[가-힣0-9]+(?:로|길) ?\d+(?:-\d+)?/)||[''])[0].replace(/\s/g,''),sgg=a=>a.split(' ').slice(0,2).join(' '),dongs=a=>a.match(/[가-힣]+\d*(?:동|읍|면|가)(?=[\s,)\d]|$)/g)||[];
const C=M.shops.filter(s=>s.st==='shut'),key=s=>sgg(s.addr)+'|'+road(s.addr),at=new Map,nmc=new Map,dg=new Map;
for(const s of C){s.same=[];s.nat=0;(at.get(key(s))||at.set(key(s),[]).get(key(s))).push(s);const k=nz(s.nm);(nmc.get(k)||nmc.set(k,[]).get(k)).push(s);dg.set(sgg(s.addr),new Set)}
for(const f of fs.readdirSync('data/license').filter(f=>f.endsWith('.csv'))){let H;for await(const l of rl.createInterface({input:fs.createReadStream('data/license/'+f).pipe(new (await import('stream')).Transform({transform(c,e,n){this.d??=new TextDecoder('euc-kr');n(null,this.d.decode(c,{stream:true}))}}))})){
 const c=split(l);if(!H){H=Object.fromEntries(c.map((x,i)=>[x.replace(/^\ufeff/,''),i]));continue}if(c.length<H['지번주소'])continue;
 const nm=nz(c[H['사업장명']]),a=c[H['도로명주소']],j=c[H['지번주소']],op=c[H['영업상태명']].startsWith('영업');
 for(const s of nmc.get(nm)||[]){s.nat++;if(c[H['폐업일자']]===s.d&&c[H['인허가일자']]===s.from){s.jib=j;s.kind=c[H['업태구분명']]}}
 const g=dg.get(sgg(a||j));if(g)for(const d of dongs(j))g.add(d);
 if(op)for(const s of at.get(sgg(a)+'|'+road(a))||[])s.same.push({nm:c[H['사업장명']],from:c[H['인허가일자']],a})}}
const unit=a=>(a.match(/(\d+)호/)||[])[1],floor=a=>(a.match(/(?:지상|지하|지)?\d+층/)||[])[0];
// 이름에 두 글자 넘게 겹치는 말이 있으면 간판만 바꾼 같은 집일 수 있어 뺀다
const like=(a,b)=>{const c=s=>nz(s.replace(/\s\S+점$/,'')).replace(/카페|커피|cafe|coffee|식당/g,''),x=c(a),y=c(b);for(let i=0;i<x.length-1;i++)if(y.includes(x.substr(i,2)))return true;return false};
// 사람이 읽고 뺀 집: 답변이 다른 지점을 가리킴
const SKIP={'우리동네소금빵':'답변은 송도유원지를 가리킴','풍뉴가':'같은 자리 풍류 소제가 이름만 바꾼 집일 수 있음','유쿄니':'다른 지점을 가리킴'};
const why={};for(const s of C){const say=[];for(const f of F)if(f.region===s.region)for(const r of f.responses)for(const e of r.entities)if(e.name===s.name){const b=nz(s.name.replace(/\s*\(.*?\)/g,'')),L=r.response_text.split('\n'),i=L.findIndex(x=>nz(x.replace(/\*/g,'')).includes(b));if(i>=0)say.push({m:r.model_id,t:L[i].replace(/\*\*|^#+ /g,'').replace(/^\s*(?:[-*•]|\d+\.)\s+/,'').replace(/\[강조 표시 (?:시작|끝)\]/g,'').trim(),n:L.slice(i,i+4).join(' ')})}
 s.say=say;const full=s.addr+' '+(s.jib||''),txt=say.map(x=>x.t+' '+x.n.split(/\*\*/).slice(0,3).join(' ')).join(' ')+' '+s.name,said=[...(dg.get(sgg(s.addr))||[])].filter(d=>d.length>2&&say.some(x=>x.t.includes(d))||s.name.includes(d)),own=dongs(full).concat((full.match(/[가-힣]+(?:로|길)/g)||[]).filter(x=>x.length>2)),hit=own.some(d=>txt.includes(d)||d.length>3&&txt.includes(d.replace(/\d*(동|읍|면|가)$/,'')))||txt.replace(/\s/g,'').includes(road(s.addr)),pa=(s.name.match(/\((.*?)\)/)||[])[1]||'';
 const days=x=>(Date.parse(x.from)-Date.parse(s.d))/864e5,here=s.same.filter(x=>days(x)>-120&&(unit(x.a)&&unit(s.addr)?unit(x.a)===unit(s.addr):!floor(x.a)||!floor(s.addr)||floor(x.a)===floor(s.addr))),re=here.filter(x=>like(s.nm,x.nm)),roads=say.flatMap(x=>x.t.match(/[가-힣]+\d*(?:번?[가-힣]?길|로|길)(?:\d+번길)? ?\d+(?:-\d+)?/g)||[]).filter(x=>!/^도보로/.test(x)).map(x=>x.replace(/\s/g,''));s.now=here.length===1&&!re.length?here[0].nm:'';
 const cafe=s.q.every(q=>q.startsWith('places-cafes')),bad=cafe&&/한식|일식|중국식|호프|소주방|식육|횟집|뷔페|김밥|분식|탕류/.test(s.kind||'')||/일식|횟집/.test(s.kind)&&/western|chinese|korean/.test(s.q[0])||/중국식/.test(s.kind)&&/western|japanese|korean/.test(s.q[0]);
 s.hit=hit;const x=roads.length&&!roads.some(r=>nz(full).includes(nz(r)))?'주소가 다름 '+roads[0]:SKIP[s.name]?SKIP[s.name]:s.nat>5&&!roads.length?'흔한 이름 '+s.nat:said.length&&!said.some(d=>full.includes(d))?'위치가 다름':pa&&!/본점|카페|^[A-Za-z ]+$/.test(pa)&&!pa.replace(/(점|동)$/,'').split(/[\s,]+/).some(p=>full.includes(p.replace(/(점|동)$/,''))||s.nm.includes(p.replace(/점$/,'')))?'지점이 다름':re.length?'같은 자리 재신고: '+re.map(x=>x.nm+' '+x.from):bad?'업종이 다름 '+s.kind:!say.length?'본문에서 못 찾음':!hit&&s.nat>2?'흔한 이름 '+s.nat:'';
 if(x){s.st='unknown';(why[x.split(/[ :]/)[0]+(x[0]==='같'?'재신고':'')]??=[]).push(s.name+'('+x+')')}}
M.shut=C.filter(s=>s.st==='shut').length;for(const s of C){delete s.same;if(s.st==='shut'){const b=nz(s.name.replace(/\s*\(.*?\)/g,'')),c=s.say.map(x=>({m:x.m,t:(x.t.split(/(?<=[.요다])\s+(?=[가-힣A-Z])/).find(y=>nz(y).includes(b)&&nz(y).length>b.length+8)||x.t).replace(/\(?\[[^\]]*\]\([^)]*\)?\)?|\(네이버 블로그[^)]*\)/g,'').replace(/\(?https?:\S+/g,'').replace(/\s+/g,' ').trim()})).sort((p,q)=>(q.t.length>b.length+12)-(p.t.length>b.length+12))[0];s.quote=c}delete s.say}M.shops=M.shops.filter(s=>s.st!=='unknown');fs.writeFileSync('data/match.json',JSON.stringify(M));
for(const k in why)console.log('\n'+why[k].length,why[k].join(', '));
console.log('\n남음',M.shut,'위치까지 맞음',C.filter(s=>s.st==='shut'&&s.hit).length);for(const s of C.filter(s=>s.st==='shut'))console.log([s.hit?'O':'-',s.nat,s.name,s.kind,s.d,s.addr.slice(0,45),s.now&&'지금: '+s.now,s.quote.m,s.quote.t.slice(0,140)].join(' | '));
