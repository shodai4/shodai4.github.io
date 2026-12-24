"use strict";
const $=s=>document.querySelector(s);
const KEY="aikentei_a_v1";
const CATS=["数学","プログラミング","AI"];
const QS=window.QUESTIONS.map((q,i)=>({...q,id:i}));
let S=load();
function defaults(){return{xp:0,badges:[],sound:true,streak:{last:"",count:0},daily:{date:"",answered:0,correct:0,maxCombo:0},dailyLog:{},perQ:{},totals:{answered:0,correct:0},mockBest:null,mockCount:0,textbook:{read:{},done:{}},memos:{}}};
function load(){try{const r=localStorage.getItem(KEY);if(r)return Object.assign(defaults(),JSON.parse(r));}catch(e){}return defaults();}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
function today(){const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");}
function levelOf(xp){return Math.floor(Math.sqrt(xp/100))+1;}
function levelProgress(xp){const l=levelOf(xp),cur=Math.pow(l-1,2)*100,next=Math.pow(l,2)*100;return Math.min(100,Math.round((xp-cur)/(next-cur)*100));}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

/* 効果音 */
let AC=null;
function beep(freq,dur,type){if(!S.sound)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.type=type||"sine";o.frequency.value=freq;g.gain.setValueAtTime(.15,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+dur);o.connect(g).connect(AC.destination);o.start();o.stop(AC.currentTime+dur);}catch(e){}}
function sndGood(combo){beep(660+Math.min(combo,10)*40,.15);setTimeout(()=>beep(990+Math.min(combo,10)*40,.2),90);}
function sndBad(){beep(180,.3,"sawtooth");}
function sndFanfare(){[523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.25),i*130));}

/* 紙吹雪 */
function confetti(n){const c=$("#confetti"),x=c.getContext("2d");c.width=innerWidth;c.height=innerHeight;
  const cols=["#ffd23f","#2ee66b","#4dc3ff","#ff5470","#c39bff"];
  const ps=Array.from({length:n||80},()=>({x:Math.random()*c.width,y:-20-Math.random()*c.height*.4,w:6+Math.random()*7,h:8+Math.random()*8,vy:2.5+Math.random()*3.5,vx:-1.5+Math.random()*3,r:Math.random()*Math.PI,vr:-.15+Math.random()*.3,col:cols[Math.floor(Math.random()*cols.length)]}));
  let t=0;(function anim(){x.clearRect(0,0,c.width,c.height);ps.forEach(p=>{p.x+=p.vx;p.y+=p.vy;p.r+=p.vr;x.save();x.translate(p.x,p.y);x.rotate(p.r);x.fillStyle=p.col;x.fillRect(-p.w/2,-p.h/2,p.w,p.h);x.restore();});if(++t<110)requestAnimationFrame(anim);else x.clearRect(0,0,c.width,c.height);})();}

let toastTimer=null;
function toast(msg){const t=$("#toast");t.textContent=msg;t.classList.remove("hidden");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.add("hidden"),2600);}

/* バッジ */
const BADGES=[
 {id:"first",name:"🌱 初めの一歩",desc:"1問解く",test:()=>S.totals.answered>=1},
 {id:"q50",name:"🔥 50問突破",desc:"累計50問",test:()=>S.totals.answered>=50},
 {id:"q200",name:"💪 200問突破",desc:"累計200問",test:()=>S.totals.answered>=200},
 {id:"combo5",name:"⚡ コンボ5",desc:"5連続正解",test:()=>S.daily.maxCombo>=5||(S.bestCombo||0)>=5},
 {id:"combo10",name:"🌋 コンボ10",desc:"10連続正解",test:()=>(S.bestCombo||0)>=10},
 {id:"streak3",name:"📅 3日連続",desc:"3日連続学習",test:()=>S.streak.count>=3},
 {id:"streak7",name:"🗓 7日連続",desc:"7日連続学習",test:()=>S.streak.count>=7},
 {id:"lv5",name:"⭐ Lv5",desc:"レベル5到達",test:()=>levelOf(S.xp)>=5},
 {id:"lv10",name:"👑 Lv10",desc:"レベル10到達",test:()=>levelOf(S.xp)>=10},
 {id:"mock1",name:"🏆 模試完走",desc:"模擬試験を最後まで",test:()=>S.mockCount>=1},
 {id:"mockpass",name:"🎓 模試合格",desc:"模擬試験70%以上",test:()=>S.mockBest!==null&&S.mockBest>=70},
 {id:"allcat",name:"🧭 全分野制覇",desc:"3分野すべて正解経験",test:()=>CATS.every(c=>QS.some(q=>q.cat===c&&(S.perQ[q.id]||{}).correct>0))},
];
function checkBadges(){let got=[];BADGES.forEach(b=>{if(!S.badges.includes(b.id)&&b.test()){S.badges.push(b.id);got.push(b);}});
  if(got.length){save();confetti(120);sndFanfare();toast("バッジ獲得！ "+got.map(b=>b.name).join(" "));}}


