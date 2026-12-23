(()=>{const $=s=>document.querySelector(s),nz=s=>s.normalize('NFC').toLowerCase().replace(/[^가-힣a-z0-9]/g,''),esc=x=>x.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h.toString(36)};
// 화살표 키로 훑는 동안에는 넘어가지 않고 Enter 를 눌렀을 때 간다
const s=$('select');if(s){let key=false;const go=()=>{if(s.value)location.href=s.value};s.onpointerdown=()=>key=false;s.onkeydown=e=>{if(e.key==='Enter'&&s.value){e.preventDefault();go()}else key=true};s.onchange=()=>{if(!key)go()}}
const o=$('.old');if(o&&Date.now()-Date.parse(o.dataset.w+'T00:00+09:00')>12*864e5)o.style.display='block';
const t=$('textarea');if(!t)return;let D,n=0;const out=$('#got');
// 이름 앞뒤가 낱말 경계일 때만 가게 이름으로 본다
const find=(txt,name)=>{const c=[...nz(name)].map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[\\s·.\'’&-]*');const m=new RegExp('(?<![가-힣A-Za-z0-9])'+c+'(?=$|[^가-힣A-Za-z0-9]|[은는이가도](?:[^가-힣]|$))','i').exec(txt);return m&&m.index};
t.oninput=async()=>{const me=++n,v=t.value;if(nz(v).length<3){out.textContent='';return}
 if(!D){out.textContent='기록을 불러오는 중입니다.';try{const r=await fetch('names.json');if(!r.ok)throw 0;D=await r.json()}catch{out.textContent='기록을 불러오지 못했습니다. 인터넷 연결을 확인하고 글자를 하나 고쳐 다시 시도해 주세요.';return}if(me!==n)return}
 const hit=D.shut.filter(x=>find(v,x.n)!==null),sure=hit.filter(x=>x.w.some(w=>v.includes(w))),may=hit.filter(x=>!sure.includes(x)),regs=[...new Set([...D.reg.filter(r=>v.includes(r[0])).map(r=>r[1]),...sure.map(x=>x.r)])];
 // 낱말을 여섯 개까지 이어 붙여 영업 기록과 견준다
 const open=[],w=v.split(/[\s,.:;*()[\]"“”'‘’\n/|]+/).filter(x=>nz(x));if(regs.length){const S=regs.map(r=>new Set(D.open[r]));for(let i=0;i<w.length;i++)for(let k=Math.min(6,w.length-i);k>0;k--){const p=w.slice(i,i+k).join(' '),z=nz(p);if(z.length>=3&&S.some(x=>x.has(hash(z)))){if(!open.includes(p))open.push(p);i+=k-1;break}}}
 out.innerHTML=sure.map(x=>`<p><b>${esc(x.n)}</b> ${x.a} 폐업했습니다. <a href="${x.u}">대신 갈 곳 보기</a></p>`).join('')+may.map(x=>`<p>${esc(x.n)}, 혹시 ${esc(x.g)}에 있는 집인가요? 그 집은 ${x.a} 폐업했습니다. <a href="${x.u}">주소 확인하기</a></p>`).join('')+(open.length?`<p>영업 기록이 있는 집: ${open.map(esc).join(', ')}</p>`:'')+(regs.length?(hit.length||open.length?'<p>여기 안 나온 집은 이름만으로 확인하지 못했습니다.</p>':'<p>붙인 글에서 기록과 맞는 가게를 찾지 못했습니다.</p>'):'<p>동네 이름을 함께 적으면 영업 중인 집까지 찾아 드립니다.</p>')}})();
