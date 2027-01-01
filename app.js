
const $=id=>document.getElementById(id);
const cv=$('c'),ctx=cv.getContext('2d');
let W,H,R,cx,cy,dirty=true;
const S={state:'menu',holder:2,flight:null,du:0,dv:0,streak:0,best:0,last:0,hist:[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]],react:0,stall:0,side:'left',mute:false,minD:1e9,nuts:0,mode:'one',rounds:1,round:0,tot:[0,0],joy:null,jx:0,jy:0,target:0,daily:false,beat:0,ctl:'arrows',aim:-1,name:'',ms:0,passes:[],subDone:false,subOk:null,subStatus:0,board:null,range:'week',room:'',msg:'',lastNet:null,tdu:0,tdv:0,netT:0,auth:true,phone:'',cupOk:false,cupBest:0,cupDone:false,cupStatus:0,cupSending:false,cupAgree:false,cupRun:null,cupToken:'',scoreRun:null,scoreToken:'',device:'',phoneTail:'',cupFrom:'',rulesFrom:'',privacyFrom:'',lastWinner:null};
function readBest(v){const n=parseInt(v,10);return Number.isFinite(n)?Math.max(0,Math.min(999,n)):0}
try{const m=/[?&]beat=(\d+)/.exec(location.search);if(m)S.beat=S.target=Math.min(999,+m[1])}catch(e){}
try{const m=/[?&]room=([A-Za-z0-9]{5})/.exec(location.search);if(m)S.room=m[1].toUpperCase()}catch(e){}
let boot='menu';try{const q=new URLSearchParams(location.search);const path=String(location.pathname||'').replace(/\/+$/,'');if(q.get('play')==='1')boot='play';else if(q.get('two')==='1')boot='two';else if(q.get('board')==='1')boot='board';else if(q.get('rules')==='1')boot='rules';else if(q.get('privacy')==='1'||/(^|\/)privacy$/.test(path))boot='privacy'}catch(e){}
const J2=1.5;
let N=null,CLI=null,CH=null;
try{S.best=readBest(localStorage.getItem('borfu-best'));S.side=localStorage.getItem('borfu-side')==='right'?'right':'left';S.mute=localStorage.getItem('borfu-mute')==='1';S.ctl=localStorage.getItem('borfu-ctl')==='stick'?'stick':'arrows';S.name=String(localStorage.getItem('borfu-name')||'').slice(0,16)}catch(e){}
try{S.phoneTail=String(localStorage.getItem('borfu-phone-tail')||'').slice(-3)}catch(e){}
try{localStorage.removeItem('borfu-phone')}catch(e){}
try{
  let d=localStorage.getItem('borfu-device');
  if(!d||!/^[A-Za-z0-9_-]{8,64}$/.test(d)){
    d=(window.crypto&&crypto.randomUUID?crypto.randomUUID():('dev-'+Date.now().toString(36)+Math.random().toString(36).slice(2,10))).replace(/[^A-Za-z0-9_-]/g,'').slice(0,64);
    localStorage.setItem('borfu-device',d);
  }
  S.device=d;
}catch(e){S.device='dev-'+Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
const APP_VER=3;
const PRIVACY_UPDATED='1 January 2027';
const TUT={on:false,phase:'demo',auto:0,pending:-1,pendingT:0,passes:0};
let tutSeen=false;try{tutSeen=localStorage.getItem('borfu-tutorial')==='1'}catch(e){}
const TUT_CAP={
  demo:'Watch — tap a teammate to pass the ball.',
  try:'Your turn. Tap any teammate to pass.',
  streak:'Nice — {n} in a row! Every clean pass adds to your streak.',
  defender:'The defender chases the ball and gets faster every 3 passes.',
  controls:'Swipe, use the on-screen controls, or press the arrow keys. P pauses the game.'
};
const TUT_STEP={demo:0,try:1,streak:2,defender:3,controls:4};
const TUT_NEXT={streak:'Next',defender:'Next',controls:"Let's play"};
let installEvt=null,installed=false;
function isStandalone(){try{return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true}catch(e){return false}}
function isIOS(){const ua=navigator.userAgent||'';return /iphone|ipad|ipod/i.test(ua)||(/macintosh/i.test(ua)&&navigator.maxTouchPoints>1)}
function canInstall(){return !isStandalone()&&!installed&&(!!installEvt||isIOS())}
function installBlock(){
  if(!canInstall())return '';
  const ios=isIOS()&&!installEvt;
  return '<div class="install"><div class="install-txt"><b>Install Borfu</b><span>'+(ios?'Add it to your home screen for full-screen, offline play.':'Play offline and full screen.')+'</span></div>'+B('install',ios?'How to':'Install','primary small')+'</div>';
}
async function doInstall(){
  if(installEvt){
    const evt=installEvt;
    try{
      evt.prompt();
      const choice=await evt.userChoice;
      installEvt=null;
      if(choice&&choice.outcome==='accepted'){installed=true;toast('Installing Borfu...')}
      else toast('You can install later from the browser menu.');
    }catch(e){installEvt=null;toast('Use your browser menu to install.')}
    if(S.state==='menu')show('menu');
    return;
  }
  if(isIOS()){show('installhelp');return}
  toast('Use your browser menu to install.');
}
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;setTimeout(()=>{if(S.state==='menu')show('menu')},0)});
addEventListener('appinstalled',()=>{installed=true;installEvt=null;toast('Borfu installed');if(S.state==='menu')show('menu')});
const ANG=[-Math.PI/2,0,Math.PI/2,Math.PI];
const P=i=>({x:cx+R*Math.cos(ANG[i]),y:cy+R*Math.sin(ANG[i])});
const pr=()=>Math.max(14,R*.1);
const PAL={text:'#f6f1e7',ink:'#0f1216',grid:'rgba(246,241,231,.05)',field:'#20262d',accent:'#ffc857',danger:'#ef5b4c'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let Z={on:false,x:0,y:0,w:0,h:0};
function size(){
  if(!innerWidth||!innerHeight)return;
  const d=Math.min(devicePixelRatio||1,2);
  W=innerWidth;H=innerHeight;cv.width=Math.round(W*d);cv.height=Math.round(H*d);ctx.setTransform(d,0,0,d,0,0);
  const two=zoneOn(),s=Math.min(W,H),gutter=clamp(s*.035,10,22);
  const zw=two?clamp(W*.3,116,Math.min(300,W*.38)):0,zx=W-gutter-zw;
  const fieldW=two?Math.max(zx-gutter,80):W;
  const top=clamp(H*.055,42,64),bottom=clamp(H*.045,12,26);
  Z={on:two,x:zx,y:top,w:zw,h:Math.max(H-top-bottom,80)};
  const tutTop=TUT.on?clamp(H*.3,110,180):0;
  const usableH=H-clamp(H*.1,28,72)-tutTop;
  R=two?Math.min(fieldW*.28,usableH*.38,zw*.42):Math.min(W*.3,usableH*.4);
  R=Math.max(R,22);cx=two?gutter+fieldW/2:W/2;cy=H/2+clamp(H*.01,0,10)+tutTop/2;dirty=true;
}
function ballPos(){if(S.flight){const f=S.flight,a=P(f.from),b=P(f.to);return{x:a.x+(b.x-a.x)*f.t,y:a.y+(b.y-a.y)*f.t}}return P(S.holder)}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>e.classList.remove('on'),1300)}
function reset(){S.netT=0;S.stall=0;S.ms=0;S.passes=[];S.cupRun=null;S.cupToken='';S.scoreRun=null;S.scoreToken='';S.subDone=false;S.subOk=null;S.subStatus=0;S.jx=0;S.jy=0;S.q=null;S.mark=null;S.hist=[[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]];S.react=0;S.holder=2;S.flight=null;S.du=(Math.random()<.5?-1:1)*.3;S.dv=0;S.tdu=S.du;S.tdv=S.dv;S.streak=0;$('sc').textContent='0'}
const SB={url:'https://fsntmnhgdsalqtnfpgiz.supabase.co',key:'sb_publishable_x1FIeYMNKXtvejpj8Eh7lA_O9NcMqWJ'};   /* paste your Supabase project URL and anon key between the quotes */
const sbOn=()=>!!(SB.url&&SB.key);
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function sbFetch(path,opt){const h={apikey:SB.key,'Content-Type':'application/json'};if(SB.key.indexOf('eyJ')===0)h.Authorization='Bearer '+SB.key;return fetch(SB.url+'/rest/v1/'+path,Object.assign({headers:h},opt))}
let NAMERE;try{NAMERE=new RegExp('[^\\p{L}\\p{N} _.-]','gu')}catch(e){NAMERE=/[^A-Za-z0-9 _.-]/g}
function cleanName(v){return String(v||'').replace(NAMERE,'').replace(/\s+/g,' ').trim().slice(0,16)}
S.name=cleanName(S.name);
async function submit(){
  if(!sbOn()||!S.name||S.streak<1||S.subDone)return;
  S.subDone=true;S.subStatus=0;
  const ms=Math.round(S.ms);
  if(S.streak>999||ms<0||ms>86400000||ms<S.streak*550){S.subOk=false;S.subStatus=422;if(S.state==='over')show('over');return}
  const run=await ensureScoreRun();
  if(!run||!S.scoreToken){S.subOk=false;S.subStatus=0;if(S.state==='over')show('over');return}
  try{const r=await sbFetch('rpc/submit_score',{method:'POST',body:JSON.stringify({p_nickname:S.name,p_streak:S.streak,p_ms:ms,p_run:run,p_device:S.device,p_token:S.scoreToken,p_passes:passLog()})});S.subOk=r.ok;S.subStatus=r.status}catch(e){S.subOk=false;S.subStatus=0}
  if(S.state==='over')show('over')}