/* 解説レンダリング：見出し・段落分け・図 */
function renderExp(q){
  const labels={"正解の理由":"✅ 正解の理由","他が違う理由":"🔍 他が違う理由","覚え方":"💡 覚え方"};
  const cls={"正解の理由":"","他が違う理由":" why","覚え方":" mem"};
  const parts=String(q.exp||"").split("\n").filter(Boolean);
  let html="",figDone=false;
  parts.forEach(part=>{
    const m=part.match(/^(正解の理由|他が違う理由|覚え方)：([\s\S]*)$/);
    const head=m?labels[m[1]]:"解説", body=m?m[2]:part, c=m?cls[m[1]]:"";
    const sents=body.split("。").map(x=>x.trim()).filter(Boolean);
    html+='<div class="exp-sec'+c+'"><h3>'+head+'</h3>'+sents.map(x=>"<p>"+esc(x)+"。</p>").join("")+"</div>";
    if(!figDone&&q.fig){html+='<div class="fig">'+q.fig+"</div>";figDone=true;}
  });
  if(!figDone&&q.fig)html+='<div class="fig">'+q.fig+"</div>";
  return html;
}


/* メモ */
function memos(){if(!S.memos)S.memos={};return S.memos;}
function memoBoxHtml(key,label){
  const m=memos()[key];
  return '<div class="memo-box"><label>📝 メモ'+(label?"（"+esc(label)+"）":"")+'</label>'+
    '<textarea class="memo-input" data-memo-key="'+esc(key)+'" rows="3" placeholder="気づいたこと・覚え方を書いておこう（自動保存）">'+esc(m?m.text:"")+"</textarea>"+
    '<div class="memo-status">'+(m&&m.text?"保存済み":"")+"</div></div>";
}
function bindMemoBoxes(root){
  (root||document).querySelectorAll(".memo-input").forEach(ta=>{
    ta.oninput=()=>{
      const key=ta.dataset.memoKey,text=ta.value;
      if(text.trim())memos()[key]={text,updated:Date.now()};else delete memos()[key];
      save();
      const st=ta.parentElement.querySelector(".memo-status");
      if(st)st.textContent=text.trim()?"保存済み ✓":"";
    };
  });
}
function memoCount(){return Object.values(memos()).filter(m=>m&&m.text&&m.text.trim()).length;}

/* 解答後に関連テキストを貼り付け表示 */
function chapterFor(q){return TEXTBOOK.find(ch=>ch.cat===q.cat&&ch.unit===q.unit);}
function stripHtml(s){return String(s).replace(/<[^>]*>/g," ");}
function bestPageIndex(ch,q){
  const src=q.q+" "+stripHtml(q.exp||"");
  const terms=GLOSSARY.filter(g=>g.chapterId===ch.id&&src.includes(g.term)).map(g=>g.term);
  let best=0,bestScore=-1;
  ch.pages.forEach((pg,i)=>{
    const body=stripHtml(pg.h+" "+pg.body);
    let score=0;
    terms.forEach(t=>{if(body.includes(t))score+=3;if(pg.h.includes(t))score+=3;});
    /* 問題文の2文字連なりとの重なり */
    const seen=new Set();
    for(let j=0;j+1<q.q.length;j++){const bg=q.q.slice(j,j+2);if(seen.has(bg))continue;seen.add(bg);if(body.includes(bg))score+=0.05;}
    if(score>bestScore){bestScore=score;best=i;}
  });
  return best;
}
function relatedTextHtml(q){
  const ch=chapterFor(q);if(!ch)return "";
  const pi=bestPageIndex(ch,q),pg=ch.pages[pi];
  return '<details class="related-text"><summary>📖 関連テキスト：'+esc(ch.title)+"（"+(pi+1)+"/"+ch.pages.length+"ページ）</summary>"+
    '<div class="related-body"><h3>'+esc(pg.h)+"</h3>"+pg.body+"</div>"+
    '<button class="related-open" data-chapter="'+esc(ch.id)+'" data-page="'+pi+'">この章をテキストで開く →</button>'+
    '<details class="related-all" data-chapter="'+esc(ch.id)+'"><summary>章の全ページを読む（'+ch.pages.length+"ページ）</summary><div class=\"related-all-body\"></div></details>"+
    "</details>";
}
function bindRelated(root){
  (root||document).querySelectorAll(".related-open").forEach(b=>{
    b.onclick=()=>openChapter(b.dataset.chapter,Number(b.dataset.page));
  });
  (root||document).querySelectorAll(".related-all").forEach(d=>{
    d.ontoggle=()=>{
      if(!d.open||d.dataset.loaded)return;
      const ch=TEXTBOOK.find(c=>c.id===d.dataset.chapter);if(!ch)return;
      d.querySelector(".related-all-body").innerHTML=ch.pages.map((pg,i)=>
        '<div class="related-body"><div class="related-pageno">'+(i+1)+" / "+ch.pages.length+'ページ</div><h3>'+esc(pg.h)+"</h3>"+pg.body+"</div>"
      ).join("");
      d.dataset.loaded="1";
    };
  });
}

