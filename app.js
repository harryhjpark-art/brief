'use strict';
(() => {
const $=id=>document.getElementById(id);
const view=$('view'),sheet=$('sheet'),password=$('secret');
let data,privateKey,last=0,session=0,current=0;
const remember=$('remember'),deviceName='sc-brief-access-v1';
let deviceId='',boxId='';
const reader=$('reader'),mailBody=$('mailbody');
let reading=0,mailList=[],mailIndex=0;
const labels=['오늘','거래 찾기','주간','재접촉','지난 기록','고객사','내 업체 관리'];
const branches={s:'SNC',p:'PENPET',c:'CHEMIC'};
let company='s',jobNo=0;
function route(){
  const hash=window.location?.hash?.toLowerCase();
  const dest=Object.keys(branches).find(co=>hash==='#'+branches[co].toLowerCase());
  if(hash==='#my'||hash==='#sales')go(6,hash==='#sales');else if(dest||hash==='#customers'){company=dest||'s';go(5)}else go(0);
}
window.addEventListener('hashchange',()=>{if(privateKey){reader.close();sheet.close();route()}});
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
  if(!/^(feed|clients-[a-f0-9]{20}|[hm]-[a-f0-9]{20}|clients(?:-[spc]-\d{1,2})?)\.json$/.test(file))throw Error('path');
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
  $('entrance').hidden=true;$('app').hidden=false;route();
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
    data=next;go(current>=5?current:0,window.location?.hash==='#sales');if(current<5)status('확인 완료 · '+data.date+' '+data.time+' 기준');
  }catch(e){if(token===session)status('새 자료를 받지 못해 이전 리포트를 유지했습니다. 잠시 후 다시 시도하세요.')}
  finally{$('reload').disabled=false}
};
function go(i,sales=false){
  current=i;view.replaceChildren();status();scrollTo(0,0);
  const hash=i===6?(sales?'#sales':'#my'):i===5?'#'+branches[company].toLowerCase():'';
  try{if(window.location.hash!==hash)window.history.replaceState(null,'',window.location.pathname+window.location.search+hash)}catch{}
  view.className=i===5?'directory':i===6?'directory mineView':'';
  $('nav').replaceChildren(...[6,0,5,1,2,3,4].map(j=>{
    let b=button(labels[j],'',()=>go(j));if(j===i)b.setAttribute('aria-current','page');return b;
  }));
  if(i===0)today();
  if(i===1)list(data);
  if(i===2){title('주간 실행 계획',data.period);cards(data.week,'week')}
  if(i===3){title('다시 연락할 곳','교신 중단, 판촉 후 정체, 실주와 만료를 구분했습니다.');cards(data.back,'back')}
  if(i===4)archive();
  if(i===5)directory(company);
  if(i===6)myAccounts(sales);
  const nav=$('nav'),active=nav.querySelector?.('[aria-current=page]');
  if(active){
    if(active.offsetLeft<nav.scrollLeft)nav.scrollLeft=active.offsetLeft;
    else if(active.offsetLeft+active.offsetWidth>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=active.offsetLeft+active.offsetWidth-nav.clientWidth;
  }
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
  for(const [s,n,i] of [['먼저 할 일',urgent,0],['검토 항목',data.rows.length,1],['재접촉',follow,3]]){
    let b=button(s,'counter',()=>i?go(i):$('top-deal').scrollIntoView({block:'center'}));
    let nEl=el('strong','',String(n));nEl.append(el('span','','건'));b.append(nEl);strip.append(b);
  }
  view.append(strip);cards(data.home,'home');view.append(button('업체 · 품목 전체 보기 →','link',()=>go(1)));
  if(data.source)view.append(el('p','note',data.source.replace('각 거래를 누르면','상세 보기를 누르면')));
}
function explanation(root,reason,action){
  for(const [title,value,style] of [['확인하는 이유',reason,'why'],['다음 행동',action,'how']]){
    if(!value)continue;
    const box=el('div','decision '+style);
    box.append(el('strong','',title),el('p','',value));root.append(box);
  }
}
function cards(groups,mode){
  let jump,sections=[];
  if(mode==='home'&&groups.length>2){
    jump=el('select','jumpTo');
    jump.setAttribute('aria-label','업무별 바로가기');
    jump.add(new Option('업무별 바로가기 · 전체 '+groups.length+'개 구역',''));
    jump.onchange=()=>{
      if(jump.value==='')return;
      sections[+jump.value]?.scrollIntoView?.({block:'start'});
      jump.value='';
    };
    view.append(jump);
  }
  groups.forEach(([heading,items],i)=>{
    const first=mode==='home'&&i===0;
    const section=el('h2','jumpTarget',heading);
    if(!first)view.append(section);
    let grid=el('div','grid');
    if(jump){
      sections.push(first?grid:section);
      jump.add(new Option(heading+' · '+items.length+'건',String(i)));
    }
    for(let [text,ids] of items){
      const c=el('section',first?'card banner':'card');
      if(first)c.id='top-deal';
      let lines=text.split('\n');
      const detail=mode==='home'&&text.match(/^([\s\S]+?)[\n　]확인하는 이유　([\s\S]+?)　다음 행동　([\s\S]+)$/);
      if(detail){
        const h=el('h3'),num=detail[1].match(/^\d{2}\s/);
        if(num)h.append(el('span','num',num[0].trim()));
        h.append(detail[1].slice(num?num[0].length:0));c.append(h);
        const ref=ids.length===1&&data.rows.find(r=>r[0]===ids[0])?.[6]?.[0];
        if(ref)c.append(el('div','lastProof','최근 근거 메일 · '+ref.slice(0,16)));
        explanation(c,detail[2],detail[3]);
      }else if(lines.length>1){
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
  $('sheetlabel').textContent='거래 상세';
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
  if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
}
function clearMail(){reading++;mailList=[];mailBody.replaceChildren();$('position').textContent='근거 메일'}
reader.onclose=()=>{if(!reader.open)clearMail()};
$('mailback').onclick=()=>reader.close();
$('prev').onclick=()=>showMail(mailIndex-1);
$('next').onclick=()=>showMail(mailIndex+1);
async function showMail(i){
  if(!privateKey||i<0||i>=mailList.length)return;
  const job=++reading,token=session,item=mailList[i],custom=Array.isArray(item);
  const ref=custom?item[0]+item[2]:item,at=custom?[item[3],item[4]]:data.mail?.refs?.[ref];
  mailIndex=i;
  $('position').textContent='메일 '+(i+1)+' / '+mailList.length;
  $('prev').disabled=i===0;$('next').disabled=i===mailList.length-1;
  mailBody.replaceChildren(el('p','muted','메일을 불러오는 중입니다…'));
  if(!reader.open)reader.showModal();
  reader.scrollTop=0;
  const ready=()=>reader.open&&token===session&&job===reading&&privateKey;
  try{
    if(!at)throw Error('missing');
    const sealed=await download(custom?'clients-'+at[0]+'.json':data.mail.packs[at[0]]);
    if(!ready())return;
    const batch=await vault.read(privateKey,sealed);
    if(!ready())return;
    let messages;
    if(custom){
      const [id,entry]=batch[1][at[1]];
      if(id!==item[5])throw Error('mismatch');
      messages=[[...entry.slice(0,4),item[12]?'원본에 텍스트 본문이 없고 PDF가 첨부돼 있습니다. PDF 내용은 이 메일의 Outlook 원본에서 확인하세요.':entry[4].map(line=>batch[0][line]).join('\n')]];
    }else{
      const [id,entries]=batch[at[1]];
      if(id!==ref||!entries.length)throw Error('mismatch');
      messages=entries;
    }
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
    mailBody.append(el('p','note','본문만 표시합니다. 첨부파일과 이미지는 포함되지 않으며 외부 링크와 일부 민감한 번호는 가렸습니다.'),button(custom?'‹ 메일 목록으로':'‹ 거래 상세로 돌아가기','link',()=>reader.close()));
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
const stateNames=['후속 확인','주문 중단','교신 중단','핵심 반복','반복 발주','제안 미회신','논의 중','신규 접촉','과거 주문 단서'];
const sortNames=['색상 우선순위','고객사','나라','주요 품목','담당자','영업 교신일','마지막 발주','주문 수'];
const sortText=new Intl.Collator('ko',{numeric:true,sensitivity:'base'});
const unique=items=>[...new Set(items.filter(Boolean))].sort(sortText.compare);
const shortDate=d=>d?.slice(0,10)||'미확인';
const person=r=>r.a[0]||(r.p.length?'이전 '+r.p[0]:'미확인');
const tag=n=>el('span','ctag s'+n,stateNames[n]);
const stamp=r=>r.t?shortDate(r.t):r.g[0]?'경유 '+shortDate(r.g[0][0]):'미확인';
function chipset(r){
 const e=el('div','badges');for(const n of r.s)e.append(tag(n));return e;
}
function selection(label,values,first){
 const s=el('select');s.setAttribute('aria-label',label);
 if(first)s.add(new Option(first,''));
 for(const v of values)s.add(new Option(Array.isArray(v)?v[1]:v,Array.isArray(v)?v[0]:v));
 return s;
}
async function directory(co){
 const turn=++jobNo,token=session,bag=data;
 const active=()=>turn===jobNo&&token===session&&current===5&&bag===data&&co===company;
 const cap=el('div','caption','암호화된 고객 목록을 확인하고 있습니다.');
 const tabs=el('div','businesses'),panel=el('div','directoryBody');
 const head=el('div','dirTitle');head.append(el('h1','','고객사'),cap);view.append(head,tabs,el('p','cScope',co==='p'?'품목별 판매와 재무·운영을 따로 확인하세요.':'최근 교신일은 영업 대화 기준입니다. 고객사를 누르면 서류·결제 등 연결된 메일도 볼 수 있습니다.'),panel);
 try{
  const read=async file=>{const pack=await download(file);if(!active())throw Error();return vault.read(privateKey,pack)};
  const meta=bag.directory||await read('clients.json');
  if(!active())return;
  bag.directory=meta;
  cap.textContent=meta.date+' 집계 · 한국 시간';
  for(const [key,name] of Object.entries(branches)){
   const tab=button(name,'bizTab',()=>{company=key;go(5)});
   tab.setAttribute('aria-pressed',String(co===key));
   tab.append(el('span','',key==='p'?'팔로업':meta.groups[key][0].toLocaleString('ko')));tabs.append(tab);
  }
  const [count,np]=meta.groups[co];
  if(!Number.isInteger(np)||np<1||np>99)throw Error();
  panel.append(el('p','muted',branches[co]+' 목록을 여는 중입니다…'));
  if(!bag.clients)bag.clients={};
  if(!bag.clients[co]){
   const parts=await Promise.all(Array.from({length:np},(_,i)=>read('clients-'+co+'-'+i+'.json')));
   if(!active())return;
   const rows=parts.flatMap(p=>{if(p.co!==co||p.ver!==meta.ver||!Array.isArray(p.rows))throw Error();return p.rows});
   if(rows.length!==count)throw Error();bag.clients[co]=rows;
  }
  panel.replaceChildren();if(co==='p'&&meta.follow)await followPanel(panel,bag.clients[co],meta,active);else drawDirectory(panel,co,bag.clients[co],meta);
 }catch(e){
  if(!active())return;
  bag.directory=bag.clients=null;cap.textContent='고객 목록 연결 확인 필요';
  panel.replaceChildren(el('p','muted','목록을 가져오지 못했습니다. 업데이트 중일 수 있습니다. 잠시 후 다시 열어 주세요.'),button('다시 열기','link',()=>go(5)));
 }
}
function drawDirectory(panel,co,rows,meta){
 const filters=el('div','cFilters'),q=el('input','cSearch');
 q.type='search';q.placeholder='고객사, 품목, 제조사, 주문번호 검색';q.setAttribute('aria-label',q.placeholder);
 const item=selection('품목',unique(rows.flatMap(x=>x.i)),'품목 전체');
 const region=selection('나라',unique(rows.map(x=>x.c)),'나라 전체');
 const sales=selection('영업 담당',unique(rows.flatMap(x=>[...x.a,...x.p])).map(s=>[s,(['Aiden','Isla','Soobin','Han','Vera'].includes(s)?'이전 ':'')+s]),'담당 전체');
 const types=selection('거래 근거',['실적표','양방향','제안만','수신만','이전 담당 이력'],'거래 전체');
 const statusFilter=selection('색상별 상태',stateNames.map((name,i)=>[String(i),name+' '+rows.filter(r=>r.s.includes(i)).length]),'색상 전체');
 const order=selection('정렬 기준',sortNames.map((s,i)=>[String(i),s]));
 let desc=false,page=0;
 const count=el('strong',''),cardList=el('div','ctable'),pagination=el('div','cPages');
 const sortbar=el('div','sortbar'),flip=button('오름차순','cFlip',()=>{desc=!desc;refresh()});
 const all=[item,region,sales,statusFilter,types],reset=button('초기화','resetList',()=>{[...all,q].forEach(x=>x.value='');order.value='0';desc=false;refresh()});
 const quick=el('div','quick'),buttons=[];
 const facets=[[0,'후속 확인'],[1,'주문 중단'],[2,'교신 중단'],[3,'핵심 반복'],[4,'반복 발주'],[5,'제안 미회신']];
 for(const [code,label] of facets){
  const b=button(label,'quickbtn s'+code,()=>{statusFilter.value=statusFilter.value===String(code)?'':String(code);refresh()});
  b.append(el('strong','',String(rows.filter(r=>r.s.includes(code)).length)));
  quick.append(b);buttons.push([code,b]);
 }
 const help=el('details','cHelp');
 help.append(el('summary','','분류 기준과 읽은 메일 범위'));
 const sum=i=>Object.values(meta.src).reduce((a,r)=>a+r[i],0).toLocaleString('ko');
 help.append(el('p','', 'Outlook 항목 '+sum(0)+'개 중 메일은 '+sum(4)+'통입니다. 이 중 텍스트가 없는 '+sum(5)+'통은 제목과 송수신 정보를 검토했습니다. 중복을 제외한 메일은 '+meta.uniqueMail.toLocaleString('ko')+'통입니다. 자동 알림과 내부 업무는 고객사 교신에서 제외합니다.'));
 for(const [n,name] of Object.entries({common:'공용 데이터',sncc:'SNC',penpet:'PENPET',chemic:'CHEMIC'})){
  const [num,empty,lo,hi]=meta.src[n];
  help.append(el('p','',name+' · '+num.toLocaleString('ko')+'개 · '+lo.slice(0,10)+' ~ '+hi.slice(0,10)));
 }
 help.append(el('p','','주소와 교신 상대를 기준으로 구분했습니다. 판매처, 중개 창구, 잠재 고객을 포함합니다. 제안만 보낸 곳도 포함되며 회사명·국가는 메일의 표기나 도메인에 따라 달라질 수 있습니다.'),
  el('p','','후속 확인이 최우선입니다. 일간 검토 건과 최근 3~60일 내 요청 후 같은 품목의 회신을 찾지 못한 후보입니다. 다른 제목의 답장과 유선 대응은 확인이 필요합니다.'),
  el('p','','주문 중단은 확인된 마지막 발주 후 120일 이상, 교신 중단은 최근 교신 후 90일 이상입니다. 일방 제안은 발송 14일 후 제안 미회신으로 구분합니다. 여러 상태가 겹치면 각 색상에서 조회할 수 있습니다.'),
  el('p','','최근 1년 중 서로 다른 날짜에 두 번 이상 발주하고 마지막 발주가 120일 미만이면 반복 발주입니다. 발주일이 3일 이상이고 주문 식별자가 5건 이상이면 핵심 반복으로 표시합니다.'),
  el('p','','주문 수는 실적표에서 같은 발주번호를 묶고 번호가 없으면 수출코드 등을 사용합니다. 메일의 주문 단서는 별도로 표기합니다. 담당자는 직접 송수신 이력과 실적표 기준입니다. 이전 담당은 상세에 함께 표시합니다.'));
 filters.append(q,item,region,sales,statusFilter,types);
 sortbar.append(count,reset,order,flip);
 panel.append(quick,filters,sortbar,cardList,pagination,help);
 const index=new Map(rows.map(r=>[r,[r.n,r.c,...r.i,...r.a,...r.p,r.x,r.y,...r.e.map(x=>x[2]),...r.o.map(o=>[o[1],o[2],o[3],o[4],o[5],o[6][0]].join(' '))].join(' ').normalize('NFKC').toLowerCase()]));
 const sortKey=(r,k)=>[r.s[0],r.n,r.c,r.i[0],r.a[0]||r.p[0],r.t||r.g[0]?.[0],r.d,r.q][k];
 const columns=[['고객사 · 나라',1],['주요 품목',3],['담당',4],['상태 · 영업 논의',0],['영업 교신일',5]];
 function choose(i){desc=+order.value===i?!desc:i>=5;order.value=String(i);refresh()}
 function refresh(keep=false){
  if(!keep)page=0;
  const words=q.value.trim().normalize('NFKC').toLowerCase().split(/\s+/);
  const result=rows.filter(r=>(!item.value||r.i.includes(item.value))&&(!region.value||r.c===region.value)&&(!sales.value||[...r.a,...r.p].includes(sales.value))&&(!statusFilter.value||r.s.includes(+statusFilter.value))&&(!types.value||(types.value==='이전 담당 이력'?r.p.length:r.z===types.value))&&words.every(w=>index.get(r).includes(w)));
  const i=Number(order.value),dir=desc?-1:1;
  result.sort((a,b)=>{
   let x=sortKey(a,i),y=sortKey(b,i);
   if(x==null||x===''||x==='미확인')x=null;
   if(y==null||y===''||y==='미확인')y=null;
   if((x===null)!==(y===null))return x===null?1:-1;
   return dir*(typeof x==='number'?x-y:sortText.compare(x||'',y||''))||(i===0?b.t.localeCompare(a.t):0)||sortText.compare(a.n,b.n);
  });
  for(const [code,b] of buttons)b.setAttribute('aria-pressed',String(statusFilter.value===String(code)));
  flip.textContent=(i===5||i===6)?(desc?'최신순':'과거순'):(desc?'내림차순':'오름차순');
  count.textContent=result.length.toLocaleString('ko')+' / '+rows.length.toLocaleString('ko')+'곳';
  const heads=el('div','cHeader');
  for(const [s,j] of columns)heads.append(button(s+(i===j?(desc?' ↓':' ↑'):''),'',()=>choose(j)));
  cardList.replaceChildren(heads);pagination.replaceChildren();
  const per=36,lastPage=Math.ceil(result.length/per)-1;
  for(const row of result.slice(page*per,(page+1)*per))cardList.append(clientCard(co,row,meta));
  if(!result.length)cardList.append(el('p','cEmpty','조건에 맞는 고객사가 없습니다. 필터를 초기화해 보세요.'));
  if(lastPage>0){
   const change=p=>{page=p;refresh(true);sortbar.scrollIntoView({block:'start'})};
   const back=button('‹ 이전','cFlip',()=>change(page-1)),next=button('다음 ›','cFlip',()=>change(page+1));
   back.disabled=!page;next.disabled=page===lastPage;
   pagination.append(back,el('b','',String(page+1)+' / '+(lastPage+1)),next);
  }
 }
 q.oninput=()=>refresh();for(const s of all)s.onchange=()=>refresh();
 order.onchange=()=>{desc=+order.value>=5;refresh()};refresh();
}
function clientCard(co,r,meta){
 const b=button('','crow s'+r.s[0],()=>clientDetail(co,r,meta));
 b.setAttribute('aria-haspopup','dialog');
 const id=el('span','cName'),it=el('span','cItem'),rep=el('span','cSales'),note=el('span','cIssue'),dt=el('span','cWhen');
 id.append(el('b','',r.n),el('small','',r.c+(r.b.includes('추정')?' 추정':'')+' · '+r.z));
 it.append(r.i.slice(0,3).join(' · ')||'품목 미확인');
 if(r.i.length>3)it.append(el('small','',' 외 '+(r.i.length-3)+'개'));
 rep.append(person(r)+(r.a.length>1?' 외 '+(r.a.length-1):''));
 note.append(chipset(r),el('span','',r.x));
 dt.append(stamp(r),el('small','',r.total?'메일 '+nf(r.total)+'통 ›':'상세 ›'));
 b.append(id,it,rep,note,dt);return b;
}

function clientDetail(co,r,meta){
 const box=$('body'),info=el('dl','cInfo'),next=el('div','next');
 $('sheetlabel').textContent=branches[co]+' · 고객사 상세';
 const field=(name,value)=>info.append(el('dt','',name),el('dd','',value));
 field('나라',r.c+(r.b?' · '+r.b:''));
 field('주요 품목',r.i.join(' · ')||'미확인');
 field('영업 담당',r.a.length?r.a.join(' · ')+' ('+r.r+')':r.p.length?'인수 담당 미확인':'미확인');
 if(r.p.length)field('이전 담당',r.p.join(' · '));
 field('최근 수신',r.u||'직접 수신 미확인');
 field('최근 발신',r.v||'직접 발신 미확인');
 field('영업 교신',r.m?shortDate(r.f)+'부터 '+r.m.toLocaleString('ko')+'건':'직접 영업 교신 미확인');
 if(r.g.length)field('중개 교신',r.g[0][0]+' · '+r.g[0][1]);
 field('최근 발주',r.d||'발주일 미확인');
 if(r.h)field('주문 관련 메일',r.h+' · 발주일과 별도');
 next.append(el('b','','다음 행동'),r.y);
 box.replaceChildren(chipset(r),el('h2','',r.n),el('div','cWhy',r.w),el('p','cLead',r.x),next,info);
 if(co==='p'&&r.idx)box.replaceChildren(el('h2','',r.n+' · 주문과 교신'));
 const archiveBox=el('div');box.append(archiveBox);
 if(r.idx)lettersSection(archiveBox,r);
 const deals=(meta.doc===data.date?r.l:[]).map(id=>data.rows.find(z=>z[0]===id)).filter(Boolean);
 if(deals.length){
  box.append(el('h3','','일간 보고서 · 근거 메일'));
  for(const deal of deals){
   const open=button(deal[2]+' ›','cDeal',()=>{
    openDeal(deal,data.date);
    const back=button('‹ '+r.n+' 상세','link',()=>clientDetail(co,r,meta));
    $('body').prepend(back);
   });box.append(open);
  }
 }
 box.append(el('h3','','주문 품목과 제조사'));
 if(r.o.length){
  box.append(el('p','muted','실적표 '+r.o[0][11]+' 기준 · 주문 식별 '+r.q+'건 · 품목 기록 '+r.o.length+'행'));
  const group=new Map();
  for(const ord of r.o){
   const id=JSON.stringify([ord[3],ord[4],ord[5],ord[6][0]||'',ord[6][1]||0]);
   if(!group.has(id))group.set(id,[]);group.get(id).push(ord);
  }
  let j=0;
  for(const set of group.values()){
   const [d,code,po,it,grade,supplier,maker]=set[0],details=el('details','orders'),summary=el('summary');
   details.open=j++===0;
   summary.append(el('b','',it+(grade&&grade!==it?' · '+grade:'')),el('span','orderCount',set.length+'행'));
   const gradeText=maker[1]===2?'제조사 '+maker[0]:maker[1]===1?'제조사 후보 '+maker[0]:'제조사 미확인';
   summary.append(el('span','makerLine',gradeText+' · 구매처 '+(supplier||'미확인')));
   details.append(summary);
   if(maker.length)details.append(el('div','cProof',maker[1]===2?'주문 식별자와 제조사 명시 메일 일치':'같은 거래처·품목의 인접 시기 메일에서 확인한 후보입니다. 해당 주문의 제조사는 확인이 필요합니다.'));
   for(const [day,no,p,sku,gr,sup,m,country,ton,yr,line] of set){
    const item=el('div','cOrder');
    item.append(el('b','',day||'발주일 미기재'),el('span','',[(country?'도착국 '+country:''),ton?ton+' MT':''].filter(Boolean).join(' · ')));
    item.append(el('div','',[no,p&&no!=='PO '+p?'PO '+p:''].filter(Boolean).join(' · ')),el('small','',branches[co]+' '+yr+' 실적표 '+line+'행'));
    if(m.length)item.append(el('small','',m[2]+' · '+m[3]));
    details.append(item);
   }
   box.append(details);
  }
  box.append(el('p','muted','구매처에는 중개사도 포함됩니다. 제조사 표시는 메일의 명시 문구와 실적표를 대조한 결과입니다. 제조사 후보는 확정 전 원본 발주서나 성적서로 다시 확인하세요.'));
 }else box.append(el('p','muted','실적표에서 연결된 주문이 없습니다. 메일에 언급된 제품은 발주로 집계하지 않았습니다.'));
 function evidence(list,name,indirect=false){
  if(!list.length)return;
  box.append(el('h3','',name));
  for(const [at,side,sub,who] of list){
   const matched=Object.keys(data.mail?.refs||{}).filter(ref=>ref.slice(0,16)===at&&ref.slice(16).trim().replace(/^(?:(?:re|aw|fw|fwd):\s*)+/i,'')===sub);
   const a=matched.length===1?button('','mail readlink',()=>{mailList=matched;showMail(0)}):el('div','mail');
   a.append(el('small','',at+' · '+(indirect?side:(side?'발신':'수신')+(who?.length?' · '+who.join(' / '):''))+(matched.length===1?' · 본문 보기 ›':'')),el('span','',sub));box.append(a);
  }
 }
 if(!r.idx){evidence(r.e,'주요 영업 교신');evidence(r.g,'중개사를 통한 영업 교신',true)}
 box.append(el('p','note','회사 주소와 중개 주문으로 연결한 메일입니다. 다른 계정·전화로 협의한 내용은 별도 확인하세요.'),button('‹ 고객사 목록으로','link',()=>sheet.close()));
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;
}
const nf=v=>v.toLocaleString('ko-KR');
function searchBox(label){
 const x=el('input','corSearch');x.type='search';x.placeholder=label;x.setAttribute('aria-label',label);return x;
}
function getPack(name){
 const bag=data,cache=bag.trails??=new Map();
 if(!cache.has(name)){
  const p=download('clients-'+name+'.json').then(blob=>{
   if(!privateKey||bag!==data)throw Error();
   return vault.read(privateKey,blob);
  });
  cache.set(name,p);p.catch(()=>cache.delete(name));
 }
 return cache.get(name);
}
async function getLetters(row){
 if(!row.idx)return [];
 const a=(await Promise.all(row.idx.map(async ([name,i])=>(await getPack(name))[i]))).flat();
 if(a.length!==row.total||a.some(m=>!Array.isArray(m)||m.length<9))throw Error();
 return a;
}
function mailEntry(m,items,index,brief=false){
 const a=button('','corEntry',()=>{mailList=items;showMail(index)});
 const when=el('div','corDate');
 when.append(el('time','',m[0]),el('b',m[1]?'out':'in',m[1]?'발신':'수신'),el('span','',m[6]?m[6]+' 경유':m[11]||m[7]));
 a.append(when);
 if(m[10])a.append(el('span','corNote',m[10]));
 if(m[12])a.append(el('span','pSub','본문 없음 · PDF 첨부'));
 a.append(el('span','corSubject',m[2]+'  ›'));
 return a;
}
function letterList(root,mails,size=12){
 const list=el('div','letters');root.append(list);
 let cursor=0;
 const more=button('','corMore',add);
 function add(){
  more.remove();const end=Math.min(cursor+size,mails.length);
  for(;cursor<end;cursor++)list.append(mailEntry(mails[cursor],mails,cursor));
  if(cursor<mails.length){more.textContent='다음 '+Math.min(size,mails.length-cursor)+'통 보기 · '+nf(cursor)+' / '+nf(mails.length);list.append(more)}
 }
 add();
}
const normalized=s=>String(s).toLowerCase().replace(/[\s.\-_]+/g,'');
function matches(m,q){
 return !q||normalized([m[0],m[2],m[6],m[7],m[9]?.join(' '),m[10],m[11]].join(' ')).includes(q);
}
async function lettersSection(root,r){
 const box=el('section','correspondence'),msg=el('div','muted','메일 목록을 불러오는 중…');
 root.append(box);box.append(el('h3','','연결 메일 전체 · '+nf(r.total)+'통'),msg);
 if(!r.total){msg.textContent='이 거래처는 실적표만 확인되고 연결된 교신은 없습니다.';return}
 try{
  const mails=await getLetters(r);
  if(!box.isConnected)return;
  const bar=el('div','corBar'),q=searchBox('메일 제목 · 상대방 · 날짜 검색'),list=el('div');
  const side=selection('방향',[['in','수신'],['out','발신'],['sales','영업 분류'],['via','중개사 경유']],'모든 메일');
  const order=selection('메일 순서',['최신순','과거순']);
  bar.append(q,side,order);box.append(bar,list);
  function draw(){
   const word=normalized(q.value),all=mails.filter(m=>matches(m,word)&&(!side.value||({in:!m[1],out:m[1],sales:m[8],via:m[6]})[side.value]));
   if(order.selectedIndex===1)all.reverse();
   msg.textContent=nf(all.length)+'통 · 제목을 누르면 본문이 열립니다.';
   list.replaceChildren();letterList(list,all,6);
  }
  q.oninput=side.onchange=order.onchange=draw;draw();
 }catch{
  msg.textContent='목록을 불러오지 못했습니다. ';
  msg.append(button('다시 연결','link',()=>{box.remove();lettersSection(root,r)}));
 }
}
async function followPanel(panel,rows,meta,active){
 const progress=el('p','muted','품목·재무·운영 교신을 불러오는 중입니다…');panel.append(progress);
 const loaded=await Promise.all(rows.map(getLetters));
 if(!active())return;
 const all=new Map(),units=new Map();
 for(const [i,row] of rows.entries()){
  for(const m of loaded[i]){
   all.set(m[5],m);if(!units.has(m[5]))units.set(m[5],new Set());
   units.get(m[5]).add(row.unit);
   if(m[9].includes('0r-BPA')&&/r[- ]?BPA/i.test(m[2]))units.get(m[5]).add(1);
  }
 }
 const timeline=[...all.values()].sort((a,b)=>b[0].localeCompare(a[0]));
 let mode=0,unit=-1,sort=0,focus=false;
 const modebar=el('div','topicBar'),parties=el('div','partyBar');
 const tools=el('div','corBar'),q=searchBox('품목 · 거래처 · 담당 · 주문번호 · 날짜');
 const order=selection('이력 정렬',['최신순','과거순','이름순']);
 const allBtn=button('확인할 일만','focusOnly',()=>{focus=!focus;draw()});
 const work=el('div','topicList'),counts=el('div','corCount'),opening=el('div','pHeader'),guide=el('p','scopeNote');
 const kinds=['품목별 판매','재무','회사 운영','모든 메일'];
 const extra=rows.filter(r=>[1,2].includes(r.unit)).sort((a,b)=>a.unit-b.unit);
 const core=rows.find(r=>r.unit===0);
 const heading=el('div');
 heading.append(el('h2','','PENPET 팔로업'),el('p','muted','Outlook · '+nf(timeline.length)+'통'+(timeline.length?' · '+timeline.at(-1)[0].slice(0,10)+' ~ '+timeline[0][0].slice(0,10):'')));
 opening.append(heading);
 if(core)opening.append(button('주문 · 제조사','corLink',()=>clientDetail('p',core,meta)));
 const badge=(txt,target)=>button(txt,'pChoice',()=>{unit=target;mode=0;q.value='';focus=false;draw()});
 parties.append(badge('전체',-1));
 for(const r of extra)parties.append(badge(r.n,r.unit));
 for(const [i,n] of kinds.entries()){
  const a=button(n,'pChoice',()=>{mode=i;unit=-1;focus=false;q.value='';draw()});modebar.append(a);
 }
 tools.append(q,order,allBtn);panel.replaceChildren(opening,modebar,parties,tools,counts,guide,work);
 const d=meta.date.slice(0,10);
 function draw(){
  const word=normalized(q.value);
  work.replaceChildren();sort=order.selectedIndex;
  [...modebar.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i===mode)));
  [...parties.children].forEach((el,i)=>el.setAttribute('aria-pressed',String(i?extra[i-1].unit===unit:unit===-1)));
  parties.hidden=mode!==0;allBtn.hidden=mode===3;order.options[2].disabled=mode===3;
  allBtn.setAttribute('aria-pressed',String(focus));
  const rev=sort===1;
  if(mode===3){
   if(sort===2)order.selectedIndex=0;
   const list=timeline.filter(m=>matches(m,word));if(rev)list.reverse();
   counts.textContent='전체 교신 중 '+nf(list.length)+'통';
   guide.textContent='영업·재무·운영과 품목을 확인할 수 없는 메일, 발주·선적 서류 교신까지 포함합니다.';
   letterList(work,list,30);return;
  }
  const groups=new Map();
  for(const m of timeline){
   if(unit!==-1&&!units.get(m[5]).has(unit))continue;
   for(const t of m[9]){
    if(+t[0]!==mode)continue;
    if(!groups.has(t))groups.set(t,[]);
    groups.get(t).push(m);
   }
  }
  let results=[],picked=new Set();
  for(const [t,items] of groups){
   const update=items[0],cur=meta.follow?.[t];
   const manual=cur&&cur[0]===update[0];
   const older=cur&&cur[0]<update[0];
   const delta=Math.round((Date.parse(d)-Date.parse(update[0].slice(0,10)))/86400000);
   const ask=!update[1]&&/견적|문의|inquiry|offer|request|price|enquiry|reminder|quote|quotation|please|주문|purchase order/i.test(update[2]);
   const check=manual||older||ask;
   const tag=manual?cur[1]:older?'새 교신 확인':ask?'회신 확인 후보':delta>=90?'90일 이상 경과':'교신 기록';
   const todo=manual?cur[2]:older?'기존 검토 뒤 새 메일이 있습니다. 마지막 회신에서 조건과 남은 일을 확인하세요.':ask?'가장 최근 수신 건입니다. 다른 제목·전화로 답했는지 확인한 뒤 필요한 경우 회신하세요.':'';
   if(focus&&!check)continue;
   const name=t.slice(1);
   const show=(!word||normalized(name+' '+todo+' '+tag).includes(word))?items:items.filter(m=>matches(m,word));
   if(!show.length)continue;
   for(const m of show)picked.add(m[5]);
   results.push({name,tag,todo,items,show,check,stamp:show[0][0]});
  }
  results.sort((a,b)=>sort===2?a.name.localeCompare(b.name,'ko'):rev?a.show.at(-1)[0].localeCompare(b.show.at(-1)[0]):b.stamp.localeCompare(a.stamp));
  counts.textContent=nf(results.length)+(mode?'개 주제':'개 품목')+' · '+nf(picked.size)+'통 · 확인할 일 '+results.filter(r=>r.check).length+'개';
  guide.textContent='한 메일에 여러 안건이 있으면 각각 표시합니다. 확인 후보는 미처리로 확정된 건이 아닙니다. 제목을 눌러 원문을 보세요.';
  if(!results.length)work.append(el('p','muted','조건에 맞는 이력이 없습니다. 모든 메일에서 제목으로도 검색할 수 있습니다.'));
  for(const [j,r] of results.entries()){
   const a=el('article','pTopic'),top=el('div','pTop'),head=el('div'),mail=el('div');
   const filtered=r.items.length!==r.show.length;
   head.append(el('h3','',r.name),el('span','pSub',r.stamp.slice(0,10)+' · '+(filtered?'검색 '+nf(r.show.length)+' / ':'')+nf(r.items.length)+'통'));
   top.append(head,el('span','pFlag'+(r.check?' check':''),r.tag));a.append(top);
   if(r.todo)a.append(el('p','pAction',(filtered?'전체 이력 기준 · ':'')+r.todo));
   const letters=rev?[...r.show].reverse():r.show;
   const expand=button('','corMore',()=>{expanded=!expanded;paint()});
   let expanded=letters.length<=2;
   function paint(){
    mail.replaceChildren();
    if(expanded)letterList(mail,letters,12);
    else for(let z=0;z<Math.min(j===0?2:1,letters.length);z++)mail.append(mailEntry(letters[z],letters,z));
    if(letters.length>2){expand.textContent=expanded?'이력 접기':'날짜별 이력 '+nf(letters.length)+'통 펼치기';expand.setAttribute('aria-expanded',String(expanded));mail.append(expand)}
   }
   paint();a.append(mail);work.append(a);
  }
 }
 let timer;
 q.oninput=()=>{clearTimeout(timer);timer=setTimeout(draw,150)};order.onchange=draw;draw();
}


function myAccounts(initialSales=false){
 const pack=data.owner;
 if(!pack){title('내 업체 관리','업데이트 중입니다. 잠시 후 새로고침해 주세요.');return}
 const {tasks,roster}=pack,day=data.date;
 const localKey='sc-action-v1.',held=new Set();
 for(const t of tasks){try{if(localStorage.getItem(localKey+t.id)==='1')held.add(t.id)}catch{}}
 const done=t=>t.flag==='종결'||held.has(t.id);
 const open=t=>!done(t);
 const urgent=t=>t.due<=day;
 const nextday=new Date(Date.parse(day)+86400000).toISOString().slice(0,10);
 const when=t=>t.due===day?'오늘':t.due===nextday?'내일':t.due<day?'확인일 경과':t.due.slice(5).replace('-','/');
 const priority=t=>Number.isInteger(t.priority)?t.priority:Infinity;
 const sorted=rows=>rows.slice().sort((a,b)=>priority(a)-priority(b)||a.due.localeCompare(b.due));
 const count=n=>n.toLocaleString('ko')+'건';
 const top=el('div','mineTop'),summary=el('div','mineSummary'),tabs=el('div','topicBar myTabs'),tools=el('div','corBar mineFilter'),chips=el('div','mineChips'),hint=el('p','scopeNote'),list=el('div','mineList');
 const name=el('div');name.append(el('div','caption',pack.asof+' 기준 · 한국 시간'),el('h1','','내 업체 관리'));top.append(name);
 const search=searchBox('업체 · 품목 · 담당자 · 주문 검색');
 const kinds=[...new Set(tasks.map(t=>t.kind))];
 const kind=selection('업무 종류',kinds,'모든 업무');
 const companies=[...new Set(tasks.map(t=>t.client))].sort((a,b)=>a.localeCompare(b,'ko'));
 const client=selection('내 업체',companies,'모든 업체');
 const step=selection('확인할 시점',[['due','오늘까지'],['soon','내일까지'],['all','전체 미결'],['done','처리한 일']]);
 step.value='soon';
 const direction=selection('교신 유형',[['both','양방향'],['out','발신만'],['in','수신만']],'모든 교신');
 const showRole=selection('인수 목록 종류',[['role','업무별 R&R'],['client','업체별 업무'],['all','교신처 전체']]);
 showRole.value='role';
 const stages=[...new Set(tasks.map(t=>t.stage).filter(Boolean))];
 const stage=selection('영업 단계',stages,'모든 영업 단계');
 const horizon=selection('연락 시점',[['all','영업 전체'],['due','오늘까지'],['soon','내일까지'],['later','이후 연락']]);
 horizon.value='all';
 tools.append(search,client,kind,step,showRole,direction,stage,horizon);
 view.append(top,tabs,summary,tools,chips,hint,list);
 let tab=initialSales?3:0;
 const modes=['오늘 할 일',pack.role||'업무 목록 · R&R','연락할 시점','영업'];
 const primary=pack.primary||[];
 const guidelines={
 '영업·견적':'수요와 수량을 확인하고 유효일 전에 조건을 제안합니다. 발주 또는 보류 사유를 확인합니다.',
 '구매·제조사':'고객별 포장·등급·선적월로 공급가를 받아 유효일과 적재량을 대조합니다.',
 '샘플·품질':'제조사와 규격·COA를 확인한 뒤 발송, 수령, 평가일과 초도 물량을 추적합니다.',
 '서류·선적':'PO·PI와 실제 선적을 대조합니다. 변경·누락이 있으면 담당자에게 보완을 요청하고 고객 인수까지 확인합니다.',
 '미수금':'만기와 지급 약속일을 추적하고 회계의 입금 확인 전에는 송금증만으로 종결하지 않습니다.',
 '운영·정산':'경영 결정, 정산과 비용 조정은 담당자와 확정일을 기록하고 최종 반영 여부를 확인합니다.'};
 function switchTo(i){
  tab=i;stage.value='';horizon.value='all';kind.value='';client.value='';search.value='';direction.value='';step.value=i===0?'soon':'all';showRole.value='role';draw();
 }
 const setRoute=()=>{try{
   const hash=tab===3?'#sales':'#my';
   if(window.location.hash!==hash)window.history.replaceState(null,'',window.location.pathname+window.location.search+hash)
 }catch{}};
 [0,3,1,2].forEach(j=>tabs.append(button(modes[j],'pChoice',()=>switchTo(j))));
 function evidence(t){
  const refs=t.refs;
  openDeal(['','내 업체 관리 · '+t.kind,t.client+' · '+t.item,t.flag+' · '+t.who,t.notes,t.action,refs],day);
  $('sheetlabel').textContent='인수 업무 상세';
  const box=$('body');const context=el('section','myContext');
  context.append(el('strong','','관련 업체 · '+t.vendor),el('div','','확인 기준 · '+t.pace),el('div','','권장 확인일 · '+t.due));
  box.prepend(context);
 }
 function row(t,mode='today'){
  const card=el('article','myTask'),head=el('div','myLine'),state=el('span','myState'+(done(t)?' saved':urgent(t)?' hot':''));
  state.textContent=done(t)?(t.flag==='종결'?'종결':'처리 표시'):when(t)+' · '+t.flag;
  head.append(el('span','myClient',t.client),state);
  card.append(head,el('h3','',t.item),el('div','myMeta',t.kind+' · '+t.who));
  if(mode==='sales'){
   card.append(el('div','mySaleDates',t.stage+' · 최근 근거 '+t.refs[0].slice(0,10)+' · 권장 연락 '+t.due));
  }
  if(mode==='today')card.append(el('div','lastProof','최근 근거 메일 · '+t.refs[0].slice(0,16)));
  if(mode==='timing')card.append(el('p','myPace',t.pace));
  explanation(card,t.notes,t.action);
  if(mode==='today'||mode==='sales'){
   card.append(el('div','finishLine','확인 기준 · '+t.pace));
   const detail=el('details','myReason');detail.append(el('summary','','협력 창구와 권장 확인일'),el('p','','구매·협력 창구 · '+t.vendor),el('p','','권장 확인일 · '+t.due));card.append(detail);
  }
  const foot=el('div','myLine');
  foot.append(button('근거 메일 '+t.refs.length+'통  ›','mineOpen',()=>evidence(t)));
  if(t.flag!=='종결')foot.append(button(held.has(t.id)?'다시 열기':'처리 표시','mineCheck',()=>{
   const was=held.has(t.id);
   if(was)held.delete(t.id);else held.add(t.id);
   try{if(was)localStorage.removeItem(localKey+t.id);else localStorage.setItem(localKey+t.id,'1')}catch{status('이 기기에 저장할 수 없어 현재 화면에만 표시합니다.')}
   draw();
  }));
  card.append(foot);return card;
 }
 function heading(label,n){const x=el('div','mySection');x.append(el('h2','',label),el('span','',count(n)));return x}
 function grouping(label,items,mode){
  if(!items.length)return;
  const grid=el('div','myGrid');
  items.forEach(t=>grid.append(row(t,mode)));
  list.append(heading(label,items.length),grid);
 }
 function orderedGroups(items,mode){
  const seen=new Map();
  for(const t of items){
   const label=t.bucket||'새로 확인할 일';
   if(!seen.has(label))seen.set(label,[]);
   seen.get(label).push(t);
  }
  for(const [label,group] of seen)grouping(label,group,mode);
 }
 function category(title,items,desc){
  if(!items.length)return;
  const cat=el('details','myRole');cat.open=!!search.value||!!kind.value||!!client.value||list.childElementCount===0;
  const h=el('summary');h.append(el('strong','',title+' · '+count(items.length)),el('span','',desc));cat.append(h);
  for(const t of items){
   const c=button('','myRoleRow',()=>evidence(t));
   c.append(el('b','',t.client+' · '+t.item),el('span','',t.kind+' · '+t.vendor),el('span','',t.action),el('small','',t.pace+'  ›'));cat.append(c);
  }
  list.append(cat);
 }
 function directoryRecords(word){
  const people=roster.filter(([co,n,dt,sent,recv,sample])=>{
   if(direction.value&&direction.value!==(sent&&recv?'both':sent?'out':'in'))return false;
   return !word||normalized([branches[co],n,dt,...sample.map(x=>x[2])].join(' ')).includes(word);
  });
  hint.textContent='고객사 목록의 '+roster.length+'개 교신 기록 중 '+people.length+'개 · 보낸 사람 또는 직접 수신자에 이전 담당자가 확인된 기록입니다. 참조만 받은 메일은 뺐습니다. 과거 발신만으로 현재 담당을 확정하지 않습니다.';
  let shown=0;
  const more=button('더 보기','corMore',paint);
  function paint(){
   more.remove();const end=Math.min(shown+24,people.length);
   for(;shown<end;shown++){
    const [co,n,dt,sent,recv,sample,orders]=people[shown],block=el('details','myRole'),h=el('summary');
    h.append(el('strong','',n+' · '+branches[co]),el('span','',dt.slice(0,10)+' · 발신 '+nf(sent)+' · 수신 '+nf(recv)+(orders?' · 실적표 주문 '+orders+'건':'')));
    block.append(h,el('p','scopeNote','최근 교신과 대표 발신·수신 메일입니다.'));letterList(block,sample);list.append(block);
   }
   if(shown<people.length)list.append(more);
  }paint();
 }
 function draw(){
  const contacts=tab===1&&showRole.value==='all';
  [...tabs.children].forEach((b,i)=>b.setAttribute('aria-pressed',String([0,3,1,2][i]===tab)));
  setRoute();const sales=tab===3;stage.hidden=horizon.hidden=!sales;
  step.hidden=tab!==0;showRole.hidden=tab!==1;direction.hidden=!contacts;client.hidden=contacts;kind.hidden=contacts||sales;
  summary.hidden=contacts;
  summary.replaceChildren();list.replaceChildren();chips.replaceChildren();
  const word=normalized(search.value);
  const pipeline=tasks.filter(t=>open(t)&&t.stage);
  const stats=sales?[
   ['오늘까지',pipeline.filter(urgent),()=>horizon.value='due'],
   ['내일까지',pipeline.filter(t=>t.due<=nextday),()=>horizon.value='soon'],
   ['영업 전체',pipeline,()=>horizon.value='all']
  ]:[
   ['오늘까지',tasks.filter(t=>open(t)&&urgent(t)),()=>step.value='due'],
   ['서류·선적',tasks.filter(t=>open(t)&&t.kind==='서류·선적'),()=>{kind.value='서류·선적';step.value='all'}],
   ['미수금 확인',tasks.filter(t=>open(t)&&t.kind==='미수금'),()=>{kind.value='미수금';step.value='all'}]
  ];
  for(const [label,items,apply] of stats){
   const b=button('','mineNumber',()=>{switchTo(sales?3:0);apply();draw()});
   b.append(el('span','',label),el('strong','',count(items.length)));summary.append(b);
  }
  if(contacts){directoryRecords(word);return}
  for(const label of primary){
   const b=button(label,'pChoice',()=>{client.value=client.value===label?'':label;draw()});
   b.setAttribute('aria-pressed',String(client.value===label));chips.append(b);
  }
  chips.append(button('초기화','mineOpen',()=>switchTo(tab)));
  if(tab===1)chips.append(button('전체 교신처 '+roster.length+'개 ›','mineOpen',()=>{showRole.value='all';draw()}));
  const rows=sorted(tasks.filter(t=>(!kind.value||kind.value===t.kind)&&(!client.value||client.value===t.client||t.vendor.includes(client.value))&&(!word||normalized([t.item,t.client,t.vendor,t.who,t.kind,t.stage,t.action,t.notes].join(' ')).includes(word))));
  if(tab===1){
   hint.textContent='이전 담당자가 맡았던 업무를 인수 기준으로 정리했습니다. 거래처와 제조사, 완료 기준을 확인하고 항목을 눌러 근거 메일을 보세요.';
   if(showRole.value==='role'){
    for(const k of ['영업·견적','구매·제조사','샘플·품질','서류·선적','미수금','운영·정산'])
     category(k,rows.filter(t=>t.kind===k),guidelines[k]);
   }else for(const n of [...new Set([...primary,...companies])]){
    const m=rows.filter(t=>t.client===n);
    category(n,m,[...new Set(m.map(t=>t.kind))].join(' · '));
   }
  }else if(sales){
   const active=rows.filter(t=>open(t)&&t.stage&&(!stage.value||t.stage===stage.value)
    &&(horizon.value==='all'||(horizon.value==='later'?t.due>nextday:t.due<=(horizon.value==='due'?day:nextday))));
   hint.textContent='영업 '+count(active.length)+' · 업체별로 최근 근거 메일과 다음 연락일을 확인하세요. 권장일은 고객과 약속한 기한과 다를 수 있습니다.';
   if(active.some(t=>t.bucket)){
    hint.textContent='영업 '+count(active.length)+' · 먼저 연락할 순서입니다. 영업 단계별로도 골라 볼 수 있습니다.';
    orderedGroups(active,'sales');
   }else for(const label of new Set(active.map(t=>t.stage)))grouping(label,active.filter(t=>t.stage===label),'sales');
  }else if(tab===2){
   hint.textContent='권장 확인일과 연락 주기입니다. 거래처와 약속한 기한은 각 항목에 별도로 표시합니다. 자동으로 메일을 보내지 않습니다.';
   const active=rows.filter(open);
   grouping('오늘까지 확인',active.filter(urgent),'timing');
   for(const due of [...new Set(active.filter(t=>!urgent(t)).map(t=>t.due))].sort())grouping(due,active.filter(t=>t.due===due),'timing');
  }else{
   const enabled=rows.filter(t=>step.value==='done'?done(t):open(t)&&(step.value==='all'||t.due<=(step.value==='due'?day:nextday)));
   hint.textContent='내가 확인할 일 '+count(enabled.length)+' · 날짜는 권장 확인일입니다. 처리 표시는 이 기기에만 저장하며 새 근거가 반영되면 다시 표시합니다.';
   if(kind.value==='미수금')hint.textContent+=' 송금증이나 기한만으로 실제 미수 잔액을 확정하지 않습니다.';
   if(step.value==='done')grouping('처리한 일',enabled);
   else{
    const ready=enabled.filter(urgent);
    if(ready.some(t=>t.bucket)){
      hint.textContent='먼저 연락할 순서 · '+count(enabled.length)+' · 실제 마감과 지연 위험을 먼저 봅니다. 확인일은 내부 권장일이며 처리 표시는 이 기기에 저장됩니다.';
      orderedGroups(ready,'today');
    }else grouping('먼저 확인할 일',ready);
    grouping('내일 · '+nextday.slice(5).replace('-','/'),enabled.filter(t=>t.due===nextday));
    grouping('이후 확인',enabled.filter(t=>t.due>nextday));
   }
  }
  if(!list.childElementCount)list.append(el('p','muted','이 조건에 맞는 업무가 없습니다. 전체 미결 또는 다른 업체를 선택하세요.'));
 }
 search.oninput=stage.onchange=horizon.onchange=client.onchange=kind.onchange=showRole.onchange=step.onchange=direction.onchange=draw;draw();
}

resume();
})();