const CUP_PRIZE='a 7-day internet bundle';
function normPhone(v){
  const d=String(v||'').replace(/[^0-9]/g,'');
  let n='';
  if(d.length===12&&d.indexOf('2320')===0)n=d.slice(4);
  else if(d.length===11&&d.indexOf('232')===0)n=d.slice(3);
  else if(d.length===9&&d.charAt(0)==='0')n=d.slice(1);
  else if(d.length===8)n=d;
  if(!n||'23456789'.indexOf(n.charAt(0))<0)return '';
  return '232'+n;
}
let cupRunP=null,cupRunGen=0,cupRunMissing=false,scoreRunP=null,scoreRunGen=0;
function passLog(){return (S.passes||[]).map(n=>Math.round(n))}
function beginScoreRun(){
  if(!sbOn()||!S.device){S.scoreRun=null;S.scoreToken='';return Promise.resolve(null)}
  const g=++scoreRunGen;S.scoreRun=null;S.scoreToken='';
  scoreRunP=(async()=>{
    try{
      const r=await sbFetch('rpc/start_score_run',{method:'POST',body:JSON.stringify({p_device:S.device})});
      if(!r.ok)return null;
      const j=await r.json();
      const id=j&&j.id?String(j.id):'';
      const tok=j&&j.token?String(j.token):'';
      if(g===scoreRunGen&&id&&tok){S.scoreRun=id;S.scoreToken=tok;return id}
    }catch(e){}
    return null;
  })();
  return scoreRunP;
}
async function ensureScoreRun(){
  if(S.scoreRun&&S.scoreToken)return S.scoreRun;
  if(scoreRunP)try{await scoreRunP}catch(e){}
  if(S.scoreRun&&S.scoreToken)return S.scoreRun;
  try{await beginScoreRun()}catch(e){}
  return S.scoreRun;
}
function beginCupRun(){
  cupRunMissing=false;
  beginScoreRun();
  if(!sbOn()||!S.device){S.cupRun=null;S.cupToken='';return Promise.resolve(null)}
  const g=++cupRunGen;S.cupRun=null;S.cupToken='';
  cupRunP=(async()=>{
    try{
      const r=await sbFetch('rpc/start_cup_run',{method:'POST',body:JSON.stringify({p_device:S.device})});
      if(r.status===404){cupRunMissing=true;return null}
      if(!r.ok)return null;
      const j=await r.json();
      const id=j&&j.id?String(j.id):'';
      const tok=j&&j.token?String(j.token):'';
      if(g===cupRunGen&&id){S.cupRun=id;S.cupToken=tok;if(S.passes&&S.passes.length)sendCupCheckpoint();return id}
    }catch(e){}
    return null;
  })();
  return cupRunP;
}
async function ensureCupRun(){
  if(S.cupRun)return S.cupRun;
  if(cupRunP)try{await cupRunP}catch(e){}
  if(S.cupRun)return S.cupRun;
  if(cupRunMissing)return null;
  try{await beginCupRun()}catch(e){}
  return S.cupRun;
}
function sendCupCheckpoint(){
  if(!sbOn()||!S.cupRun||!S.cupToken||!S.passes||!S.passes.length)return;
  const streak=S.passes.length,ms=Math.round(S.ms);
  sbFetch('rpc/cup_checkpoint',{method:'POST',body:JSON.stringify({p_run:S.cupRun,p_token:S.cupToken,p_device:S.device,p_streak:streak,p_ms:ms,p_passes:passLog()})}).catch(()=>{});
}
async function submitCup(){
  if(!sbOn()||S.cupSending)return;
  const nickEl=$('cupnick'),phoneEl=$('cupphone'),agreeEl=$('cupagree');
  const nick=cleanName(nickEl?nickEl.value:S.name);
  const phone=normPhone(phoneEl?phoneEl.value:S.phone);
  const agree=agreeEl?agreeEl.checked:S.cupAgree;
  S.cupAgree=!!agree;
  if(!nick){toast('Pick a nickname');return}
  if(!agree){toast('Accept the rules first');return}
  if(!phone){toast('Enter a valid phone number');return}
  if(!S.streak||S.streak<1){toast('Play a run first');return}
  S.cupSending=true;
  const run=await ensureCupRun();
  // If the run-ticket function is missing (older backend), fall back to the
  // legacy 4-field payload for the last pre-W50 week. From W50 the server
  // rejects submissions without a run, so this cannot bypass the checks.
  const legacy=!run&&cupRunMissing;
  if(!run&&!legacy){S.cupSending=false;toast('Could not start your run. Check your connection and try again.');return}
  if(!legacy&&!S.cupToken){S.cupSending=false;toast('Could not start your run. Check your connection and try again.');return}
  S.name=nick;S.phone=phone;S.cupDone=true;S.cupStatus=0;
  try{localStorage.setItem('borfu-name',nick);localStorage.setItem('borfu-phone-tail',phone.slice(-3))}catch(e){}
  S.phoneTail=phone.slice(-3);
  try{
    if(!legacy){
      sendCupCheckpoint();
      const note=await sbFetch('rpc/cup_note_attempt',{method:'POST',body:JSON.stringify({p_device:S.device,p_phone:phone})});
      if(note.status===429){S.cupStatus=429;S.cupSending=false;show('cup');return}
      if(!note.ok&&note.status!==404){S.cupStatus=note.status||0;S.cupSending=false;show('cup');return}
    }
    const body=legacy
      ?{p_nickname:nick,p_phone:phone,p_streak:S.streak,p_ms:Math.round(S.ms)}
      :{p_nickname:nick,p_phone:phone,p_streak:S.streak,p_ms:Math.round(S.ms),p_run:run,p_device:S.device,p_ver:APP_VER,p_token:S.cupToken,p_passes:passLog(),p_agree:true};
    const r=await sbFetch('rpc/submit_cup_score',{method:'POST',body:JSON.stringify(body)});
    S.cupStatus=r.status;
    if(r.ok){
      let j=null;try{j=await r.json()}catch(e){}
      if(j&&j.locked){S.cupOk=false;S.cupStatus=423;show('cup');return}
      S.cupOk=true;S.cupBest=j&&j.best?j.best:S.streak;
      toast('You are in the cup');
      S.range='week';S.board=null;show('board');loadBoard();
      return;
    }
  }catch(e){S.cupStatus=0}
  finally{S.cupSending=false}
  show('cup');
}
function cupMsg(){
  if(S.cupStatus===429)return '<p class="hint err">Too many entries. Try again in a few minutes.</p>';
  if(S.cupStatus===426)return '<p class="hint err">Refresh the app, then try again.</p>';
  if(S.cupStatus===503)return '<p class="hint err">The cup is full this week. Try again on Monday.</p>';
  if(S.cupStatus===422)return '<p class="hint err">Check the nickname, phone number, and your run, then try again.</p>';
  if(S.cupStatus===423)return '<p class="hint err">This number is already entered from another device this week.</p>';
  if(S.cupDone&&S.cupStatus===0&&!S.cupOk)return '<p class="hint err">Could not enter. Check your connection and try again.</p>';
  return '';
}
async function loadBoard(){
  const range=S.range;
  S.board=null;
  try{
    if(range==='week'){
      const r=await sbFetch('rpc/cup_leaderboard',{method:'POST',body:'{}'});
      if(!r.ok)throw 0;
      const rows=await r.json();if(!Array.isArray(rows))throw 0;
      let winner=S.lastWinner;
      try{
        const w=await sbFetch('rpc/cup_last_winner',{method:'POST',body:'{}'});
        if(w.ok){const wr=await w.json();winner=Array.isArray(wr)&&wr[0]?wr[0]:null}
      }catch(e){winner=null}
      if(range!==S.range)return;
      S.board=rows.slice(0,20);
      S.lastWinner=winner;
    }else{
      const r=await sbFetch('scores?select=nickname,streak&order=streak.desc,created_at.asc&limit=100');
      if(!r.ok)throw 0;
      const rows=await r.json();if(!Array.isArray(rows))throw 0;
      const seen={},out=[];
      for(const x of rows){const k=String(x.nickname).toLowerCase();if(!seen[k]){seen[k]=1;out.push(x)}if(out.length>=20)break}
      if(range!==S.range)return;
      S.board=out;
    }
  }catch(e){if(range!==S.range)return;S.board='err'}
  if(range!==S.range)return;
  if(S.state==='board')show('board')}