/* ホーム描画 */
function catAcc(cat){let a=0,c=0;QS.filter(q=>q.cat===cat).forEach(q=>{const p=S.perQ[q.id];if(p){a+=p.seen;c+=p.correct;}});return a?Math.round(c/a*100)+"% ("+c+"/"+a+")":"未挑戦";}
function dueQuestions(){const now=Date.now();return QS.filter(q=>{const p=S.perQ[q.id];return p&&p.due&&p.due<=now;});}
function renderHome(){
  $("#st-level").textContent=levelOf(S.xp);$("#st-xp").textContent=S.xp;
  $("#st-streak").textContent=S.streak.count+"日";
  $("#xpfill").style.width=levelProgress(S.xp)+"%";
  $("#sound-btn").textContent=S.sound?"🔊":"🔇";
  CATS.forEach(c=>{$("#acc-"+c).textContent=catAcc(c);});
  const due=dueQuestions().length;
  $("#review-count").textContent=due?("（"+due+"問たまってる）"):"（今はなし）";
  if(S.daily.date!==today())S.daily={date:today(),answered:0,correct:0,maxCombo:0};
  const ms=[
    {label:"今日10問解く",cur:S.daily.answered,goal:10},
    {label:"今日7問正解する",cur:S.daily.correct,goal:7},
    {label:"今日コンボ5を出す",cur:S.daily.maxCombo,goal:5},
  ];
  $("#missions").innerHTML=ms.map(m=>'<li class="'+(m.cur>=m.goal?"done":"")+'">'+(m.cur>=m.goal?"✅":"⬜")+" "+m.label+"　"+Math.min(m.cur,m.goal)+"/"+m.goal+"</li>").join("");
  const tp=textProgress();
  $("#text-progress").textContent="読了 "+tp.done+"/"+tp.total+"章（"+tp.pagesRead+"/"+tp.pagesTotal+"ページ）・例え話でイメージをつかんでから演習へ";
  $("#memo-count").textContent=memoCount()?("（"+memoCount()+"件）"):"";
  $("#badges").innerHTML=BADGES.map(b=>'<span class="badge'+(S.badges.includes(b.id)?" got":"")+'" title="'+esc(b.desc)+'">'+b.name+"</span>").join("");
}
function show(view){["home","quiz","result","records","textlist","textchapter","glossary","memos"].forEach(v=>$("#view-"+v).classList.toggle("hidden",v!==view));window.scrollTo(0,0);}

/* 出題 */
let session=null;
function weaknessScore(q){const p=S.perQ[q.id];if(!p||!p.seen)return 2;const acc=p.correct/p.seen;return (1-acc)*3+(Date.now()-p.last>864e5?0.5:0);}
function pickDopa(n){return shuffle(QS).sort((a,b)=>weaknessScore(b)-weaknessScore(a)).slice(0,n);}
function startSession(mode,questions){
  if(!questions.length){toast("出題できる問題が今はないよ");return;}
  session={mode,qs:questions,idx:0,combo:0,correct:0,answers:[],timer:null,remain:3600};
  show("quiz");
  const timer=$("#quiz-timer");
  if(mode==="mock"){timer.classList.remove("hidden");updateTimer();
    session.timer=setInterval(()=>{session.remain--;updateTimer();if(session.remain<=0){clearInterval(session.timer);finishSession(true);}},1000);
  }else timer.classList.add("hidden");
  renderQuestion();
}
function updateTimer(){const m=Math.floor(session.remain/60),s=session.remain%60;const t=$("#quiz-timer");t.textContent="⏱ "+m+":"+String(s).padStart(2,"0");t.classList.toggle("low",session.remain<300);}
function renderQuestion(){
  const q=session.qs[session.idx];
  $("#quiz-progress").textContent=(session.idx+1)+" / "+session.qs.length+"問";
  $("#q-meta").textContent=q.cat+"｜"+q.unit;
  $("#q-text").textContent=q.q;
  $("#feedback").className="hidden";$("#btn-next").classList.add("hidden");
  renderCombo();
  const box=$("#choices");box.innerHTML="";
  q.choices.forEach((ch,i)=>{const b=document.createElement("button");b.className="choice";b.textContent="ABCD"[i]+". "+ch;b.onclick=()=>answer(i,b);box.appendChild(b);});
}
function renderCombo(){const c=$("#combo");
  if(session.combo>=5){c.textContent="🔥 フィーバー！ "+session.combo+"コンボ XP2倍";c.className="fever";}
  else if(session.combo>=2){c.textContent="⚡ "+session.combo+"コンボ";c.className="";}
  else{c.textContent="";c.className="";}}
