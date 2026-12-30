// 背景音樂：自編的音樂盒圓舞曲，用 Web Audio 即時演奏，沒有音檔。兩個版本共用，頁面上要有 #music 按鈕。
(()=>{
const KEY="park-music",BEAT=60/138,LEVEL=.8;
const btn=document.getElementById("music");
const AC=window.AudioContext||window.webkitAudioContext;
if(!btn||!AC)return; // 按鈕預設 hidden，不支援時就不出現

// 旋律：每個 | 是一小節（3 拍），音名:拍數，r 是休止
const A="G5:1 E5:.5 F5:.5 G5:1|C6:2 A5:1|A5:1 F5:.5 G5:.5 A5:1|D6:2 B5:1|";
const A1=A+"C6:1 G5:.5 A5:.5 G5:1|E5:2 C5:1|F5:1 A5:.5 G5:.5 F5:1|D5:2 r:1|";
const A2=A+"A5:.5 B5:.5 C6:1 A5:1|G5:2 E5:1|F5:.5 E5:.5 D5:1 G5:1|C6:2 r:1|";
const B="A5:1 C6:1 F6:1|E6:2 C6:1|D6:1 B5:.5 C6:.5 D6:1|E6:2 r:1|E6:1 C6:.5 D6:.5 C6:1|A5:2 F5:1|F#5:1 A5:1 C6:1|B5:2 G5:1|";
// 伴奏：每小節一個和弦，第一拍低音，二、三拍和弦
const CHORDS={C:"C3 E4 G4",Am:"A2 C4 E4",F:"F2 A3 C4",G:"G2 B3 D4",Dm:"D3 F4 A4",D7:"D3 F#4 C4"};
const CA1="C Am F G C Am Dm G",CA2="C Am F G F C G C",CB="F C G C Am F D7 G";

const freq=n=>{const[,p,s,o]=n.match(/^([A-G])(#?)(\d)$/);return 440*2**(({C:-9,D:-7,E:-5,F:-4,G:-2,A:0,B:2}[p]+(s?1:0))/12+(+o-4))};
const SONG=[]; // [第幾拍, 頻率, 音量, 餘音秒數]，依時間排序
let beats=0;
for(const n of (A1+A2+B+A2).split(/[|\s]+/).filter(Boolean)){const[p,d]=n.split(":");if(p!=="r")SONG.push([beats,freq(p),.3,1.6]);beats+=+d}
[CA1,CA2,CB,CA2].join(" ").split(" ").forEach((c,i)=>{const[lo,...hi]=CHORDS[c].split(" ");
 SONG.push([i*3,freq(lo),.2,1.4]);for(const b of [1,2])for(const h of hi)SONG.push([i*3+b,freq(h),.07,.7])});
SONG.sort((a,b)=>a[0]-b[0]);

// 音樂盒音色：基音加兩個很快消失的泛音
function pluck(ctx,out,t,f,vol,len){
 for(const[m,v,l]of [[1,1,1],[2,.25,.5],[5.4,.08,.12]]){
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.frequency.value=f*m;
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol*v,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+len*l);
  o.connect(g).connect(out);o.start(t);o.stop(t+len*l+.02);
 }
}

const store={get(){try{return localStorage.getItem(KEY)==="1"}catch{return false}},set(v){try{localStorage.setItem(KEY,v?"1":"0")}catch{}}};
let want=store.get(),playing=false,ctx,master,timer,idx=0,start=0;

function fill(){ // 預先排好接下來 0.6 秒的音，曲子結束就從頭接上
 for(;;){
  const[b,f,v,l]=SONG[idx],t=start+b*BEAT;
  if(t>ctx.currentTime+.6)return;
  pluck(ctx,master,Math.max(t,ctx.currentTime),f,v,l);
  if(++idx===SONG.length){idx=0;start+=beats*BEAT}
 }
}
function fade(to,sec){const g=master.gain,t=ctx.currentTime;g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(to,t+sec)}
function sync(){ // 依「想不想聽」與「分頁看不看得到」決定播放或暫停
 const on=want&&!document.hidden;
 if(on===playing)return;
 playing=on;
 if(on){
  if(!ctx){ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);start=ctx.currentTime+.1}
  ctx.resume().catch(()=>{});
  fade(LEVEL,.6);fill();clearInterval(timer);timer=setInterval(fill,200);
 }else{
  fade(0,.2);
  setTimeout(()=>{if(!playing){clearInterval(timer);ctx.suspend().catch(()=>{})}},250);
 }
}
const icon=on=>`<svg viewBox="0 0 28 22" width="27" height="21" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="display:block"><path d="M2 8h5l6-5v16l-6-5H2z" fill="${on?"#e9b874":"none"}"/><path d="${on?"M17.5 7.5q2.5 3.5 0 7M21.5 4q5 7 0 14":"M18 7.5l7 7M25 7.5l-7 7"}"/></svg>`;
function paint(){btn.innerHTML=icon(want);btn.setAttribute("aria-pressed",want);btn.title=want?"關閉音樂":"播放音樂"}

// 瀏覽器不准一進頁面就出聲：上次開著的話，等訪客第一次點擊或按鍵才開始
const GESTURES=["pointerup","click","keydown"];
function firstTouch(e){if(!want)return disarm();if(btn.contains(e.target))return;sync();if(!ctx)return;ctx.resume().then(disarm,()=>{})} // Esc 之類不算數的按鍵放行不了，留著等下一次
function disarm(){for(const g of GESTURES)removeEventListener(g,firstTouch,true)}
if(want)for(const g of GESTURES)addEventListener(g,firstTouch,true);

btn.onclick=()=>{
 disarm();
 const silent=want&&ctx?.state!=="running"; // 顯示開著卻還沒出聲（尚未解鎖、手機來電中斷）：這一下是開始播放，不是關掉
 if(!silent){want=!want;store.set(want)}
 paint();sync();
 if(silent)ctx?.resume().catch(()=>{});
};
document.addEventListener("visibilitychange",()=>{if(ctx)sync()});
// 用上一頁返回時，跟著另一頁改過的開關
addEventListener("pageshow",e=>{if(e.persisted){want=store.get();paint();if(ctx)sync()}});
paint();btn.hidden=false;
})();