const VOICE=window.BORFU_VOICE||{};
let AC=null;
function unlock(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}if(AC&&AC.state==='suspended')AC.resume()}
let VA=null,VP=null;
function say(k){if(S.mute||!VOICE[k])return;try{const a=new Audio(VOICE[k]);if(k==='yah'){if(VP)VP.pause();VP=a;a.preservesPitch=false;a.webkitPreservesPitch=false;a.playbackRate=Math.min(1.5,1+S.streak*.015)}else{if(VA)VA.pause();VA=a}a.play().catch(()=>{})}catch(e){}}
function tone(f,d,type,v,f2){if(S.mute||!AC)return;try{const o=AC.createOscillator(),g=AC.createGain(),t=AC.currentTime;o.type=type||'sine';o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+d);g.gain.setValueAtTime(v||.12,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(AC.destination);o.start(t);o.stop(t+d)}catch(e){}}
function thud(){if(S.mute||!AC)return;try{const n=AC.sampleRate*.05|0,b=AC.createBuffer(1,n,AC.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n);const s=AC.createBufferSource(),g=AC.createGain();s.buffer=b;g.gain.value=.25;s.connect(g);g.connect(AC.destination);s.start()}catch(e){}}
function buzz(ms){try{if(!S.mute)navigator.vibrate(ms)}catch(e){}}
const PENT=[0,2,4,7,9];
const note=n=>220*Math.pow(2,(PENT[n%5]+12*(Math.floor(n/5)%3))/12);
document.addEventListener('pointerdown',unlock);
function lvlText(){if(S.mode==='net'&&N){$('bs').textContent=N.names[N.round%2]+' passes · Round '+Math.min(N.round+1,2*N.rounds)+' of '+2*N.rounds;return}if(S.mode==='two'){$('bs').textContent='Player '+(S.round%2+1)+' passes · Round '+Math.min(S.round+1,2*S.rounds)+' of '+2*S.rounds;return}$('bs').textContent='Level '+(Math.floor(S.streak/3)+1)+(S.daily?' · Daily '+S.target:(S.best?' · Best '+S.best:''))}
const pad2=n=>String(n).padStart(2,'0');
function dayKey(d){d=d||new Date();return d.getUTCFullYear()+'-'+pad2(d.getUTCMonth()+1)+'-'+pad2(d.getUTCDate())}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function dailyTarget(){return 8+hashStr(dayKey())%15}
function readStore(k){try{const v=JSON.parse(localStorage.getItem(k));return v&&typeof v==='object'?v:null}catch(e){return null}}
function writeStore(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function dailyState(){const key=dayKey();let d=readStore('borfu-daily');if(!d||d.key!==key)d={key:key,best:0,done:false};return d}
function isoWeek(d){d=d||new Date();const t=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())),day=t.getUTCDay()||7;t.setUTCDate(t.getUTCDate()+4-day);const y=t.getUTCFullYear(),start=new Date(Date.UTC(y,0,1));return{year:y,week:Math.ceil(((t-start)/864e5+1)/7)}}
function weekStart(){const n=new Date(),day=(n.getUTCDay()+6)%7;return new Date(Date.UTC(n.getUTCFullYear(),n.getUTCMonth(),n.getUTCDate()-day))}
function weekState(){const w=isoWeek(new Date()),key=w.year+'-W'+pad2(w.week);let s=readStore('borfu-week');if(!s||s.key!==key)s={key:key,best:0};return s}
function seasonLabel(){return 'Season '+isoWeek(new Date()).week}
function weekRange(){const a=weekStart(),b=new Date(Date.UTC(a.getUTCFullYear(),a.getUTCMonth(),a.getUTCDate()+6)),f=d=>d.toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});return f(a)+' – '+f(b)}
function recordRun(n){
  if(S.daily){const d=dailyState();if(n>d.best)d.best=n;if(n>=S.target)d.done=true;writeStore('borfu-daily',d)}
  const w=weekState();if(n>w.best){w.best=n;writeStore('borfu-week',w)}
}
function dailyBlock(){
  const d=dailyState(),t=dailyTarget(),done=d.done||d.best>=t;
  return '<div class="daily'+(done?' done':'')+'"><div class="daily-txt"><b>Daily challenge</b><span>'+
    (done?'Complete · best '+d.best:'Reach '+t+' passes · best today '+d.best)+'</span></div>'+B('daily',done?'Replay':'Play','primary small')+'</div>';
}
function cupBanner(){
  return '<div class="cup"><div class="cup-txt"><b>Weekly cup</b><span>Top the board by Sunday and win '+CUP_PRIZE+'</span></div>'+B('cupinfo','Rules','ghost small')+'</div>';
}
function cupBlock(){
  if(!sbOn())return '';
  const txt=S.cupOk?'You are in this week\'s cup'+(S.cupBest?' · best '+S.cupBest:''):'Top the board by Sunday and win '+CUP_PRIZE;
  return '<div class="cup'+(S.cupOk?' done':'')+'"><div class="cup-txt"><b>Weekly cup</b><span>'+txt+'</span></div>'+B('cup',S.cupOk?'Update':'Enter','primary small')+'</div>';
}
function challengeLine(){
  if(S.daily){const d=dailyState(),ok=S.streak>=S.target;
    return '<p class="hint'+(ok?' daily-done':'')+'">'+(ok?'Daily challenge complete! Best today '+d.best+'.':'Daily challenge: '+S.streak+' of '+S.target+' passes. Best today '+d.best+'.')+'</p>'}
  return S.target?'<p class="hint">'+(S.streak>S.target?'You beat the challenge of '+S.target+'!':'Challenge: '+S.target+' to beat.')+'</p>':'';
}
function shareUrl(){return location.origin+location.pathname.replace(/index\.html$/,'')+'?beat='+S.streak}
let cardCache=null,cardKey='';
function cardData(){
  const key=S.streak+'|'+S.best+'|'+S.name;
  if(cardCache&&cardKey===key)return cardCache;
  const w=1080,h=1080,c=document.createElement('canvas');c.width=w;c.height=h;
  const x=c.getContext('2d'),F='system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const g=x.createRadialGradient(w*.5,h*.12,0,w*.5,h*.55,w*.85);
  g.addColorStop(0,'#2c353f');g.addColorStop(.55,'#151a20');g.addColorStop(1,'#0a0d11');
  x.fillStyle=g;x.fillRect(0,0,w,h);
  x.strokeStyle='rgba(246,241,231,.045)';x.lineWidth=2;
  for(let i=60;i<w;i+=60){x.beginPath();x.moveTo(i,0);x.lineTo(i,h);x.stroke();x.beginPath();x.moveTo(0,i);x.lineTo(w,i);x.stroke()}
  const ccx=w/2,ccy=736,cr=176;
  x.beginPath();x.arc(ccx,ccy,cr,0,Math.PI*2);x.fillStyle='rgba(246,241,231,.05)';x.fill();
  x.setLineDash([16,14]);x.lineWidth=4;x.strokeStyle='rgba(246,241,231,.5)';x.stroke();x.setLineDash([]);
  [[0,-1],[1,0],[0,1],[-1,0]].forEach(([u,v],i)=>{
    const px=ccx+u*cr,py=ccy+v*cr;
    x.beginPath();x.arc(px,py,34,0,Math.PI*2);x.fillStyle='#f6f1e7';x.fill();x.lineWidth=6;x.strokeStyle='#0f1216';x.stroke();
    if(i===2){x.beginPath();x.arc(px,py,43,0,Math.PI*2);x.lineWidth=4;x.strokeStyle='#ffc857';x.stroke()}
  });
  x.beginPath();x.arc(ccx,ccy,52,0,Math.PI*2);x.fillStyle='#ef5b4c';x.fill();x.lineWidth=6;x.strokeStyle='#0f1216';x.stroke();
  x.beginPath();x.arc(ccx+74,ccy-66,20,0,Math.PI*2);x.fillStyle='#ffc857';x.fill();x.lineWidth=4;x.strokeStyle='#0f1216';x.stroke();
  x.textAlign='center';
  if('letterSpacing' in x)x.letterSpacing='9px';
  x.fillStyle='#ffc857';x.font='800 30px '+F;x.fillText('BORFU',w/2,96);
  if('letterSpacing' in x)x.letterSpacing='0px';
  x.shadowColor='rgba(255,200,87,.28)';x.shadowBlur=60;
  x.fillStyle='#f6f1e7';x.font='800 300px '+F;x.fillText(String(S.streak),w/2,400);
  x.shadowBlur=0;
  x.fillStyle='#ffc857';x.font='800 38px '+F;x.fillText('PASS STREAK',w/2,462);
  if(S.name){x.fillStyle='#aab4c0';x.font='600 34px '+F;x.fillText(S.name,w/2,508)}
  x.fillStyle='#f6f1e7';x.font='800 44px '+F;x.fillText('Can you beat me?',w/2,1006);
  x.fillStyle='#aab4c0';x.font='600 26px '+F;
  x.fillText((S.best?'Best '+S.best+' · ':'')+(location.host||'borfu.netlify.app'),w/2,1046);
  cardCache={url:c.toDataURL('image/jpeg',.92),canvas:c};cardKey=key;
  return cardCache;
}
let cardBlobCache=null,cardBlobKey='';
function cardBlob(){
  if(cardBlobCache&&cardBlobKey===cardKey)return cardBlobCache;
  cardBlobKey=cardKey;
  cardBlobCache=new Promise(res=>{try{cardData().canvas.toBlob(b=>res(b),'image/jpeg',.92)}catch(e){res(null)}});
  return cardBlobCache;
}
function saveCard(){
  try{
    const a=document.createElement('a');
    a.href=cardData().url;a.download='borfu-streak-'+S.streak+'.jpg';
    document.body.appendChild(a);a.click();a.remove();
    toast('Card saved');
  }catch(e){toast('Could not save the card')}
}
async function shareCard(){
  const text=(S.daily?'I got '+S.streak+' passes on today\'s Borfu daily challenge.':'I got a streak of '+S.streak+' on Borfu.')+' Can you beat me?',url=shareUrl();
  let blob=null;
  try{blob=await cardBlob()}catch(e){}
  if(blob&&navigator.share&&navigator.canShare&&window.File){
    try{
      const file=new File([blob],'borfu-streak-'+S.streak+'.jpg',{type:'image/jpeg'});
      if(navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'Borfu',text:text,url:url});return}
    }catch(e){if(e&&e.name==='AbortError')return}
  }
  if(navigator.share){
    try{await navigator.share({title:'Borfu',text:text,url:url});return}
    catch(e){if(e&&e.name==='AbortError')return}
  }
  saveCard();
}
function boardLine(){
  if(!sbOn())return '';
  if(!S.name)return '<div class="nickrow"><input id="nick" maxlength="16" placeholder="Nickname" aria-label="Nickname" autocomplete="off"><button id="savenick" class="primary">Save</button></div><p class="hint">Pick a nickname to post your score.</p>';
  if(S.subOk===true)return '<p class="hint">Posted as '+esc(S.name)+'.</p>';
  if(S.subOk===false){
    const msg=S.subStatus===429?'Too many posts from this nickname. Try again in a few minutes.'
      :S.subStatus===422?'That score could not be verified. Play another round and try again.'
      :'Could not reach the scoreboard. Check your connection and try again.';
    return '<p class="hint">'+msg+'</p>';}
  return '<p class="hint">Posting your score...</p>';}