function touchStreak(){const t=today();if(S.streak.last===t)return;
  const y=new Date(Date.now()-864e5);const ys=y.getFullYear()+"-"+String(y.getMonth()+1).padStart(2,"0")+"-"+String(y.getDate()).padStart(2,"0");
  S.streak.count=(S.streak.last===ys)?S.streak.count+1:1;S.streak.last=t;}
function answer(i,btn){
  const q=session.qs[session.idx];const ok=i===q.a;
  document.querySelectorAll(".choice").forEach((b,j)=>{b.disabled=true;if(j===q.a)b.classList.add("correct");else if(j===i)b.classList.add("wrong");});
  session.answers.push({q,choice:i,ok});
  /* 記録 */
  touchStreak();
  if(S.daily.date!==today())S.daily={date:today(),answered:0,correct:0,maxCombo:0};
  S.daily.answered++;S.totals.answered++;
  const log=S.dailyLog[today()]||(S.dailyLog[today()]={answered:0,correct:0});log.answered++;
  const p=S.perQ[q.id]||(S.perQ[q.id]={seen:0,correct:0,last:0,interval:0,due:0});
  p.seen++;p.last=Date.now();
  let gained=0,bonus=0;
  if(ok){session.correct++;S.daily.correct++;S.totals.correct++;log.correct++;p.correct++;
    session.combo++;S.daily.maxCombo=Math.max(S.daily.maxCombo,session.combo);S.bestCombo=Math.max(S.bestCombo||0,session.combo);
    gained=10+session.combo*2;
    if(Math.random()<0.2){bonus=5+Math.floor(Math.random()*21);gained+=bonus;}
    if(session.combo>=5)gained*=2;
    /* 忘却曲線: 1→3→7→14→30日 */
    const steps=[1,3,7,14,30];const cur=steps.indexOf(p.interval);
    p.interval=steps[Math.min(cur+1,steps.length-1)]||1;
    p.due=Date.now()+p.interval*864e5;
    sndGood(session.combo);if(session.combo>=5||bonus)confetti(session.combo>=10?140:70);
  }else{session.combo=0;p.interval=0;p.due=Date.now()+864e5;sndBad();}
  S.xp+=gained;save();checkBadges();renderCombo();
  const fb=$("#feedback");fb.className=ok?"good":"bad";
  fb.innerHTML='<div class="exp-head"><b>'+(ok?"⭕ 正解！ +"+gained+"XP"+(bonus?"（ボーナス+"+bonus+"）":""):"❌ 不正解… 正解は "+"ABCD"[q.a])+"</b></div>"+renderExp(q)+relatedTextHtml(q)+memoBoxHtml("q:"+q.id,q.cat+"｜"+q.unit);
  bindRelated(fb);bindMemoBoxes(fb);
  const next=$("#btn-next");next.classList.remove("hidden");
  next.textContent=session.idx+1>=session.qs.length?"結果を見る 🏁":"次へ →";
  next.focus();
}
function finishSession(timeUp){
  if(session.timer)clearInterval(session.timer);
  const total=session.qs.length,answered=session.answers.length;
  const pct=total?Math.round(session.correct/total*100):0;
  let title="おつかれさま！";
  if(session.mode==="mock"){S.mockCount++;S.mockBest=S.mockBest===null?pct:Math.max(S.mockBest,pct);save();checkBadges();
    title=pct>=70?"🎉 合格ライン突破！":"あと少し！合格は70%から";}
  $("#result-title").textContent=title+(timeUp?"（時間切れ）":"");
  $("#result-score").textContent=session.correct+" / "+total+"問　"+pct+"%";
  const byCat=CATS.map(c=>{const qs=session.answers.filter(a=>a.q.cat===c);if(!qs.length)return null;
    return c+"："+qs.filter(a=>a.ok).length+"/"+qs.length;}).filter(Boolean).join("　");
  $("#result-detail").innerHTML=esc(byCat)+"<br>累計 "+S.totals.answered+"問・正答率 "+(S.totals.answered?Math.round(S.totals.correct/S.totals.answered*100):0)+"%・Lv"+levelOf(S.xp)+"（"+S.xp+"XP）"+(S.mockBest!==null?"<br>模試自己ベスト："+S.mockBest+"%":"");
  const wrong=session.answers.filter(a=>!a.ok);
  $("#result-wrong").innerHTML=wrong.length?("<h2>間違えた問題（"+wrong.length+"問）</h2>"+wrong.map(a=>'<div class="wrong-item"><b>'+esc(a.q.cat+"｜"+a.q.unit)+'</b><div class="wq">'+esc(a.q.q)+"</div><div>正解："+"ABCD"[a.q.a]+". "+esc(a.q.choices[a.q.a])+"</div>"+renderExp(a.q)+relatedTextHtml(a.q)+memoBoxHtml("q:"+a.q.id,a.q.cat+"｜"+a.q.unit)+"</div>").join("")):"<h2>全問正解！🏆</h2>";
  bindRelated($("#result-wrong"));bindMemoBoxes($("#result-wrong"));
  if(pct>=70){confetti(160);sndFanfare();}
  session=null;show("result");renderHome();
}

