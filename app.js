'use strict';
(() => {
const $=id=>document.getElementById(id);
const view=$('view'),sheet=$('sheet'),password=$('secret');
let data,privateKey,last=0,session=0,current=0;
const remember=$('remember'),deviceName='sc-brief-access-v1';
let deviceId='',boxId='';
const reader=$('reader'),mailBody=$('mailbody');
let reading=0,mailList=[],mailIndex=0;
const labels=['오늘','거래 찾기','주간','재접촉','지난 기록'];
function el(tag,cls='',text=''){
  let e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;
}
function button(label,css,fn){
  let b=el('button',css,label);b.type='button';b.onclick=fn;return b;
}
function status(message=''){$('message').textContent=message;$('message').hidden=!message}
function date(iso){
  let [y,m,d]=iso.split('-').map(Number);
  return y+'년 '+m+'월 '+d+'일 '+('일월화수목금토'[new Date(y,m-1,d).getDay()])+'요일';
}
async function download(file='feed.json'){
  if(!/^(feed|[hm]-[a-f0-9]{20})\.json$/.test(file))throw Error('path');
  const res=await fetch('./'+file+'?v='+Math.floor(Date.now()/30000),{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!res.ok)throw Error('network');return res.json();
}
function eye(on){password.type=on?'text':'password';$('eye').textContent=on?'숨김':'보기';$('eye').setAttribute('aria-pressed',String(on))}
$('eye').onclick=()=>eye(password.type==='password');
// Only the browser's non-exportable key goes into IndexedDB. The flag is
// a non-secret record ID and allows another tab to revoke a remembered login.
function marker(){
  try{return window.localStorage.getItem(deviceName)||''}catch{return ''}
}
function record(action,id,value){
  return new Promise((resolve,reject)=>{
    let done=false,db,tx;
    function finish(error,result){
      if(done)return;
      done=true;clearTimeout(timer);
      if(db)db.close();
      if(error)reject(error);else resolve(result);
    }
    const timer=setTimeout(()=>{
      try{tx?.abort()}catch{}
      finish(Error('storage timeout'));
    },6000);
    let req;
    try{req=window.indexedDB.open(deviceName,1)}catch(e){finish(e);return}
    req.onupgradeneeded=()=>req.result.createObjectStore('devices');
    req.onblocked=req.onerror=()=>finish(Error('storage unavailable'));
    req.onsuccess=()=>{
      db=req.result;
      if(done){db.close();return}
      try{
        tx=db.transaction('devices',action==='get'?'readonly':'readwrite');
        const store=tx.objectStore('devices');
        const op=action==='put'?store.put(value,id):action==='get'?store.get(id):store.delete(id);
        tx.oncomplete=()=>finish(null,op.result);
        tx.onabort=tx.onerror=()=>finish(Error('storage failed'));
      }catch(e){finish(e)}
    };
  });
}
function identity(feed){return feed.box.s+'.'+feed.box.iv}
function usable(key){return key?.type==='private'&&key.extractable===false&&key.algorithm?.name==='RSA-OAEP'&&key.usages.includes('unwrapKey')}
async function saveDevice(key,box,token){
  if(!usable(key))return '';
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  try{
    await record('put',id,{key,box});
    const saved=await record('get',id);
    if(session!==token||!usable(saved?.key)||saved.box!==box)throw Error('not persisted');
    const old=marker();
    window.localStorage.setItem(deviceName,id);
    if(marker()!==id)throw Error('storage failed');
    if(old&&old!==id)record('delete',old).catch(()=>{});
    return id;
  }catch{
    record('delete',id).catch(()=>{});
    return '';
  }
}
function reset(){
  session++;privateKey=data=null;password.value='';eye(false);reader.close();clearMail();sheet.close();
  deviceId=boxId='';remember.checked=false;remember.disabled=false;
  $('returning').hidden=true;$('open').hidden=false;
  [$('body'),view,$('nav')].forEach(n=>n.replaceChildren());
  $('app').hidden=true;$('entrance').hidden=false;$('err').textContent='';status();scrollTo(0,0);
}
async function logout(note=''){
  const id=deviceId||marker();
  reset();
  const token=session;
  if(id){
    try{if(marker()===id)window.localStorage.removeItem(deviceName)}catch{}
    let deleted=false;
    try{await record('delete',id);deleted=true}catch{}
    if(session!==token)return;
    if(!deleted&&marker()===id)note='저장 해제를 확인하지 못했습니다. 브라우저의 사이트 데이터를 지워 주세요.';
  }
  $('err').textContent=note;
}
$('lock').onclick=$('forget').onclick=()=>logout();
$('close').onclick=()=>sheet.close();
sheet.onclose=()=>$('body').replaceChildren();
['pointerdown','keydown','scroll','touchstart'].forEach(k=>window.addEventListener(k,()=>{if(privateKey)last=Date.now()},{passive:true,capture:true}));
function idle(){
  if(deviceId){if(marker()!==deviceId)reset();return}
  if(privateKey&&Date.now()-last>600000)reset();
}
setInterval(idle,15000);document.addEventListener('visibilitychange',idle);
window.addEventListener('storage',e=>{if(e.key===null||e.key===deviceName)idle()});
window.addEventListener('pagehide',reset);
window.addEventListener('pageshow',e=>{if(e.persisted)resume()});
function enter(report,key,box,id){
  privateKey=key;boxId=box;deviceId=id;data=report;last=Date.now();
  password.value='';remember.checked=false;eye(false);
  $('lock').textContent=id?'로그아웃':'잠금';
  $('lock').title=id?'이 기기에서 기억한 로그인 삭제':'보고서 잠금';
  $('returning').hidden=true;$('open').hidden=false;
  $('entrance').hidden=true;$('app').hidden=false;go(0);
}
async function resume(){
  if(privateKey)return;
  const id=marker();if(!id)return;
  const token=++session;deviceId=id;
  $('returning').hidden=false;$('open').hidden=true;$('retry').hidden=true;
  $('resumeText').textContent='저장된 기기에서 보고서를 여는 중입니다.';
  try{
    const saved=await record('get',id);
    if(session!==token)return;
    if(!usable(saved?.key))return logout('저장된 로그인이 만료되었습니다. 앱 비밀번호를 다시 입력하세요.');
    const feed=await download();
    if(session!==token)return;
    if(feed.v!==1||!feed.box||!feed.payload)throw Error('format');
    if(saved.box!==identity(feed))return logout('접속 정보가 변경되었습니다. 새 비밀번호를 입력하세요.');
    const report=await vault.read(saved.key,feed.payload);
    if(session!==token)return;
    if(marker()!==id)return reset();
    if(!report?.rows?.length)throw Error('data');
    enter(report,saved.key,saved.box,id);
  }catch{
    if(session!==token)return;
    if(privateKey)return reset();
    $('resumeText').textContent='저장한 로그인을 유지하고 있습니다. 연결을 확인하고 다시 열어 주세요.';
    $('retry').hidden=false;
  }
}
$('retry').onclick=resume;
$('open').onsubmit=async e=>{
  e.preventDefault();const token=++session;
  const keep=remember.checked;remember.disabled=true;
  $('submit').disabled=true;$('err').textContent='';
  const normal=$('submit').textContent;$('submit').textContent='리포트 여는 중…';
  let phase=0;
  try{
    if(!window.crypto?.subtle||!window.DecompressionStream)throw Error('browser');
    let feed=await download();if(feed.v!==1)throw Error('format');
    phase=1;const key=await vault.unlock(password.value,feed.box);
    phase=2;const report=await vault.read(key,feed.payload);
    if(token!==session)return;
    if(!report?.rows?.length)throw Error('data');
    const box=identity(feed);
    const id=keep?await saveDevice(key,box,token):'';
    if(token!==session)return;
    enter(report,key,box,id);
    if(keep)status(id?'이 기기에서 다음부터 바로 열립니다. 저장을 해제하려면 로그아웃하세요.':'이 브라우저에서는 로그인을 저장하지 못했습니다. 일반 창에서 다시 시도하세요.');
  }catch(err){
    if(token!==session)return;
    if(privateKey)reset();
    $('err').textContent=err.message==='browser'?'최신 Safari 또는 Chrome에서 열어 주세요.':phase===1?'앱 비밀번호를 다시 확인하세요. GitHub 비밀번호와 다릅니다.':phase===2?'리포트를 열지 못했습니다. 잠시 후 다시 시도하세요.':'리포트를 받지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.';
  }finally{remember.disabled=false;$('submit').disabled=false;$('submit').textContent=normal}
};
$('reload').onclick=async()=>{
  let token=session;$('reload').disabled=true;status('새 리포트를 확인하고 있습니다.');
  try{
    let feed=await download();
    if(token!==session)return;
    if(feed.v===1&&feed.box&&identity(feed)!==boxId)return logout('접속 정보가 변경되었습니다. 새 비밀번호를 입력하세요.');
    let next=await vault.read(privateKey,feed.payload);
    if(token!==session)return;
    if(!next?.rows?.length || next.date<data.date)throw Error('older');
    data=next;go(0);status('확인 완료 · '+data.date+' '+data.time+' 기준');
  }catch(e){if(token===session)status('새 자료를 받지 못해 이전 리포트를 유지했습니다. 잠시 후 다시 시도하세요.')}
  finally{$('reload').disabled=false}
};
function go(i){
  current=i;view.replaceChildren();status();scrollTo(0,0);
  $('nav').replaceChildren(...labels.map((s,j)=>{
    let b=button(s,'',()=>go(j));if(j===i)b.setAttribute('aria-current','page');return b;
  }));
  if(i===0)today();
  if(i===1)list(data);
  if(i===2){title('주간 실행 계획',data.period);cards(data.week,'week')}
  if(i===3){title('다시 연락할 곳','교신 중단, 판촉 후 정체, 실주와 만료를 구분했습니다.');cards(data.back,'back')}
  if(i===4)archive();
}
function title(t,s){
  view.append(el('div','caption',date(data.date)+' · '+data.time+' 기준'),el('h1','',t));
  if(s)view.append(el('p','sub',s));
}
function today(){
  title('오늘의 영업 브리핑');
  let strip=el('div','summary');
  const urgent=data.home.slice(0,2).reduce((n,x)=>n+x[1].length,0);
  let follow=data.back.slice(0,3).reduce((n,x)=>n+x[1].length,0);
  for(const [s,n,i] of [['먼저 할 일',urgent,0],['전체 거래',data.rows.length,1],['재접촉',follow,3]]){
    let b=button(s,'counter',()=>i?go(i):$('top-deal').scrollIntoView({block:'center'}));
    let nEl=el('strong','',String(n));nEl.append(el('span','','건'));b.append(nEl);strip.append(b);
  }
  view.append(strip);cards(data.home,'home');view.append(button('업체 · 품목 전체 보기 →','link',()=>go(1)));
  if(data.source)view.append(el('p','note',data.source.replace('각 거래를 누르면','상세 보기를 누르면')));
}
function cards(groups,mode){
  groups.forEach(([heading,items],i)=>{
    const first=mode==='home'&&i===0;
    if(!first)view.append(el('h2','',heading));
    let grid=el('div','grid');
    for(let [text,ids] of items){
      const c=el('section',first?'card banner':'card');
      if(first)c.id='top-deal';
      let lines=text.split('\n');
      if(lines.length>1){
        let h=el('h3');const s=lines.shift(),n=s.match(/^\d{2}\s/);
        if(n)h.append(el('span','num',n[0].trim()));
        h.append(s.slice(n?n[0].length:0));c.append(h);
        c.append(el('p','text',lines.join('\n\n')));
      }else{
        const parts=text.split('　');
        if(mode==='home'&&parts.length>=3)c.append(el('span','pill',parts.shift()));
        if(parts.length>=2)c.append(el('h3','',parts.shift()));
        c.append(el('p','text',parts.join('　')));
      }
      let actions=el('div','actions');
      for(const id of ids){
        let deal=data.rows.find(r=>r[0]===id);if(!deal)continue;
        let label=ids.length>1?deal[2]:'상세 · 근거 메일 '+deal[6].length+'건';
        actions.append(button(label+'  ›','link',()=>openDeal(deal,data.date)));
      }
      if(actions.childElementCount)c.append(actions);grid.append(c);
    }
    view.append(grid);
  });
}
function openDeal(row,day){
  const [id,cat,name,sub,story,act,refs]=row;
  let box=$('body'),next=el('div','next');
  next.append(el('b','','다음 행동'),act);
  const d=el('details');
  d.open=true;
  d.append(el('summary','','근거 메일 '+refs.length+'건'),el('small','guide','제목을 누르면 메일 본문이 열립니다.'));
  for(const [i,mail] of refs.entries()){
    let t=button('','mail readlink',()=>{mailList=refs;showMail(i)});
    t.setAttribute('aria-haspopup','dialog');
    t.append(el('small','',mail.slice(0,16)),el('span','',mail.slice(16).trim()));
    d.append(t);
  }
  box.replaceChildren(el('div','muted',day+' · '+cat),el('h2','',name),el('p','',sub),next,el('h3','','교신 경과와 판단'),el('p','',story),d);
  sheet.showModal();sheet.scrollTop=0;
}
function clearMail(){reading++;mailList=[];mailBody.replaceChildren();$('position').textContent='근거 메일'}
reader.onclose=()=>{if(!reader.open)clearMail()};
$('mailback').onclick=()=>reader.close();
$('prev').onclick=()=>showMail(mailIndex-1);
$('next').onclick=()=>showMail(mailIndex+1);
async function showMail(i){
  if(!privateKey||i<0||i>=mailList.length)return;
  const job=++reading,token=session,ref=mailList[i],at=data.mail?.refs?.[ref];
  mailIndex=i;
  $('position').textContent='메일 '+(i+1)+' / '+mailList.length;
  $('prev').disabled=i===0;$('next').disabled=i===mailList.length-1;
  mailBody.replaceChildren(el('p','muted','메일을 불러오는 중입니다…'));
  if(!reader.open)reader.showModal();
  reader.scrollTop=0;
  const ready=()=>reader.open&&token===session&&job===reading&&privateKey;
  try{
    if(!at)throw Error('missing');
    const sealed=await download(data.mail.packs[at[0]]);
    if(!ready())return;
    const batch=await vault.read(privateKey,sealed);
    if(!ready())return;
    const [id,messages]=batch[at[1]];
    if(id!==ref||!messages.length)throw Error('mismatch');
    mailBody.replaceChildren(el('div','caption',ref.slice(0,16)+' · 한국 시간'));
    const groups=[];
    for(const [title,from,to,cc,text] of messages){
      const found=groups.find(x=>x.from===from&&x.title===title&&x.text===text);
      const item=found||{title,from,recipients:new Set(),copies:new Set(),text};
      if(!found)groups.push(item);
      if(to)item.recipients.add(to);
      if(cc)item.copies.add(cc);
    }
    for(const [j,x] of groups.entries()){
      if(groups.length>1)mailBody.append(el('div','pill','같은 시각에 도착한 메일 '+(j+1)));
      mailBody.append(el('h2','mailtitle',x.title||ref.slice(16).trim()));
      const dl=el('dl','addresses');
      for(const [label,text] of [['보낸 사람',x.from],['받는 사람',[...x.recipients].join(' · ')],['참조',[...x.copies].join(' · ')]]){
        if(text)dl.append(el('dt','',label),el('dd','',text));
      }
      mailBody.append(dl,el('div','mailtext',x.text));
    }
    mailBody.append(el('p','note','본문만 표시합니다. 첨부파일과 이미지는 포함되지 않으며 외부 링크와 일부 민감한 번호는 가렸습니다.'),button('‹ 거래 상세로 돌아가기','link',()=>reader.close()));
    reader.scrollTop=0;
  }catch(e){
    if(!ready())return;
    mailBody.replaceChildren(el('h2','mailtitle',ref.slice(16).trim()),el('p','',at?'메일을 열지 못했습니다. 연결 상태를 확인해 주세요.':'이전 버전입니다. 창을 닫고 새로고침해 주세요.'));
    if(at)mailBody.append(button('다시 열기','link',()=>showMail(i)));
  }
}
function list(report){
  if(report!==data){
    view.replaceChildren(button('‹ 지난 기록으로','link',()=>go(4)),el('h2','',date(report.date)),el('p','muted','당시 검토 기준입니다. 최근 진행 상황은 오늘 탭에서 확인하세요.'));
  }else title('업체·품목별 거래');
  const controls=el('div','filter'),q=el('input'),sel=el('select'),result=el('div','result'),grid=el('div','grid');
  q.type='search';q.placeholder='업체, 품목, 담당자, 주문번호 검색';q.setAttribute('aria-label',q.placeholder);
  sel.setAttribute('aria-label','분류 선택');sel.add(new Option('전체 분류',''));
  [...new Set(report.rows.map(r=>r[1]))].forEach(k=>sel.add(new Option(k,k)));
  controls.append(q,sel);view.append(controls,result,grid);
  function render(){
    grid.replaceChildren();const words=q.value.trim().toLowerCase().split(/\s+/);
    let items=report.rows.filter(r=>(!sel.value||r[1]===sel.value)&&words.every(w=>r.slice(1).join(' ').toLowerCase().includes(w)));
    result.textContent=items.length?'검토 항목 '+items.length+'건':'일치하는 항목이 없습니다. 검색어나 분류를 바꿔 보세요.';
    for(const row of items){
      const b=button('','item',()=>openDeal(row,report.date));b.append(el('span','pill',row[1]),el('h3','',row[2]),el('p','',row[3]),el('small','','근거 '+row[6].length+'건 · 다음 행동 보기  ›'));grid.append(b);
    }
  }
  q.oninput=sel.onchange=render;render();
}
function archive(){
  title('지난 기록','날짜를 누르면 그날의 거래와 근거 메일을 볼 수 있습니다.');
  for(const [day,n,file] of data.archive){
    let b=button(date(day),'line',async()=>{
      const token=session;b.disabled=true;status('기록을 여는 중…');
      try{
        const enc=await download(file);const r=await vault.read(privateKey,enc);
        if(token!==session||current!==4)return;
        if(r.date!==day||r.rows.length!==n)throw Error('mismatch');
        status();list(r);scrollTo(0,0);
      }catch(e){if(token===session&&current===4)status('기록을 가져오지 못했습니다. 다시 눌러주세요.')}
      finally{b.disabled=false}
    });
    b.append(el('span','',n+'건  ›'));view.append(b);
  }
}
resume();
})();