function tutTap(j,show){
  const e=$('tuttap');
  if(!show||j<0){e.hidden=true;return}
  const p=P(j);e.style.left=p.x+'px';e.style.top=p.y+'px';e.hidden=false;
}
function tutRender(){
  const cap=$('tutcap');
  cap.textContent=(TUT_CAP[TUT.phase]||'').replace('{n}',S.streak);
  const dots=$('tutdots');dots.innerHTML='';
  for(let i=0;i<5;i++){const d=document.createElement('i');if(i===TUT_STEP[TUT.phase])d.className='on';dots.appendChild(d)}
  const label=TUT_NEXT[TUT.phase]||'';
  const next=$('tutnext');
  next.hidden=!label;if(label)next.textContent=label;
  const ctl=TUT.phase==='controls';
  $('pad').hidden=!(ctl&&S.ctl!=='stick');
  $('stick').hidden=!(ctl&&S.ctl==='stick');
  if(label){try{next.focus({preventScroll:true})}catch(e){}}
}
function startTut(){
  TUT.on=true;TUT.phase='demo';TUT.auto=.5;TUT.pending=-1;TUT.pendingT=0;TUT.passes=0;
  S.daily=false;S.target=S.beat;
  S.mode='one';reset();show('play');
  $('hud').hidden=true;$('tut').hidden=false;tutTap(-1,false);tutRender();
}
function endTut(play){
  TUT.on=false;TUT.pending=-1;tutTap(-1,false);
  $('tut').hidden=true;$('hud').hidden=false;
  try{localStorage.setItem('borfu-tutorial','1');tutSeen=true}catch(e){}
  if(play){S.mode='one';reset();show('play');beginCupRun()}else show('menu');
}
function startSolo(){
  S.daily=false;S.target=S.beat;
  if(!tutSeen&&!S.best){startTut();return}
  S.mode='one';reset();show('play');beginCupRun();
}
function startDaily(){S.mode='one';S.daily=true;S.target=dailyTarget();reset();show('play');beginCupRun()}
function tutUpdate(dt){
  if(S.flight){
    const f=S.flight,a=P(f.from),c=P(f.to),len=Math.hypot(c.x-a.x,c.y-a.y)||1;
    f.t+=dt*2.2*R/len;
    if(f.t>=1){
      S.holder=f.to;S.flight=null;S.streak++;$('sc').textContent=S.streak;lvlText();
      tone(note(S.streak),.2,'sine',.14);buzz(12);
      if(TUT.phase==='demo'){
        if(TUT.passes>=3){TUT.phase='try';TUT.auto=1.2;tutRender()}
        else TUT.auto=.7;
      }else if(TUT.phase==='try'){
        TUT.phase='streak';tutTap(-1,false);tutRender();
      }
    }
  }
  const bp=ballPos();let dx0=cx+S.du*R,dy0=cy+S.dv*R;
  const sp=1.1*R*dt,dx=bp.x-dx0,dy=bp.y-dy0,dist=Math.hypot(dx,dy)||1,m=Math.min(sp,dist);
  dx0+=dx/dist*m;dy0+=dy/dist*m;
  const k=Math.hypot(dx0-cx,dy0-cy);
  if(k>R*.6){dx0=cx+(dx0-cx)/k*R*.6;dy0=cy+(dy0-cy)/k*R*.6}
  S.du=(dx0-cx)/R;S.dv=(dy0-cy)/R;
  if(TUT.phase==='demo'&&!S.flight){
    if(TUT.pending>=0){
      TUT.pendingT-=dt;
      if(TUT.pendingT<=0){
        const j=TUT.pending;TUT.pending=-1;tutTap(-1,false);
        if(j!==S.holder){TUT.passes++;goIdx(j)}
      }
    }else{
      TUT.auto-=dt;
      if(TUT.auto<=0){
        let j;do{j=Math.floor(Math.random()*4)}while(j===S.holder);
        TUT.pending=j;TUT.pendingT=.55;tutTap(j,true);
      }
    }
  }else if(TUT.phase==='try'&&!S.flight){
    TUT.auto-=dt;
    if(TUT.auto<=0){
      let j;do{j=Math.floor(Math.random()*4)}while(j===S.holder);
      tutTap(j,true);TUT.auto=1.6;
    }
  }
}
$('tutnext').onclick=()=>{
  if(TUT.phase==='streak'){TUT.phase='defender';tutRender()}
  else if(TUT.phase==='defender'){TUT.phase='controls';tutRender()}
  else if(TUT.phase==='controls')endTut(true);
};
$('tutskip').onclick=()=>endTut(true);
const B=(id,label,cls='')=>'<button id="'+id+'"'+(cls?' class="'+cls+'"':'')+'>'+label+'</button>';
function card(title,body,acts,eyebrow,hero){
  return '<section class="card" tabindex="-1">'+(eyebrow?'<span class="eyebrow">'+eyebrow+'</span>':'')+
    (hero?'<h1 id="cardtitle">'+title+'</h1>':'<h2 id="cardtitle">'+title+'</h2>')+body+(acts?'<div class="acts">'+acts+'</div>':'')+'</section>'}