/* 記録・同期 */
function renderRecords(){
  const days=[];for(let i=6;i>=0;i--){const d=new Date(Date.now()-i*864e5);const k=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");days.push({k,label:(d.getMonth()+1)+"/"+d.getDate(),n:(S.dailyLog[k]||{}).answered||0});}
  const max=Math.max(1,...days.map(d=>d.n));
  $("#records-body").innerHTML=
    "Lv"+levelOf(S.xp)+"（"+S.xp+"XP）・連続"+S.streak.count+"日・バッジ"+S.badges.length+"/"+BADGES.length+"<br>"+
    "累計 "+S.totals.answered+"問・正解 "+S.totals.correct+"問・正答率 "+(S.totals.answered?Math.round(S.totals.correct/S.totals.answered*100):0)+"%<br>"+
    CATS.map(c=>c+"："+catAcc(c)).join("<br>")+"<br>"+
    (S.mockBest!==null?"模試自己ベスト："+S.mockBest+"%（"+S.mockCount+"回）<br>":"模試：未受験<br>")+
    "<br>直近7日の学習量"+days.map(d=>'<div class="bar-row"><span style="width:44px">'+d.label+'</span><span class="bar"><i style="width:'+Math.round(d.n/max*100)+'%"></i></span><span>'+d.n+"問</span></div>").join("");
}
function exportCode(){return btoa(unescape(encodeURIComponent(JSON.stringify(S))));}
function mergeImported(o){
  if(!o||typeof o!=="object"||typeof o.xp!=="number")throw new Error("形式が違う");
  S.xp=Math.max(S.xp,o.xp);
  S.badges=Array.from(new Set([...(S.badges||[]),...(o.badges||[])]));
  S.bestCombo=Math.max(S.bestCombo||0,o.bestCombo||0);
  if((o.streak&&o.streak.count||0)>S.streak.count)S.streak=o.streak;
  S.totals.answered=Math.max(S.totals.answered,(o.totals||{}).answered||0);
  S.totals.correct=Math.max(S.totals.correct,(o.totals||{}).correct||0);
  if(o.mockBest!==null&&o.mockBest!==undefined)S.mockBest=S.mockBest===null?o.mockBest:Math.max(S.mockBest,o.mockBest);
  S.mockCount=Math.max(S.mockCount,o.mockCount||0);
  Object.entries(o.perQ||{}).forEach(([id,p])=>{const cur=S.perQ[id];if(!cur||p.last>cur.last)S.perQ[id]=p;});
  Object.entries(o.dailyLog||{}).forEach(([k,v])=>{const cur=S.dailyLog[k];if(!cur||v.answered>cur.answered)S.dailyLog[k]=v;});
  if(o.textbook){S.textbook=S.textbook||{read:{},done:{}};
    Object.entries(o.textbook.read||{}).forEach(([id,pages])=>{S.textbook.read[id]=Array.from(new Set([...(S.textbook.read[id]||[]),...(pages||[])]));});
    Object.entries(o.textbook.done||{}).forEach(([id,v])=>{if(v)S.textbook.done[id]=true;});}
  Object.entries(o.memos||{}).forEach(([k,m])=>{const cur=memos()[k];if(!cur||(m.updated||0)>=(cur.updated||0))memos()[k]=m;});
  save();renderHome();renderRecords();checkBadges();
}

/* イベント */
$("#btn-dopa").onclick=()=>startSession("dopa",pickDopa(10));
$("#btn-review").onclick=()=>{const due=shuffle(dueQuestions());if(!due.length){toast("復習クエストは今なし。ドパ演習で貯めよう");return;}startSession("review",due.slice(0,20));};
$("#btn-mock").onclick=()=>{const qs=CATS.flatMap(c=>shuffle(QS.filter(q=>q.cat===c)).slice(0,20));startSession("mock",shuffle(qs));};
document.querySelectorAll(".cat-btn").forEach(b=>b.onclick=()=>startSession("cat",shuffle(QS.filter(q=>q.cat===b.dataset.cat)).slice(0,10)));
$("#btn-next").onclick=()=>{session.idx++;if(session.idx>=session.qs.length)finishSession(false);else renderQuestion();};
$("#quiz-quit").onclick=()=>{if(session&&session.timer)clearInterval(session.timer);session=null;show("home");renderHome();};
$("#btn-result-home").onclick=()=>{show("home");renderHome();};
$("#btn-records").onclick=()=>{renderRecords();show("records");};
$("#records-back").onclick=()=>{show("home");renderHome();};
$("#sound-btn").onclick=()=>{S.sound=!S.sound;save();renderHome();toast(S.sound?"効果音ON":"効果音OFF");};
$("#btn-export-code").onclick=async()=>{const code=exportCode();$("#import-text").value=code;
  try{await navigator.clipboard.writeText(code);$("#sync-msg").textContent="同期コードをコピーしたよ。移行先で貼り付けて取り込んでね。";}
  catch(e){$("#sync-msg").textContent="コピーできなかったので、下の欄のコードを手でコピーしてね。";}};
$("#btn-export-file").onclick=()=>{const blob=new Blob([JSON.stringify(S,null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="ai-kentei-a-record.json";a.click();URL.revokeObjectURL(a.href);};
$("#btn-import-code").onclick=()=>{try{const o=JSON.parse(decodeURIComponent(escape(atob($("#import-text").value.trim()))));mergeImported(o);$("#sync-msg").textContent="取り込み完了！記録を合流させたよ。";}
  catch(e){$("#sync-msg").textContent="取り込めなかった。同期コードが正しいか確認してね。";}};
$("#import-file").onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{try{mergeImported(JSON.parse(t));$("#sync-msg").textContent="ファイルから取り込み完了！";}catch(err){$("#sync-msg").textContent="取り込めなかった。ファイルを確認してね。";}});};
$("#btn-reset").onclick=()=>{if(confirm("記録をすべて消します。よろしいですか？")){S=defaults();save();renderHome();renderRecords();toast("記録を消したよ");}};


/* テキスト */
const TEXTBOOK=[...(window.TEXTBOOK_MATH||[]),...(window.TEXTBOOK_PROG||[]),...(window.TEXTBOOK_AI||[])];
let tcState=null;
function tb(){if(!S.textbook)S.textbook={read:{},done:{}};return S.textbook;}
function chapterReadPages(ch){return (tb().read[ch.id]||[]).length;}
function textProgress(){let pagesRead=0,pagesTotal=0,done=0;
  TEXTBOOK.forEach(ch=>{pagesTotal+=ch.pages.length;pagesRead+=Math.min(chapterReadPages(ch),ch.pages.length);if(tb().done[ch.id])done++;});
  return{done,total:TEXTBOOK.length,pagesRead,pagesTotal};}
function renderTextList(){
  $("#textlist-body").innerHTML=CATS.map(cat=>{
    const chs=TEXTBOOK.filter(ch=>ch.cat===cat);
    if(!chs.length)return "";
    return "<h2>"+esc(cat)+"</h2>"+chs.map(ch=>{
      const read=chapterReadPages(ch),done=!!tb().done[ch.id];
      const qn=QS.filter(q=>q.cat===ch.cat&&q.unit===ch.unit).length;
      return '<button class="chapter-btn" data-chapter="'+esc(ch.id)+'">'+
        '<span class="ch-emoji">'+esc(ch.emoji||"📖")+"</span>"+
        '<span class="ch-main"><b>'+esc(ch.title)+"</b><small>"+esc(ch.unit)+"｜全"+ch.pages.length+"ページ｜演習"+qn+"問</small></span>"+
        '<span class="ch-state">'+(done?"✅ 読了":read>0?read+"/"+ch.pages.length+" 読書中":"未読")+"</span></button>";
    }).join("");
  }).join("");
  document.querySelectorAll(".chapter-btn").forEach(b=>b.onclick=()=>openChapter(b.dataset.chapter));
}
function openChapter(id,page){
  const ch=TEXTBOOK.find(c=>c.id===id);if(!ch)return;
  const read=tb().read[ch.id]||[];
  let start=typeof page==="number"?page:0;
  if(typeof page!=="number"){const firstUnread=ch.pages.findIndex((_,i)=>!read.includes(i));start=firstUnread>=0?firstUnread:0;}
  tcState={ch,page:Math.max(0,Math.min(start,ch.pages.length-1))};
  show("textchapter");renderTextPage();
}
function renderTextPage(){
  const{ch,page}=tcState;const pg=ch.pages[page];
  const read=tb().read[ch.id]||[];
  $("#tc-meta").textContent=ch.cat+"｜"+ch.unit;
  $("#tc-title").textContent=(ch.emoji||"📖")+" "+ch.title;
  $("#tc-progressfill").style.width=Math.round((page+1)/ch.pages.length*100)+"%";
  $("#tc-pageinfo").textContent=(page+1)+" / "+ch.pages.length+"ページ"+(tb().done[ch.id]?"　✅ 読了済み":"");
  $("#tc-body").innerHTML="<h3>"+esc(pg.h)+"</h3>"+pg.body+(page>=ch.pages.length-1?chapterTermsHtml(ch):"");
  $("#tc-memo").innerHTML=memoBoxHtml("t:"+ch.id+":"+page,ch.title+" "+(page+1)+"ページ");
  bindMemoBoxes($("#tc-memo"));
  const isRead=read.includes(page);
  const rb=$("#tc-read");
  rb.textContent=isRead?"✅ 読了済み（もう一度読んでもOK）":"✅ 読んだ！ +5XP";
  rb.classList.toggle("done-read",isRead);
  $("#tc-prev").disabled=page===0;
  $("#tc-next").disabled=page>=ch.pages.length-1;
  $("#tc-next").textContent=page>=ch.pages.length-1?"最後のページだよ":"次のページ →";
  const ex=$("#tc-exercise");
  const qn=QS.filter(q=>q.cat===ch.cat&&q.unit===ch.unit).length;
  ex.textContent="⚡ この単元の問題を解く（"+qn+"問）";
  ex.classList.toggle("hidden",page<ch.pages.length-1);
  window.scrollTo(0,0);
}
function markPageRead(){
  const{ch,page}=tcState;const t=tb();
  t.read[ch.id]=t.read[ch.id]||[];
  if(!t.read[ch.id].includes(page)){
    t.read[ch.id].push(page);S.xp+=5;touchStreak();
    if(t.read[ch.id].length>=ch.pages.length&&!t.done[ch.id]){
      t.done[ch.id]=true;S.xp+=30;save();checkBadges();confetti(120);sndFanfare();
      toast("章を読了！ +35XP 🎉 そのまま演習へどうぞ");
    }else{save();checkBadges();sndGood(2);toast("読んだね +5XP");}
  }
  renderTextPage();renderHome();
}
$("#btn-textbook").onclick=()=>{renderTextList();show("textlist");};
$("#textlist-back").onclick=()=>{show("home");renderHome();};
$("#textchapter-back").onclick=()=>{renderTextList();show("textlist");};
$("#tc-prev").onclick=()=>{if(tcState.page>0){tcState.page--;renderTextPage();}};
$("#tc-next").onclick=()=>{if(tcState.page<tcState.ch.pages.length-1){tcState.page++;renderTextPage();}};
$("#tc-read").onclick=markPageRead;
$("#tc-exercise").onclick=()=>{const ch=tcState.ch;
  startSession("unit",shuffle(QS.filter(q=>q.cat===ch.cat&&q.unit===ch.unit)));};


/* 用語集 */
const GLOSSARY=[...(window.GLOSSARY_MATH||[]),...(window.GLOSSARY_PROG||[]),...(window.GLOSSARY_AI||[])];
let glossaryCat="すべて";
function chapterTermsHtml(ch){
  const terms=GLOSSARY.filter(g=>g.chapterId===ch.id);
  if(!terms.length)return "";
  return '<div class="summary"><p><b>📚 この章の用語（'+terms.length+"語）</b></p><ul>"+
    terms.map(g=>"<li><b>"+esc(g.term)+"</b>："+esc(g.plain)+"</li>").join("")+
    "</ul><p>詳しくはホームの「用語集」で引けるよ。</p></div>";
}
function renderGlossary(){
  const cats=["すべて",...CATS];
  $("#glossary-cats").innerHTML=cats.map(c=>'<button class="gl-cat'+(c===glossaryCat?" on":"")+'" data-cat="'+esc(c)+'">'+esc(c)+"</button>").join("");
  document.querySelectorAll(".gl-cat").forEach(b=>b.onclick=()=>{glossaryCat=b.dataset.cat;renderGlossary();});
  const kw=($("#glossary-search").value||"").trim().toLowerCase();
  const list=GLOSSARY.filter(g=>(glossaryCat==="すべて"||g.cat===glossaryCat)&&
    (!kw||(g.term+g.plain+g.desc+g.unit).toLowerCase().includes(kw)));
  $("#glossary-count").textContent=list.length+"語";
  $("#glossary-body").innerHTML=list.length?list.map(g=>
    '<button class="gl-item" data-chapter="'+esc(g.chapterId)+'">'+
    '<span class="gl-term">'+esc(g.term)+'</span><span class="gl-plain">'+esc(g.plain)+"</span>"+
    '<span class="gl-desc">'+esc(g.desc)+"</span>"+
    '<span class="gl-analogy">たとえば：'+esc(g.analogy)+"</span>"+
    '<span class="gl-meta">'+esc(g.cat)+"｜"+esc(g.unit)+"　→ 章を読む</span></button>"
  ).join(""):'<p class="note">見つからなかった。別の言葉で探してみてね。</p>';
  document.querySelectorAll(".gl-item").forEach(b=>b.onclick=()=>openChapter(b.dataset.chapter));
}
$("#btn-glossary").onclick=()=>{renderGlossary();show("glossary");};
$("#glossary-back").onclick=()=>{show("home");renderHome();};
$("#glossary-search").addEventListener("input",renderGlossary);


/* メモ一覧 */
function renderMemos(){
  const items=Object.entries(memos()).filter(([,m])=>m&&m.text&&m.text.trim())
    .sort((a,b)=>(b[1].updated||0)-(a[1].updated||0));
  $("#memos-count").textContent=items.length+"件";
  $("#memos-body").innerHTML=items.length?items.map(([key,m])=>{
    let title="",sub="";
    if(key.startsWith("q:")){const q=QS[Number(key.slice(2))];if(q){title="❓ "+q.cat+"｜"+q.unit;sub=q.q;}}
    else if(key.startsWith("t:")){const parts=key.split(":");const ch=TEXTBOOK.find(c=>c.id===parts[1]);
      if(ch){title="📖 "+ch.title+" "+(Number(parts[2])+1)+"ページ";sub=(ch.pages[Number(parts[2])]||{}).h||"";}}
    const d=m.updated?new Date(m.updated):null;
    const when=d?(d.getMonth()+1)+"/"+d.getDate()+" "+d.getHours()+":"+String(d.getMinutes()).padStart(2,"0"):"";
    return '<div class="memo-item"><button class="memo-jump" data-key="'+esc(key)+'">'+
      '<span class="memo-title">'+esc(title||key)+'</span>'+
      '<span class="memo-sub">'+esc(sub)+"</span>"+
      '<span class="memo-text">'+esc(m.text)+"</span>"+
      '<span class="memo-when">'+esc(when)+"　→ 開く</span></button>"+
      '<button class="memo-del" data-key="'+esc(key)+'">削除</button></div>';
  }).join(""):'<p class="note">まだメモはないよ。問題を解いたあとやテキストのページで書けるね。</p>';
  document.querySelectorAll(".memo-jump").forEach(b=>b.onclick=()=>{
    const key=b.dataset.key;
    if(key.startsWith("q:")){const q=QS[Number(key.slice(2))];if(q)startSession("memo",[q]);}
    else{const parts=key.split(":");openChapter(parts[1],Number(parts[2]));}
  });
  document.querySelectorAll(".memo-del").forEach(b=>b.onclick=()=>{
    if(confirm("このメモを削除しますか？")){delete memos()[b.dataset.key];save();renderMemos();renderHome();}
  });
}
$("#btn-memos").onclick=()=>{renderMemos();show("memos");};
$("#memos-back").onclick=()=>{show("home");renderHome();};

renderHome();
if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{});}
