(()=>{const $=s=>document.querySelector(s),nz=s=>s.normalize('NFC').toLowerCase().replace(/[\s·.,'’"&\-_/!:+~()[\]*#]/g,'');
const s=$('select');if(s)s.onchange=()=>{if(s.value)location.href=s.value};
// 측정 주가 열흘 넘게 지났으면 낡은 기록이라고 알린다
const o=$('.old');if(o&&Date.now()-Date.parse(o.dataset.w+'T00:00+09:00')>12*864e5)o.style.display='block';
const t=$('textarea');if(!t)return;let D;const out=$('#got'),esc=x=>x.replace(/[&<>"]/g,c=>'&#'+c.charCodeAt(0)+';');
t.oninput=async()=>{const v=nz(t.value);if(v.length<3){out.textContent='';return}
 if(!D){out.textContent='기록을 불러오는 중입니다.';try{const r=await fetch('shut.json');if(!r.ok)throw 0;D=await r.json()}catch{out.textContent='기록을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 붙여 넣어 주세요.';return}}
 const h=D.filter(x=>nz(t.value).includes(nz(x.n)));
 out.innerHTML=h.length?h.map(x=>`<p><b>${esc(x.n)}</b> ${esc(x.g)} 가게가 ${x.d.replace(/-/g,'. ')}.에 폐업 신고했습니다. <a href="${x.u}">대신 갈 곳 보기</a></p>`).join(''):'붙여 넣은 글에서 폐업한 집을 찾지 못했습니다. 이번 주 기록에 있는 '+D.length+'곳하고만 견줬으니, 멀리 가신다면 전화 한 통 해 보세요.'}})();