function privacyBody(){
  return '<div class="privacy">'+
    '<p>This page explains what Borfu keeps when you play. It is written in plain language for players in Sierra Leone.</p>'+
    '<h3>What stays on your phone</h3>'+
    '<p>The game stores a few things in your browser so it can remember you on this device:</p>'+
    '<ul>'+
      '<li>Nickname, best streak, daily challenge, and weekly best</li>'+
      '<li>Sound, control style, and control side</li>'+
      '<li>Whether you finished the tutorial</li>'+
      '<li>A random device id, used to stop cup cheating</li>'+
      '<li>The last 3 digits of a cup phone number, so the form can remind you</li>'+
    '</ul>'+
    '<p>The full phone number is not saved on the phone after you enter the cup. Clearing site data in the browser removes these items.</p>'+
    '<h3>What we collect when you play online</h3>'+
    '<p>If you post a score, we store the nickname, streak, how long the run took, and the time. The nickname and streak can appear on the all-time board.</p>'+
    '<p>To check that a score is real, the server also stores a short-lived run ticket: device id, a hashed IP address, a secret token hash, and pass times. Those run records are deleted after 2 days.</p>'+
    '<p>Online rooms send your nickname and game moves to the other player through Supabase. Room codes are not kept as a player profile.</p>'+
    '<h3>Weekly cup</h3>'+
    '<p>Entering the cup is optional. If you enter, we store:</p>'+
    '<ul>'+
      '<li>Nickname, phone number, streak, run time, and week</li>'+
      '<li>Device id, hashed IP address, app version, consent time, and rules version</li>'+
      '<li>Attempt logs used to slow down cheating</li>'+
      '<li>If you win: whether the prize was paid, when, and the payout note</li>'+
    '</ul>'+
    '<p><b>Public:</b> nickname, streak, and a short tag such as #a3f1. Last week\'s winner shows the same public details.</p>'+
    '<p><b>Private:</b> phone number, device id, hashed IP, consent time, and payout notes. Phone numbers are used only to contact and pay the winner. They are never published and never sold.</p>'+
    '<p>The cup is for Sierra Leone residents aged 18 or older.</p>'+
    '<h3>How long we keep cup data</h3>'+
    '<p>Phone numbers and other contact data are deleted automatically after each cup. You do not need to ask.</p>'+
    '<ul>'+
      '<li>Run tickets, checkpoints, and attempt logs: deleted after 2 days</li>'+
      '<li>Phone number, device id, and hashed IP on unpaid entries: removed 30 days after the cup week ends</li>'+
      '<li>The same contact details for a paid winner: kept 90 days after payout in case of a dispute, then removed</li>'+
      '<li>Cup submission logs: phone and device id removed 30 days after the week ends; the rows themselves deleted after 90 days</li>'+
      '<li>Winner nickname, streak, tag, and payout record: kept after the phone number is removed</li>'+
    '</ul>'+
    '<h3>Who else is involved</h3>'+
    '<p>The website is hosted by Netlify. Netlify can see normal visit logs, such as IP address and browser type, the same way most websites do.</p>'+
    '<p>Game data is stored by Supabase on project <b>fsntmnhgdsalqtnfpgiz</b>. The app talks to that project over HTTPS. The game code does not set a database region; that is chosen in the Supabase project settings. There are no ads and no third-party trackers in Borfu.</p>'+
    '<p class="updated">Last updated: '+esc(PRIVACY_UPDATED)+'</p>'+
  '</div>';
}
function show(state){
  S.state=state;if(state==='menu')S.mode='one';size();dirty=true;
  const ov=$('ov');
  $('pb').hidden=state!=='play'||S.mode==='net'||TUT.on;
  const usePad=S.ctl==='arrows'||S.mode==='two';
  $('pad').hidden=state!=='play'||!usePad||(S.mode==='net'&&!S.auth);
  $('stick').hidden=state!=='play'||S.ctl!=='stick'||zoneOn();
  S.aim=-1;try{$('knob').style.transform=''}catch(e){}
  $('pad').className=$('stick').className=S.mode==='two'?'left':S.side;
  lvlText();
  if(state==='menu'){
    const acts=[],wk=weekState();
    if(S.room&&sbOn())acts.push(B('joinlink','Join room','primary'));
    acts.push(B('play','Play solo','primary'),B('two','2 players'));
    if(sbOn())acts.push(B('online','Play online'),B('board','Scoreboard'));
    acts.push(B('how','How to play'),B('settings','Settings','ghost'),B('privacy','Privacy','ghost'));
    if(canInstall())acts.push(B('install','Install app','ghost install-act'));
    acts.push(B('daily','Daily challenge','ghost daily-act'));
    ov.innerHTML=card('Borfu',
      (S.room&&sbOn()?'<p class="pill">Friend invite · room '+esc(S.room)+'</p>':'')+
      (S.beat?'<p class="pill">Challenge: beat a streak of '+S.beat+'</p>':'')+
      '<p>Keep the ball away from the defender. Every clean pass adds to your streak.</p>'+
      '<p class="seasonline">'+seasonLabel()+' · '+weekRange()+(wk.best?' · your best '+wk.best:'')+'</p>'+
      cupBanner()+
      dailyBlock()+
      installBlock(),acts.join(''),'Street passing game',true)}
  else if(state==='setup')ov.innerHTML=card('2 players','<p>One phone, two thumbs. Choose how many rounds each player passes.</p>',[B('r1','One round each','primary'),B('r3','Three rounds each'),B('back','Back','ghost')].join(''),'Local match');
  else if(state==='ready'){const p=S.round%2;ov.innerHTML=card('Round '+(S.round+1)+' of '+2*S.rounds,'<p><b>Player '+(p+1)+'</b> passes with the arrows.</p><p><b>Player '+(2-p)+'</b> defends by dragging in the red zone.</p>',[B('go','Start','primary'),B('menu','Quit to menu','ghost')].join(''),'Get ready')}
  else if(state==='between'){const p=(S.round-1)%2;ov.innerHTML=card('A touch am!','<span class="flavor">Padi you don out</span><p>Player '+(p+1)+' got a streak of '+S.lastStreak+'.</p>',B('next','Next round','primary'),'Round over')}
  else if(state==='final'){const a=S.tot[0],b=S.tot[1];ov.innerHTML=card(a===b?'Draw':'Player '+(a>b?1:2)+' wins','<p>Player 1: <b>'+a+'</b> · Player 2: <b>'+b+'</b></p>',[B('again','Play again','primary'),B('menu','Menu','ghost')].join(''),'Match complete')}
  else if(state==='board'){
    const rows=S.board,seg='<div class="seg">'+B('rweek','This week',S.range==='week'?'on':'')+B('rall','All time',S.range==='all'?'on':'')+'</div>';
    const head=S.range==='week'
      ?'<div class="cup"><div class="cup-txt"><b>Weekly cup</b><span>Top this week and win '+CUP_PRIZE+'</span></div>'+
        (S.lastWinner?'<span class="cup-win">Last week<br>'+esc(S.lastWinner.nickname)+(S.lastWinner.tag?' <i class="tag">#'+esc(S.lastWinner.tag)+'</i>':'')+' · '+esc(Number(S.lastWinner.streak)||0)+'</span>':'')+'</div>'+
        '<p class="hint">'+weekRange()+' · resets Monday</p>'
      :'';
    let body;
    if(rows===null)body='<div class="spin"></div><p class="hint">Loading scores...</p>';
    else if(rows==='err')body='<p>Could not load the scoreboard.</p><p class="hint">Check your connection and try again.</p>';
    else if(!rows.length)body='<p>No scores yet. Be the first!</p>'+(S.range==='week'?'<p class="hint">Enter the cup after a run to appear here.</p>':'');
    else body='<div class="lb">'+rows.map((x,i)=>'<div><span class="rank">'+(i+1)+'.</span><span class="who">'+esc(x.nickname)+(x.tag?' <i class="tag">#'+esc(x.tag)+'</i>':'')+'</span><b>'+esc(Number(x.streak)||0)+'</b></div>').join('')+'</div>';
    ov.innerHTML=card('Scoreboard',head+seg+body,B('back','Back','ghost'),S.range==='week'?seasonLabel():'All time')}
  else if(state==='how')ov.innerHTML=card('How to play',
    '<div class="court"><span class="seat s0"></span><span class="seat s1"></span><span class="seat s2"></span><span class="seat s3"></span><span class="def"></span><span class="ball"></span></div>'+
    '<ol class="steps"><li>Pass the ball to any corner. Tap a teammate, swipe toward one, or press an arrow key.</li><li>The defender in the middle chases the ball and gets faster every 3 passes.</li><li>Keep passing to grow your streak. A touch means you are out.</li><li>With a friend? Choose 2 players: one passes, one defends in the red zone.</li></ol>',
    [B('play','Play solo','primary'),B('tutgo','Tutorial','ghost'),B('back','Back','ghost')].join(''),'Quick guide');
  else if(state==='installhelp')ov.innerHTML=card('Install Borfu',
    '<p>Add Borfu to your home screen for full-screen, offline play.</p>'+
    '<ol class="steps"><li>Open Borfu in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (square with an arrow).</li><li>Scroll down and tap <b>Add to Home Screen</b>.</li><li>Tap <b>Add</b>.</li></ol>'+
    '<p class="hint">On Android, open the browser menu and choose <b>Install app</b> or <b>Add to Home screen</b>. On desktop, use the install icon in the address bar.</p>',
    B('back','Done','primary'),'Install');
  else if(state==='settings')ov.innerHTML=card('Settings',
    '<div class="settings"><div class="fieldrow"><span>Sound</span>'+B('snd',S.mute?'Off':'On','small')+'</div>'+
    '<div class="fieldrow"><span>Controls</span>'+B('ctl',S.ctl==='stick'?'Joystick':'Arrow pad','small')+'</div>'+
    '<div class="fieldrow"><span>Control side</span>'+B('side',S.side==='left'?'Left':'Right','small')+'</div></div>'+
    '<p class="hint">Keyboard: arrow keys or WASD to pass, P or Esc to pause.</p>',
    B('back','Done','primary'),'Preferences');
  else if(state==='pause')ov.innerHTML=card('Paused','<p>Take a breath. The defender will wait.</p>',[B('resume','Resume','primary'),B('restart','Restart'),B('settings','Settings'),B('menu','Quit to menu','ghost')].join(''),'Game paused');
  else if(state==='over')ov.innerHTML=card('A touch am!',
    '<span class="flavor">Padi you don out</span><p>Streak <b>'+S.streak+'</b> · Best <b>'+S.best+'</b></p>'+
    challengeLine()+boardLine()+cupBlock(),
    [B('restart','Retry','primary'),B('share','Share streak'),(sbOn()?B('board','Scoreboard'):''),B('menu','Menu','ghost')].join(''),'Round over');
  else if(state==='cup'){
    ov.innerHTML=card('Enter the weekly cup',
      '<p>Top the weekly board by Sunday and win '+CUP_PRIZE+' on your network.</p>'+
      '<div class="cupform">'+
        '<input id="cupnick" maxlength="16" placeholder="Nickname" aria-label="Nickname" autocomplete="off" value="'+esc(S.name)+'">'+
        '<input id="cupphone" type="tel" inputmode="tel" maxlength="16" placeholder="Phone number" aria-label="Phone number" autocomplete="tel" value="'+esc(S.phone)+'">'+
        '<label class="consent"><input id="cupagree" type="checkbox"'+(S.cupAgree?' checked':'')+'> I am 18 or older, I live in Sierra Leone, and I accept the rules</label>'+
      '</div>'+cupMsg()+
      '<p class="hint">'+(S.phoneTail?'Last used ending '+esc(S.phoneTail)+'. ':'')+'Your number is only used to contact and pay the winner. It is never shown. <button type="button" id="privacylink" class="textlink">Privacy</button></p>',
      [B('cupsubmit','Enter','primary'),B('cuprules','Rules','ghost'),B('back','Back','ghost')].join(''),'Weekly cup');
  }
  else if(state==='rules'){
    const rulesActs=S.streak>=1?[B('cup','Enter the cup','primary'),B('privacy','Privacy','ghost'),B('back','Back','ghost')]:[B('play','Play solo','primary'),B('privacy','Privacy','ghost'),B('back','Back','ghost')];
    ov.innerHTML=card('Weekly cup rules',
      '<ul class="rules">'+
        '<li>Free to enter. No purchase necessary.</li>'+
        '<li>Open to Sierra Leone residents aged 18 or older only.</li>'+
        '<li>One entry per phone number per week. Play as often as you like; your best streak counts.</li>'+
        '<li>The week runs Monday 00:00 to Sunday 23:59, Freetown time.</li>'+
        '<li>Highest streak wins. Ties go to whoever reached the score first.</li>'+
        '<li>Each entry gets a short public tag (like #a3f1) so players with the same nickname can be told apart.</li>'+
        '<li>Prize: '+CUP_PRIZE+' (Orange Kolat, or the Africell/QCell equivalent) on the number you entered, subject to the operator\'s fair-use terms. No cash alternative.</li>'+
        '<li>If your number cannot take another bundle yet, we deliver at the next eligible time or send equivalent airtime.</li>'+
        '<li>The winner is contacted within 48 hours and must reply within 7 days, or the prize passes to the next eligible player.</li>'+
        '<li>Fake numbers, duplicate entries, or cheating mean disqualification.</li>'+
        '<li>We may pause or change the cup with notice.</li>'+
        '<li>Not affiliated with Orange, Africell, or QCell unless stated.</li>'+
        '<li>Your number is only used to contact and pay the winner. It is never published.</li>'+
        '<li>Read the <button type="button" id="privacylink" class="textlink">privacy notice</button> for what we keep and for how long.</li>'+
      '</ul>',
      rulesActs.join(''),'Weekly cup');
  }
  else if(state==='privacy'){
    ov.innerHTML=card('Privacy',privacyBody(),B('back','Back','ghost'),'Your data');
  }
  else if(state==='sharecard'){const img=cardData().url;cardBlob();ov.innerHTML=card('Share your streak',
    '<div class="sharecard"><img id="cardimg" src="'+img+'" alt="Borfu result card with a streak of '+S.streak+'"></div>'+
    '<p class="hint sharehint">Send the card to a friend, or save it and post it anywhere.</p>',
    [B('shareimg','Share','primary'),B('savecard','Save image'),B('cardback','Back','ghost')].join(''),'Result card')}
  else if(state==='msg')ov.innerHTML=card('Online','<p>'+esc(S.msg)+'</p>',(S.lastNet?B('nretry','Try again','primary'):'')+B('nleave','Back',S.lastNet?'ghost':'primary'),'Connection');
  else if(state==='online')ov.innerHTML=card('Play online','<p>Play with a friend on another phone. One of you creates a room and shares the code.</p>',[B('create','Create a room','primary'),B('joinroom','Join a room'),B('back','Back','ghost')].join(''),'Two phones');
  else if(state==='joinin')ov.innerHTML=card('Join a room','<p>Enter the 5-character code from your friend.</p><input id="code" maxlength="5" placeholder="Room code" aria-label="Room code" autocomplete="off" autocapitalize="characters">',[B('joingo','Join','primary'),B('nback','Back','ghost')].join(''),'Room code');
  else if(state==='lobby'&&N){
    let body,acts=[];
    if(N.host){body=N.peer?'<p><b>'+esc(N.peer)+'</b> joined. How many rounds should each of you pass?</p>':'<p>Waiting for a friend. Send them the code or invite link.</p>';
      if(N.peer)acts.push(B('n1','One round each','primary'),B('n3','Three rounds each'));
      acts.push(B('nshare','Invite a friend'))}
    else body=N.peer?'<p>Connected to <b>'+esc(N.peer)+'</b>. Waiting for the host to start...</p>':'<p>Looking for the room...</p>';
    acts.push(B('copy','Copy code'),B('nleave','Leave','ghost'));
    ov.innerHTML=card('Room '+esc(N.code),'<p class="pill">'+esc(N.code)+'</p>'+body,acts.join(''),'Online match')}
  else if(state==='netready'&&N){const p=N.round%2;ov.innerHTML=card('Round '+(N.round+1)+' of '+2*N.rounds,'<p><b>'+esc(N.names[p])+'</b> passes. <b>'+esc(N.names[1-p])+'</b> defends.</p><p>'+(S.auth?'You pass with the arrows.':'You defend: drag in the red zone.')+'</p><p class="hint">Get ready...</p>',B('nleave','Leave','ghost'),'Starting soon')}
  else if(state==='netbetween'&&N)ov.innerHTML=card('A touch am!','<span class="flavor">Padi you don out</span><p><b>'+esc(N.names[N.lastP])+'</b> got a streak of '+N.lastS+'.</p><p class="hint">Next round starting...</p>','','Round over');
  else if(state==='netfinal'&&N){const a=N.tot[0],b=N.tot[1];ov.innerHTML=card(a===b?'Draw':esc(N.names[a>b?0:1])+' wins','<p>'+esc(N.names[0])+': <b>'+a+'</b> · '+esc(N.names[1])+': <b>'+b+'</b></p>'+(N.host?'':'<p class="hint">Waiting for the host to start another game...</p>'),[N.host?B('n1','Play again','primary'):'',B('nleave','Menu','ghost')].join(''),'Match complete')}
  else ov.innerHTML='';
  const c=ov.querySelector('.card');
  if(c){try{c.focus({preventScroll:true})}catch(e){}}
}
function over(){
  if(S.mode==='net'){netOver();return}
  if(S.mode==='two'){const p=S.round%2;S.tot[p]+=S.streak;S.lastStreak=S.streak;S.round++;tone(180,.5,'sawtooth',.12,60);buzz(120);say('touch');setTimeout(()=>say('over'),1000);S.joy=null;show(S.round>=2*S.rounds?'final':'between');return}
  if(S.streak>S.best){S.best=S.streak;try{localStorage.setItem('borfu-best',S.best)}catch(e){}}
  recordRun(S.streak);
  if(S.mode==='one')sendCupCheckpoint();
  tone(180,.5,'sawtooth',.12,60);buzz(120);say('touch');setTimeout(()=>say('over'),1000);
  show('over');
  submit();
}
$('ov').onclick=e=>{
  const btn=e.target.closest('button'),id=btn?btn.id:'';
  if(netClick(id))return;
  if(id==='play'){startSolo()}
  else if(id==='daily'){startDaily()}
  else if(id==='tutgo')startTut();
  else if(id==='install'){doInstall();return}
  else if(id==='restart'){reset();show('play');beginCupRun()}
  else if(id==='two')show('setup');
  else if(id==='r1'||id==='r3'){S.mode='two';S.rounds=id==='r1'?1:3;S.round=0;S.tot=[0,0];reset();show('ready')}
  else if(id==='go')show('play');
  else if(id==='next'){reset();show('ready')}
  else if(id==='again'){S.round=0;S.tot=[0,0];reset();show('ready')}
  else if(id==='resume')show('play');
  else if(id==='how')show('how');
  else if(id==='settings'){S.settingsFrom=S.state;show('settings')}
  else if(id==='share')show('sharecard');
  else if(id==='shareimg')shareCard();
  else if(id==='savecard')saveCard();
  else if(id==='cardback')show('over');
  else if(id==='back')show(S.state==='settings'?(S.settingsFrom||'menu'):S.state==='cup'?(S.cupFrom||'over'):S.state==='rules'?(S.rulesFrom||'menu'):S.state==='privacy'?(S.privacyFrom||'menu'):'menu');
  else if(id==='cup'){S.cupFrom=S.state;S.cupDone=false;S.cupStatus=0;show('cup')}
  else if(id==='cupinfo'||id==='cuprules'){S.rulesFrom=S.state;show('rules')}
  else if(id==='privacy'||id==='privacylink'){S.privacyFrom=S.state;show('privacy')}
  else if(id==='cupsubmit')submitCup();
  else if(id==='board'){S.board=null;show('board');loadBoard()}
  else if(id==='rweek'||id==='rall'){S.range=id==='rweek'?'week':'all';S.board=null;show('board');loadBoard()}
  else if(id==='savenick'){const v=cleanName($('nick').value);if(v){S.name=v;try{localStorage.setItem('borfu-name',v)}catch(e){}show('over');submit()}}
  else if(id==='ctl'){S.ctl=S.ctl==='stick'?'arrows':'stick';try{localStorage.setItem('borfu-ctl',S.ctl)}catch(e){}show(S.state==='settings'?'settings':'pause')}
  else if(id==='snd'){S.mute=!S.mute;try{localStorage.setItem('borfu-mute',S.mute?'1':'0')}catch(e){}show(S.state)}
  else if(id==='side'){S.side=S.side==='left'?'right':'left';try{localStorage.setItem('borfu-side',S.side)}catch(e){}show(S.state==='settings'?'settings':'pause')}
  else if(id==='copy'&&N){try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(N.code).then(()=>toast('Room code copied')).catch(()=>toast(N.code));return}}catch(e){}toast(N.code)}
  else if(id==='menu'){reset();show('menu')}};
$('ov').addEventListener('keydown',e=>{
  if(e.key==='Enter'&&(e.target.id==='cupnick'||e.target.id==='cupphone')){e.preventDefault();submitCup()}
});
$('pb').onclick=()=>{say('oops');show('pause')};
$('turngo').onclick=()=>{$('turn').hidden=true};
const KEYS={ArrowUp:0,ArrowRight:1,ArrowDown:2,ArrowLeft:3,w:0,d:1,s:2,a:3};
addEventListener('keydown',e=>{
  if(document.activeElement&&document.activeElement.tagName==='INPUT')return;
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  if(k==='p'||k==='Escape'){
    if(TUT.on){if(k==='Escape'){e.preventDefault();endTut(true)}return}
    if(S.state==='play'&&S.mode!=='net'){e.preventDefault();say('oops');show('pause')}
    else if(S.state==='pause'){e.preventDefault();show('play')}
    else if(k==='Escape'){
      if(S.state==='sharecard'){e.preventDefault();show('over')}
      else if(S.state==='settings'){e.preventDefault();show(S.settingsFrom||'menu')}
      else if(S.state==='joinin'){e.preventDefault();show('online')}
      else if(S.state==='cup'){e.preventDefault();show(S.cupFrom||'over')}
      else if(S.state==='rules'){e.preventDefault();show(S.rulesFrom||'menu')}
      else if(S.state==='privacy'){e.preventDefault();show(S.privacyFrom||'menu')}
      else if(S.state==='how'||S.state==='board'||S.state==='setup'||S.state==='online'||S.state==='installhelp'){e.preventDefault();show('menu')}
    }
    return}
  if(e.repeat||S.state!=='play')return;
  const i=KEYS[k];if(i!=null){e.preventDefault();press(i)}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.state==='play'&&S.mode!=='net'&&!TUT.on)show('pause')});
function aim(x,y,sw){const h=P(S.holder);let best=-1,bs=-1e9;for(let i=0;i<4;i++){if(i===S.holder)continue;const p=P(i);let v;if(sw)v=((p.x-h.x)*sw.x+(p.y-h.y)*sw.y)/(Math.hypot(p.x-h.x,p.y-h.y)*Math.hypot(sw.x,sw.y));else v=-Math.hypot(p.x-x,p.y-y);if(v>bs){bs=v;best=i}}return best}
function goIdx(j){if(TUT.on)tutTap(-1,false);S.minD=1e9;thud();tone(note(S.streak),.12,'triangle',.1);S.flight={from:S.holder,to:j,t:0};for(const row of S.hist)for(let k=0;k<4;k++)row[k]*=.9;S.hist[S.holder][j]++;S.mark={i:j,t:.3};if(S.mode==='net')netSnap()}
const stick=$('stick'),knob=$('knob');let sid=null,armed=true;
function stickMove(e){const r=stick.getBoundingClientRect(),mx=r.left+r.width/2,my=r.top+r.height/2;let dx=e.clientX-mx,dy=e.clientY-my;const m=Math.hypot(dx,dy),max=r.width*.32||48,k=m>max?max/m:1;dx*=k;dy*=k;knob.style.transform='translate('+dx+'px,'+dy+'px)';const f=Math.min(1,m/max);
  let idx=-1;if(f>.35){idx=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);if(idx===S.holder)idx=-1}
  S.aim=idx;if(f<.5)armed=true;if(f>=.85&&armed&&idx>=0){armed=false;press(idx)}}
function stickEnd(e){if(e.pointerId!==sid)return;sid=null;S.aim=-1;knob.style.transform=''}
stick.addEventListener('pointerdown',e=>{e.preventDefault();sid=e.pointerId;try{stick.setPointerCapture(sid)}catch(err){}armed=true;stickMove(e)});
stick.addEventListener('pointermove',e=>{if(e.pointerId===sid)stickMove(e)});
stick.addEventListener('pointerup',stickEnd);stick.addEventListener('pointercancel',stickEnd);
function go(x,y,sw){if(S.mode==='net'&&!S.auth)return;if(TUT.on&&TUT.phase!=='try'&&TUT.phase!=='controls')return;const j=aim(x,y,sw);if(j>=0)goIdx(j)}
function press(i){if(S.state!=='play'||i===S.holder||(S.mode==='net'&&!S.auth))return;if(TUT.on&&TUT.phase!=='try'&&TUT.phase!=='controls')return;if(S.flight){S.q={j:i,t:1.2};return}goIdx(i)}
[['pu',0],['pr',1],['pd',2],['pl',3]].forEach(([id,i])=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();press(i)}));
let p0=null;
cv.addEventListener('pointerdown',e=>{
  if(Z.on&&S.state==='play'&&e.clientX>=Z.x&&e.clientY>=Z.y&&e.clientY<=Z.y+Z.h){S.joy={id:e.pointerId,ox:e.clientX,oy:e.clientY,vx:0,vy:0};try{cv.setPointerCapture(e.pointerId)}catch(err){}return}
  p0={x:e.clientX,y:e.clientY}});
cv.addEventListener('pointermove',e=>{const j=S.joy;if(!j||e.pointerId!==j.id)return;let vx=(e.clientX-j.ox)/38,vy=(e.clientY-j.oy)/38;const m=Math.hypot(vx,vy);if(m>1){vx/=m;vy/=m}else if(m<.1){vx=0;vy=0}j.vx=vx;j.vy=vy});
cv.addEventListener('pointercancel',e=>{p0=null;if(S.joy&&e.pointerId===S.joy.id)S.joy=null});
cv.addEventListener('pointerup',e=>{
  if(S.joy&&e.pointerId===S.joy.id){S.joy=null;return}
  if(!p0||S.state!=='play'){p0=null;return}
  const dx=e.clientX-p0.x,dy=e.clientY-p0.y,sw=Math.hypot(dx,dy)>30?{x:dx,y:dy}:null;p0=null;
  if(S.flight){S.q={x:e.clientX,y:e.clientY,sw:sw,t:1.2};return}
  go(e.clientX,e.clientY,sw);
});
function update(dt){
  if(S.state!=='play')return;
  if(!(dt>0)||!(R>0))return;
  if(dt>.05)dt=.05;
  if(TUT.on){tutUpdate(dt);return}
  if(S.mode==='net'&&!S.auth){netDef(dt);return}
  S.ms+=dt*1000;
  if(S.q){S.q.t-=dt;if(S.q.t<=0)S.q=null}
  if(S.mark)S.mark.t-=dt;
  if(S.flight){const f=S.flight,a=P(f.from),c=P(f.to),len=Math.hypot(c.x-a.x,c.y-a.y)||1;f.t+=dt*2.2*R/len;
    if(f.t>=1){S.holder=f.to;S.flight=null;S.streak++;$('sc').textContent=S.streak;lvlText();if(S.mode==='one'&&!TUT.on){S.passes.push(Math.round(S.ms));if(S.streak%5===0)sendCupCheckpoint();else if(!S.cupRun&&!cupRunMissing)ensureCupRun()}if(S.mode==='net')netSnap();tone(note(S.streak),.2,'sine',.14);buzz(12);if(S.minD<pr()*1.95){S.nuts++;toast('Under!');tone(300,.25,'sawtooth',.08,900);say('under')}else if(S.streak%5===0){toast('Supa pass!');tone(note(S.streak)*2,.4,'triangle',.1);say('supa')}S.react=Math.max(.05,.5-Math.floor(S.streak/3)*.08);if(S.q){const q=S.q;S.q=null;q.j!=null?(q.j!==S.holder&&goIdx(q.j)):go(q.x,q.y,q.sw)}}}
  if(S.mode==='two'||S.mode==='net'){const bp=ballPos();let dx0=cx+S.du*R,dy0=cy+S.dv*R;
    if(S.mode==='net'){const a=Math.min(1,dt*12);dx0+=(cx+S.tdu*R-dx0)*a;dy0+=(cy+S.tdv*R-dy0)*a}
    else{const a=Math.min(1,dt*14);S.jx+=((S.joy?S.joy.vx:0)-S.jx)*a;S.jy+=((S.joy?S.joy.vy:0)-S.jy)*a;dx0+=S.jx*J2*R*dt;dy0+=S.jy*J2*R*dt}
    const k=Math.hypot(dx0-cx,dy0-cy);if(k>R*1.05){dx0=cx+(dx0-cx)/k*R*1.05;dy0=cy+(dy0-cy)/k*R*1.05}
    S.du=(dx0-cx)/R;S.dv=(dy0-cy)/R;
    if(S.flight)S.minD=Math.min(S.minD,Math.hypot(bp.x-dx0,bp.y-dy0));
    if(S.mode==='net'){S.netT+=dt;if(S.netT>=.1){S.netT=0;netSnap()}}
    if(Math.hypot(bp.x-dx0,bp.y-dy0)<(S.flight?pr()*1.55:pr()*1.65))over();
    return}
  const bp=ballPos();let dx0=cx+S.du*R,dy0=cy+S.dv*R,tx=bp.x,ty=bp.y;const lvN=Math.floor(S.streak/3),lvl=Math.min(1,lvN/5);
  const lane=h=>{let bj=-1,bs=-1;const a=P(h);for(let j=0;j<4;j++){if(j===h)continue;const q=P(j),open=Math.hypot((q.x+a.x)/2-dx0,(q.y+a.y)/2-dy0)/R,v=S.hist[h][j]*(.5+lvl)+lvl*open;if(v>bs){bs=v;bj=j}}const q=P(bj);return{x:(q.x+a.x)/2,y:(q.y+a.y)/2}};
  if(S.flight){const c=P(S.flight.to),k=.35+.65*lvl;tx+=(c.x-bp.x)*k;ty+=(c.y-bp.y)*k;
    if(S.streak>=3&&S.flight.t>.6){const m=lane(S.flight.to),w=.3+.5*lvl;tx+=(m.x-tx)*w;ty+=(m.y-ty)*w}}
  else if(S.streak>=3){const m=lane(S.holder),mix=.25+.6*lvl;tx=bp.x+(m.x-bp.x)*mix;ty=bp.y+(m.y-bp.y)*mix}
  if(S.stall>.6){S.react=0;S.stall=0;tx=bp.x;ty=bp.y}
  if(S.react>0){S.react-=dt;tx=dx0;ty=dy0}
  if(S.flight)S.minD=Math.min(S.minD,Math.hypot(bp.x-dx0,bp.y-dy0));
  const sp=Math.min(.5+lvN*.2,3.5)*R*dt,dx=tx-dx0,dy=ty-dy0,dist=Math.hypot(dx,dy)||1,m=Math.min(sp,dist);
  const ox=dx0,oy=dy0;dx0+=dx/dist*m;dy0+=dy/dist*m;S.du=(dx0-cx)/R;S.dv=(dy0-cy)/R;
  if(!isFinite(S.du)||!isFinite(S.dv)){S.du=0;S.dv=0;dx0=cx;dy0=cy}
  if(Math.hypot(dx0-ox,dy0-oy)<.002*R&&Math.hypot(bp.x-dx0,bp.y-dy0)>.4*R)S.stall+=dt;else S.stall=0;
  const r=S.flight?pr()*1.55:pr()*1.65;
  if(Math.hypot(bp.x-dx0,bp.y-dy0)<r)over();
}
function disc(x,y,r,fill,stroke,w){ctx.beginPath();ctx.arc(x,y,r,0,7);if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.lineWidth=w||3;ctx.strokeStyle=stroke;ctx.stroke()}}
function draw(){
  ['pu','pr','pd','pl'].forEach((id,i)=>$(id).classList.toggle('off',i===S.holder));
  const bg=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(W,H)*.72);
  bg.addColorStop(0,'#29313a');bg.addColorStop(1,PAL.field);
  ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
  ctx.strokeStyle=PAL.grid;ctx.lineWidth=1;for(let x=cx%72;x<W;x+=72){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,H);ctx.stroke()}for(let y=cy%72;y<H;y+=72){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(W,y);ctx.stroke()}
  disc(cx,cy,R,'rgba(246,241,231,.055)');
  ctx.setLineDash([10,10]);disc(cx,cy,R,null,'rgba(246,241,231,.72)');ctx.setLineDash([]);
  const r=pr();
  for(let i=0;i<4;i++){const p=P(i);disc(p.x,p.y,r,PAL.text,PAL.ink);if(i===S.holder&&!S.flight)disc(p.x,p.y,r+6,null,PAL.accent)}
  if(S.aim>=0&&S.aim!==S.holder&&S.state==='play'){const a=P(S.aim);ctx.setLineDash([5,5]);disc(a.x,a.y,r+12,null,'rgba(246,241,231,.95)',3);ctx.setLineDash([])}
  if(S.mark&&S.mark.t>0){const m=P(S.mark.i);disc(m.x,m.y,r+8,null,PAL.accent)}
  disc(cx+S.du*R,cy+S.dv*R,r*1.05,PAL.danger,PAL.ink);
  const b=ballPos();disc(b.x,b.y,r*.5,PAL.accent,PAL.ink,2);
  if(Z.on&&S.state==='play'){
    const mx=Z.x+Z.w/2,my=Z.y+Z.h/2,jr=clamp(Z.w*.16,18,30);
    ctx.beginPath();if(ctx.roundRect)ctx.roundRect(Z.x,Z.y,Z.w,Z.h,18);else ctx.rect(Z.x,Z.y,Z.w,Z.h);
    ctx.fillStyle='rgba(239,91,76,.12)';ctx.fill();ctx.lineWidth=2;ctx.strokeStyle='rgba(239,91,76,.55)';ctx.stroke();
    ctx.textAlign='center';ctx.fillStyle='rgba(246,241,231,.9)';ctx.font='700 14px system-ui,sans-serif';ctx.fillText('DEFENDER',mx,Z.y+28);
    const jx=S.joy?S.joy.ox:mx,jy=S.joy?S.joy.oy:my;
    disc(jx,jy,jr,null,'rgba(246,241,231,.45)',2);
    disc(jx+(S.joy?S.joy.vx*jr:0),jy+(S.joy?S.joy.vy*jr:0),jr*.43,'rgba(246,241,231,.8)');
    if(!S.joy){ctx.font='12px system-ui,sans-serif';ctx.fillStyle='rgba(246,241,231,.7)';ctx.fillText('drag to move',mx,my+Z.h*.3)}
  }
}
function zoneOn(){return S.mode==='two'||(S.mode==='net'&&!S.auth)}
const NETCH='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randBytes(n){const a=new Uint8Array(n);if(window.crypto&&crypto.getRandomValues)crypto.getRandomValues(a);else for(let i=0;i<n;i++)a[i]=Math.floor(Math.random()*256);return a}
function genCode(){let c='';const a=randBytes(16);for(let i=0;i<5;i++)c+=NETCH[a[i]%NETCH.length];return c}
function netToken(){return Array.from(randBytes(16),b=>b.toString(16).padStart(2,'0')).join('')}
function netTokOk(t){return typeof t==='string'&&/^[a-f0-9]{32}$/.test(t)}
const myName=()=>S.name||(N&&N.host?'Host':'Guest');
function netSend(o){try{if(CH&&N){o.k=N.tok;CH.send({type:'broadcast',event:'m',payload:o})}}catch(e){}}
function netClose(){try{if(CH&&CLI)CLI.removeChannel(CH)}catch(e){}CH=null;CLI=null;N=null}
function netFail(t){netClose();S.mode='one';S.joy=null;S.msg=t;show('msg')}
function netLeave(){netSend({t:'bye'});netClose();S.lastNet=null;S.mode='one';S.joy=null;reset();show('menu')}
function loadSb(ok,fail){if(typeof supabase!=='undefined')return ok();try{const sc=document.createElement('script');sc.src='vendor/supabase.js';sc.onload=()=>typeof supabase!=='undefined'?ok():fail();sc.onerror=fail;document.head.appendChild(sc)}catch(e){fail()}}
function netOpen(code,host){
  netClose();S.room='';S.lastNet={code:code,host:host};N={code:code,host:host,idx:host?0:1,peer:'',peerTok:'',tok:netToken(),names:['Host','Guest'],rounds:1,round:0,tot:[0,0],done:-1,lastS:0,lastP:0,rx:Date.now(),pt:0,goAt:0,t0:Date.now()};
  S.mode='net';S.auth=true;S.msg='Connecting...';show('msg');
  loadSb(()=>{
    try{CLI=supabase.createClient(SB.url,SB.key,{auth:{persistSession:false,autoRefreshToken:false},realtime:{params:{eventsPerSecond:25}}});
      CH=CLI.channel('borfu-'+code,{config:{broadcast:{self:false,ack:false}}});
      CH.on('broadcast',{event:'m'},p=>netRecv(p&&p.payload)).subscribe(st=>{
        if(!N)return;
        if(st==='SUBSCRIBED'){N.t0=Date.now();netSend({t:'hi',n:myName(),h:host?1:0});show('lobby')}
        else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT')netFail('Could not connect to the room.')})
    }catch(e){netFail('Could not connect to the room.')}
  },()=>netFail('Could not load online play. Check your internet and try again.'))}
function netRecv(m){
  if(!N||!m||typeof m!=='object')return;
  if(m.t==='hi'){
    if(!netTokOk(m.k))return;
    const n=cleanName(m.n)||(m.h?'Host':'Guest');
    if(N.host){
      if(m.h)return;
      if(N.peerTok&&m.k!==N.peerTok)return;
      N.peerTok=m.k;N.peer=n;N.names=[myName(),n];N.rx=Date.now();netSend({t:'hi',n:myName(),h:1});
    }else if(m.h){
      if(N.peerTok&&m.k!==N.peerTok)return;
      N.peerTok=m.k;N.peer=n;N.names=[n,myName()];N.rx=Date.now();
    }else return;
    if(S.state==='lobby')show('lobby');
    return;
  }
  if(!N.peerTok||m.k!==N.peerTok)return;
  N.rx=Date.now();
  if(m.t==='go'){if(!N.host)netGo(m.r|0,m.rounds===3?3:1)}
  else if(m.t==='st'){if(S.mode==='net'&&!S.auth&&S.state==='play'){
      const f=m.f;if(f&&f.length===3&&f[0]>=0&&f[0]<4&&f[1]>=0&&f[1]<4){if(!(S.flight&&S.flight.from===f[0]&&S.flight.to===f[1]&&Math.abs(S.flight.t-f[2])<.2))S.flight={from:f[0]|0,to:f[1]|0,t:+f[2]||0}}else S.flight=null;
      if(m.h>=0&&m.h<4)S.holder=m.h|0;const st=Math.min(999,Math.max(0,m.s|0));if(st!==S.streak){S.streak=st;$('sc').textContent=st}}}
  else if(m.t==='df'){if(S.mode==='net'&&S.auth){const u=+m.u,v=+m.v;if(isFinite(u)&&isFinite(v)){S.tdu=Math.max(-1.1,Math.min(1.1,u));S.tdv=Math.max(-1.1,Math.min(1.1,v))}}}
  else if(m.t==='end'){
    const passer=N.round%2===N.idx;
    const score=Math.min(999,Math.max(0,m.s|0));
    if(!passer&&m.r===N.round&&m.r!==N.done&&score<=S.streak+2)netEnd(m.r,score);
  }
  else if(m.t==='bye')netFail('Your friend left the match.')}
function netGo(r,rounds){if(!N)return;if(r===0){N.tot=[0,0];N.done=-1}N.round=r;N.rounds=rounds;N.goAt=Date.now()+2500;S.mode='net';S.auth=(r%2===N.idx);S.joy=null;reset();show('netready')}
function netSnap(){netSend({t:'st',h:S.holder,f:S.flight?[S.flight.from,S.flight.to,+S.flight.t.toFixed(3)]:null,s:S.streak})}
function netOver(){const r=N.round,s=S.streak;for(let i=0;i<3;i++)setTimeout(()=>netSend({t:'end',r:r,s:s}),i*250);netEnd(r,s)}
function netEnd(r,s){if(!N||r===N.done)return;N.done=r;const p=r%2;N.tot[p]+=s;N.lastS=s;N.lastP=p;S.joy=null;
  tone(180,.5,'sawtooth',.12,60);buzz(120);say('touch');setTimeout(()=>say('over'),1000);
  if(r+1>=2*N.rounds)show('netfinal');
  else{show('netbetween');if(N.host)setTimeout(()=>{if(N&&S.state==='netbetween'&&N.done===r){netSend({t:'go',r:r+1,rounds:N.rounds});netGo(r+1,N.rounds)}},3000)}}
function netDef(dt){
  if(S.flight){const f=S.flight,a=P(f.from),c=P(f.to),len=Math.hypot(c.x-a.x,c.y-a.y)||1;f.t=Math.min(.98,f.t+dt*2.2*R/len)}
  let dx0=cx+S.du*R,dy0=cy+S.dv*R;const a=Math.min(1,dt*14);S.jx+=((S.joy?S.joy.vx:0)-S.jx)*a;S.jy+=((S.joy?S.joy.vy:0)-S.jy)*a;dx0+=S.jx*J2*R*dt;dy0+=S.jy*J2*R*dt;
  const k=Math.hypot(dx0-cx,dy0-cy);if(k>R*1.05){dx0=cx+(dx0-cx)/k*R*1.05;dy0=cy+(dy0-cy)/k*R*1.05}
  S.du=(dx0-cx)/R;S.dv=(dy0-cy)/R;if(!isFinite(S.du)||!isFinite(S.dv)){S.du=0;S.dv=0}
  S.netT+=dt;if(S.netT>=.083){S.netT=0;netSend({t:'df',u:+S.du.toFixed(3),v:+S.dv.toFixed(3)})}}
function netInvite(){if(!N)return;const url=location.origin+location.pathname.replace(/index\.html$/,'')+'?room='+N.code,t='Play Borfu with me online! Room code: '+N.code;
  try{if(navigator.share){navigator.share({title:'Borfu',text:t,url:url}).catch(()=>{});return}}catch(e){}
  window.open('https://wa.me/?text='+encodeURIComponent(t+' '+url),'_blank')}
function netClick(id){
  if(id==='online'){show('online');return true}
  if(id==='create'){netOpen(genCode(),true);return true}
  if(id==='joinroom'){show('joinin');return true}
  if(id==='joingo'){const c=String($('code').value||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);if(c.length===5)netOpen(c,false);else{S.msg='Enter the 5-character room code.';show('msg')}return true}
  if(id==='joinlink'){netOpen(S.room,false);return true}
  if(id==='n1'||id==='n3'){if(N&&N.host&&N.peer){const rounds=id==='n1'?1:3;netSend({t:'go',r:0,rounds:rounds});netGo(0,rounds)}return true}
  if(id==='nshare'){netInvite();return true}
  if(id==='nleave'){netLeave();return true}
  if(id==='nretry'){const l=S.lastNet;if(l)netOpen(l.code,l.host);else show('menu');return true}
  if(id==='nback'){show('online');return true}
  return false}
function netTick(){
  if(!N)return;const t=Date.now();
  if(t-N.pt>2000){N.pt=t;netSend({t:'ping'})}
  if(S.state==='netready'&&t>=N.goAt){N.rx=t;show('play');return}
  const live=S.state==='play'||S.state==='netready'||S.state==='netbetween'||(S.state==='lobby'&&N.peer);
  if(live&&t-N.rx>10000)netFail('Lost connection to your friend.');
  else if(S.state==='lobby'&&!N.host&&!N.peer&&t-N.t0>12000)netFail('No one is in that room. Check the code.')}
setInterval(netTick,400);
addEventListener('beforeunload',()=>{if(N)netSend({t:'bye'})});
function loop(t){const dt=Math.min(.05,(t-S.last)/1000||0);S.last=t;update(dt);if(S.state==='play'||dirty){draw();dirty=false}requestAnimationFrame(loop)}
try{if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{})}catch(e){}
if(boot==='play'){S.mode='one';reset()}
else if(boot==='two'){S.mode='two';S.rounds=1;S.round=0;S.tot=[0,0];reset();boot='ready'}
else if(boot==='board')S.board=null;
addEventListener('resize',size);size();show(boot);if(boot==='play'&&!tutSeen&&!S.best)startTut();else if(boot==='play')beginCupRun();if(boot==='board')loadBoard();requestAnimationFrame(loop);
