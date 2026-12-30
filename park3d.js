/* 小丸童樂園 3D：用 Three.js 把手繪地圖立起來。作品資料在 works.js。
   用一般 script＋動態 import，直接雙擊 index.html（file://）也能開。 */
(async()=>{
const $=id=>document.getElementById(id);
const {WORKS,MORE,FIRST,ME}=window.PARK;
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};

/* ---------- 門票清單（不靠 3D，載入失敗也看得到） ---------- */
const all=[...WORKS,...MORE],rank=w=>{const i=FIRST.indexOf(w.id);return i<0?99:i};
[...all].sort((a,b)=>rank(a)-rank(b)).forEach(w=>{
 const tk=make(w.u?"a":"div","tk");tk.style.setProperty("--c",w.c);
 if(w.u){tk.href=w.u;tk.target="_blank";tk.rel="noopener"}
 const stub=make("div","stub"),tb=make("div","tb");stub.append(make("b","",w.tr));
 tb.append(make("h3","",w.n),make("p","",w.d),make("span","tag",w.t));if(w.w)tb.append(make("span","wait",w.w));tk.append(stub,tb);$("list").append(tk);
});

const fail=text=>{$("msgText").textContent=text;$("msg").classList.remove("done");
 $("stops").hidden=true;$("night").hidden=true;$("home").hidden=true;$("officeBtn").hidden=true};
let THREE,OrbitControls;
try{THREE=await import("three");({OrbitControls}=await import("three/addons/controls/OrbitControls.js"))}
catch(e){console.error(e);return fail("3D 元件載入失敗，可能是網路不通。先看手繪地圖吧！")}

const canvas=$("view"),stage=$("stage"),small=matchMedia("(max-width:760px)").matches;
let renderer;
try{renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:"high-performance"})}
catch(e){console.error(e);return fail("這台裝置開不了 3D 畫面，先看手繪地圖吧！")}
canvas.addEventListener("webglcontextlost",()=>{endTour();fail("3D 畫面中斷了，重新整理可以再試一次，或先看手繪地圖。")});

const RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
const INK="#1f1b18",T="#2b8a8a",S="#e9b874",B="#b8323a",K="#ec9a96",W="#fffaf0",D="#3b2a2a",G="#6fb36a",WOOD="#b98650",ROAD="#f0d3a2";
const FONT="'LXGW WenKai TC','Noto Sans TC',sans-serif";
const {PI,sin,cos,abs,min,max,hypot}=Math,TAU=PI*2;
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(x,a,b)=>min(b,max(a,x)),ease=t=>t<.5?4*t*t*t:1-(2-2*t)**3/2;

let ratio=min(devicePixelRatio,small?1.6:2);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(35,1,2,900);

/* ---------- 材質：兩階色塊＋背光處的手繪斜線＋墨線外框 ---------- */
const grad=new THREE.DataTexture(new Uint8Array([0,0,190,255]),4,1,THREE.RedFormat);grad.needsUpdate=true;
const hatch={lo:{value:.66},hi:{value:.8},amt:{value:.3}};
const paint=new THREE.MeshToonMaterial({vertexColors:true,gradientMap:grad});
paint.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{hLo:hatch.lo,hHi:hatch.hi,hAmt:hatch.amt});
 s.vertexShader="varying vec3 vHatch;\n"+s.vertexShader.replace("#include <project_vertex>","#include <project_vertex>\nvHatch=(modelMatrix*vec4(transformed,1.)).xyz;");
 s.fragmentShader="varying vec3 vHatch;uniform float hLo,hHi,hAmt;\n"+s.fragmentShader.replace("#include <opaque_fragment>",`
  float lr=dot(outgoingLight,vec3(.333))/max(dot(diffuseColor.rgb,vec3(.333)),.001);
  float sh=1.-smoothstep(hLo,hHi,lr),hc=dot(vHatch,vec3(1.15,1.35,.8))*1.25,hw=fwidth(hc);
  float ln=smoothstep(.66-hw*2.,.66+hw*2.,abs(fract(hc)-.5)*2.)*(1.-smoothstep(.35,.7,hw));
  outgoingLight=mix(outgoingLight,outgoingLight*.35,ln*sh*hAmt);
  #include <opaque_fragment>`);
};
const inkMat=new THREE.ShaderMaterial({side:THREE.BackSide,uniforms:{ink:{value:new THREE.Color(INK)}},
 vertexShader:`attribute float thick;void main(){vec4 w=modelMatrix*vec4(position,1.);vec3 n=normalize(mat3(modelMatrix)*normal);
  float d=distance(w.xyz,cameraPosition),wob=.8+.35*sin(position.x*1.7+position.y*2.3+position.z*1.3);
  w.xyz+=n*min(.2,d*.0013)*thick*wob;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`uniform vec3 ink;void main(){gl_FragColor=vec4(ink,1.);
  #include <colorspace_fragment>
 }`});
const DAYG=new THREE.Color(S),NIGHTG=new THREE.Color("#ffe39a");
const glowMat=new THREE.MeshBasicMaterial({color:DAYG.clone()});
const haloTex=(()=>{const c=document.createElement("canvas");c.width=c.height=64;const x=c.getContext("2d"),g=x.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,"rgba(255,226,150,.95)");g.addColorStop(.25,"rgba(255,205,110,.45)");g.addColorStop(1,"rgba(255,190,90,0)");x.fillStyle=g;x.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const haloMat=new THREE.PointsMaterial({map:haloTex,size:4.5,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending});

/* ---------- 積木組：把很多小零件合成一個模型，減少繪製次數 ---------- */
const col=new THREE.Color(),m4=new THREE.Matrix4(),eu=new THREE.Euler(),qt=new THREE.Quaternion();
class Kit{
 constructor(){this.p=[];this.g=[];this.h=[]}
 /* color 可以是色碼，或「第幾個三角形 -> 色碼」的函式；o：r 旋轉、s 縮放、ol 墨線粗細、glow 晚上會亮、halo 光暈 */
 add(geo,color,x=0,y=0,z=0,o={}){
  const g=geo.index?geo.toNonIndexed():geo.clone(),r=o.r||[0,0,0],s=o.s||[1,1,1];
  m4.compose(V(x,y,z),qt.setFromEuler(eu.set(...r)),V(...s));g.applyMatrix4(m4);
  (o.glow?this.g:this.p).push({g,color,ol:o.ol??1});if(o.halo)this.h.push(x,y,z);return this}
 box(w,h,d,c,x,y,z,o){return this.add(new THREE.BoxGeometry(w,h,d),c,x,y+h/2,z,o)}
 cyl(rt,rb,h,c,x,y,z,o={}){return this.add(new THREE.CylinderGeometry(rt,rb,h,o.n||20),c,x,y+h/2,z,o)}
 ball(r,c,x,y,z,o={}){return this.add(new THREE.SphereGeometry(r,o.n||14,o.n?max(6,o.n*.6|0):10),c,x,y,z,o)}
 bar(a,b,r,c,o={}){const d=b.clone().sub(a),e=new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0,1,0),d.clone().normalize()));
  return this.add(new THREE.CylinderGeometry(r,r,d.length(),o.n||7),c,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,{...o,r:[e.x,e.y,e.z]})}
 torus(R,r,c,x,y,z,o){return this.add(new THREE.TorusGeometry(R,r,7,o?.n||44),c,x,y,z,o)}
 raw(pos,c,o){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();return this.add(g,c,0,0,0,o)}
 build(parent,x=0,y=0,z=0,shadow=true){
  const G0=new THREE.Group();G0.position.set(x,y,z);
  if(this.p.length){
   let n=0,on=0;for(const{g,ol}of this.p){const c=g.attributes.position.count;n+=c;if(ol)on+=c}
   const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3),OP=new Float32Array(on*3),ON=new Float32Array(on*3),OT=new Float32Array(on);let i=0,j=0;
   for(const{g,color,ol}of this.p){
    const p=g.attributes.position.array,q=g.attributes.normal.array,cnt=p.length/3;P.set(p,i*3);N.set(q,i*3);
    if(typeof color!="function")col.set(color);
    for(let k=0;k<cnt;k++){if(typeof color=="function"&&k%3==0)col.set(color(k/3));C[(i+k)*3]=col.r;C[(i+k)*3+1]=col.g;C[(i+k)*3+2]=col.b}
    if(ol){ // 同一點的法線平均，方角的外框才不會裂開
     const key=[],sum=new Map();
     for(let k=0;k<cnt;k++){const s=`${Math.round(p[k*3]*500)},${Math.round(p[k*3+1]*500)},${Math.round(p[k*3+2]*500)}`;key.push(s);const a=sum.get(s)||[0,0,0];a[0]+=q[k*3];a[1]+=q[k*3+1];a[2]+=q[k*3+2];sum.set(s,a)}
     OP.set(p,j*3);for(let k=0;k<cnt;k++){const a=sum.get(key[k]),l=hypot(...a)||1;ON.set([a[0]/l,a[1]/l,a[2]/l],(j+k)*3);OT[j+k]=ol}
     j+=cnt}
    i+=cnt;g.dispose()}
   const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.BufferAttribute(P,3));geo.setAttribute("normal",new THREE.BufferAttribute(N,3));geo.setAttribute("color",new THREE.BufferAttribute(C,3));
   const m=new THREE.Mesh(geo,paint);m.castShadow=shadow;m.receiveShadow=true;G0.add(m);
   if(on){const og=new THREE.BufferGeometry();og.setAttribute("position",new THREE.BufferAttribute(OP,3));og.setAttribute("normal",new THREE.BufferAttribute(ON,3));og.setAttribute("thick",new THREE.BufferAttribute(OT,1));G0.add(new THREE.Mesh(og,inkMat))}
  }
  if(this.g.length){const pos=[];for(const{g}of this.g){pos.push(...g.attributes.position.array);g.dispose()}
   const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));G0.add(new THREE.Mesh(g,glowMat))}
  if(this.h.length){const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(this.h,3));G0.add(new THREE.Points(g,haloMat))}
  parent.add(G0);return G0}
}
const kit=()=>new Kit();
/* 條紋圓錐（帳篷、木馬屋頂、攤位） */
const stripedCone=(k,r,h,n,colors,x,y,z)=>{const p=[];for(let i=0;i<n;i++){const a=i/n*TAU,b=(i+1)/n*TAU;p.push(x,y+h,z,x+r*cos(b),y,z+r*sin(b),x+r*cos(a),y,z+r*sin(a))}
 for(let i=0;i<n;i++){const a=i/n*TAU,b=(i+1)/n*TAU;p.push(x,y,z,x+r*cos(a),y,z+r*sin(a),x+r*cos(b),y,z+r*sin(b))}
 return k.raw(p,i=>i<n?colors[i%colors.length]:D)};
const prism=(k,w,h,d,c,x,y,z,o)=>{const s=new THREE.Shape([new THREE.Vector2(-w/2,0),new THREE.Vector2(w/2,0),new THREE.Vector2(0,h)]);return k.add(new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}),c,x,y,z-d/2,o)};

/* 隨時間更新的東西都放這裡 */
const ticks=[],tick=f=>ticks.push(f);
const flag=(parent,x,y,z,c,s=1)=>{const p=[0,0,0,2.4*s,-.7*s,0,0,-1.5*s,0, 0,0,0,0,-1.5*s,0,2.4*s,-.7*s,0];const f=kit().raw(p,c,{ol:0}).build(parent,x,y,z);tick(t=>f.rotation.y=sin(t*2.2+x)*.45);return f};

/* ---------- 文字貼圖 ---------- */
const redraw=[];
function textTex(w,h,draw){const c=document.createElement("canvas");c.width=w;c.height=h;const x=c.getContext("2d"),t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;
 const go=()=>{x.clearRect(0,0,w,h);x.save();draw(x,w,h);x.restore();t.needsUpdate=true};go();redraw.push(go);t.redraw=go;return t}
const fit=(x,s,size,w,weight=700)=>{do x.font=`${weight} ${size}px ${FONT}`;while(x.measureText(s).width>w&&(size-=2)>12)};
const wobble=(x,X,Y,w,h,seed)=>{const j=i=>sin(seed*9.7+i*4.1)*3.5;for(let k=0;k<2;k++){x.beginPath();x.moveTo(X+j(k),Y+j(k+1));x.quadraticCurveTo(X+w/2,Y+j(k+2)*1.4,X+w+j(k+3),Y+j(k+4));x.quadraticCurveTo(X+w+j(k+5),Y+h/2,X+w+j(k+6),Y+h+j(k+7));x.quadraticCurveTo(X+w/2,Y+h+j(k+8)*1.4,X+j(k+9),Y+h+j(k+10));x.quadraticCurveTo(X+j(k+11),Y+h/2,X+j(k),Y+j(k+1)-3);x.stroke()}};
const signs=[];
function sign(parent,title,sub,c,x,y,z,o={}){
 const seed=signs.length+1,tex=textTex(560,180,(q,w,h)=>{
  q.fillStyle=o.shade||c;q.fillRect(20,20,w-30,h-30);q.fillStyle=o.bg||W;q.fillRect(10,10,w-30,h-30);q.strokeStyle=INK;q.lineWidth=5;wobble(q,10,10,w-30,h-30,seed);
  q.fillStyle=INK;q.textAlign="center";fit(q,title,82,w-64);q.fillText(title,w/2-5,92);q.fillStyle="#6b4d22";fit(q,sub,42,w-80);q.fillText(sub,w/2-5,143)});
 const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,alphaTest:.1,depthTest:!o.top}));if(o.top)sp.renderOrder=9;sp.center.set(.5,0);sp.position.set(x,y,z);sp.userData.k=o.k||1;parent.add(sp);signs.push(sp);return sp}

/* ---------- 地面、步道、湖 ---------- */
const flat=(k,pts,cx,cz,y,c)=>{const p=[];pts.forEach((a,i)=>{const b=pts[(i+1)%pts.length];p.push(cx,y,cz,b[0],y,b[1],a[0],y,a[1])});return k.raw(p,c,{ol:0})};
const skirt=(k,a,ya,b,yb,c)=>{const p=[];a.forEach((t,i)=>{const j=(i+1)%a.length,u=a[j],v=b[i],w=b[j];p.push(t[0],ya,t[1],u[0],ya,u[1],v[0],yb,v[1],u[0],ya,u[1],w[0],yb,w[1],v[0],yb,v[1])});return k.raw(p,c,{ol:0})};
const round=(rx,rz,cx=0,cz=0,n=64,pow=2)=>Array.from({length:n},(_,i)=>{const a=i/n*TAU,r=(abs(cos(a)/rx)**pow+abs(sin(a)/rz)**pow)**(-1/pow);return[cx+r*cos(a),cz+r*sin(a)]});
const land=kit();
{const a=round(55,55,0,0,120,4),grow=(p,f,j=0)=>p.map(([x,z],i)=>{const q=f+j*sin(i*1.9)*cos(i*.7);return[x*q,z*q]});
 flat(land,a,0,0,0,"#e3e2b2");skirt(land,a,0,grow(a,1.004),-1.1,G);skirt(land,grow(a,1.004),-1.1,grow(a,.985,.01),-4.5,S);
 skirt(land,grow(a,.985,.01),-4.5,grow(a,.86,.05),-10,WOOD);skirt(land,grow(a,.86,.05),-10,grow(a,.55,.09),-17,"#8a5f3c");skirt(land,grow(a,.55,.09),-17,grow(a,.12,.03),-24,"#6e4a30");
 skirt(land,a,.02,grow(a,1.0065),-.35,INK)}
const strip=(k,pts,w,y,c,closed)=>{const L=pts.map((p,i)=>{const a=pts[closed?(i-1+pts.length)%pts.length:max(0,i-1)],b=pts[closed?(i+1)%pts.length:min(pts.length-1,i+1)],dx=b.x-a.x,dz=b.z-a.z,m=hypot(dx,dz)||1;return[p.x-dz/m*w,p.z+dx/m*w,p.x+dz/m*w,p.z-dx/m*w]}),q=[];
 for(let i=0;i<L.length-(closed?0:1);i++){const a=L[i],b=L[(i+1)%L.length];q.push(a[0],y,a[1],b[0],y,b[1],a[2],y,a[3],b[0],y,b[1],b[2],y,b[3],a[2],y,a[3])}k.raw(q,c,{ol:0})};
const curve=(pts,closed=false)=>{const c=new THREE.CatmullRomCurve3(pts.map(p=>p.length==2?V(p[0],0,p[1]):V(...p)),closed,"centripetal");c.arcLengthDivisions=500;return c};
const LAKE=[0,26];
const ways={
 main:curve([[0,51],[.4,46],[0,40]]),
 mid:curve([[0,12],[-.8,6],[.6,0],[0,-7]]),
 up:curve([[0,-16],[.6,-21],[0,-29]]),
 west:curve([[-4,-13],[-18,-16.5],[-28,-14],[-28.5,-3],[-25.5,6],[-12,7],[0,5]]),
 east:curve([[4,-13],[18,-16],[29,-14],[29,-3],[26,6],[12,7],[0,5]]),
 ring:curve(round(20,14.4,...LAKE,24),true)};
const roads=kit();
for(const[i,c]of Object.values(ways).entries()){const pts=c.getSpacedPoints(90);if(c.closed)pts.pop();strip(roads,pts,2.2,.07+i*.004,INK,c.closed);strip(roads,pts,1.95,.13+i*.006,ROAD,c.closed);
 for(let j=4;j<pts.length;j+=7)flat(roads,round(.16,.12,pts[j].x+sin(j)*1.1,pts[j].z+cos(j*2)*.8,5),pts[j].x+sin(j)*1.1,pts[j].z+cos(j*2)*.8,.2,WOOD)}
flat(roads,round(7.2,6,0,-12),0,-12,.075,INK);flat(roads,round(6.95,5.75,0,-12),0,-12,.17,ROAD);
flat(roads,round(15.3,9.8,...LAKE),...LAKE,.08,INK);flat(roads,round(15,9.5,...LAKE),...LAKE,.14,T);
roads.build(scene,0,0,0,false);land.build(scene,0,0,0,false);
const rippleMat=()=>new THREE.MeshBasicMaterial({color:W,transparent:true,opacity:0,depthWrite:false});
const ripple=(x,y,z,R,sq,n)=>{for(let i=0;i<n;i++){const m=new THREE.Mesh(new THREE.RingGeometry(.97,1,48),rippleMat());m.rotation.x=-PI/2;m.position.set(x,y,z);scene.add(m);tick(t=>{const u=(t/4+i/n)%1,r=lerp(R*.45,R,u);m.scale.set(r,r*sq,1);m.material.opacity=(1-u)*.8})}};
ripple(...[LAKE[0],.2,LAKE[1]],14,.62,3);

/* ---------- 設施外殼：每個設施一組，可點、可飛近 ---------- */
const rides=[];
function ride(w,x,z,o){
 const g=new THREE.Group();g.position.set(x,0,z);scene.add(g);
 const r={w,g,look:V(x,o.y??5,z),size:o.size||9,hits:[],dir:V(...(o.dir||[.3,.5,1])).normalize(),lift:0};
 const[hw,hh,hd,hx=0,hy=0,hz=0]=o.hit,h=new THREE.Mesh(new THREE.BoxGeometry(hw,hh,hd));h.position.set(hx,hy+hh/2,hz);h.visible=false;h.userData.ride=r;g.add(h);r.hits.push(h);
 const[sx,sy,sz]=o.sign,sp=sign(g,w.n,w.r,w.c,sx,sy,sz,{top:1});sp.userData.ride=r;r.hits.push(sp);r.sign=sp;
 kit().cyl(.16,.2,sy+.4,D,0,0,0,{n:7}).build(g,sx,0,sz-.05);
 rides.push(r);return r}
const work=id=>WORKS.find(w=>w.id==id);

/* 摩天輪：中心是相機鏡頭 */
{const r=ride(work("ferris"),-33,-27,{hit:[25,28,8],sign:[0,.8,7],y:12,size:17}),g=r.g,H=15.5;
 const b=kit().box(17,1.2,8,B,0,0,0).box(15,.5,6.6,W,0,1.2,0);
 for(const z of[-2.6,2.6])for(const x of[-6.5,6.5])b.bar(V(x,1.5,z),V(0,H,z),.42,S);
 for(const z of[-2.6,2.6])b.bar(V(-3.6,8,z),V(3.6,8,z),.25,S);
 b.bar(V(0,H,-3.2),V(0,H,3.2),.6,D).box(4,3,.9,W,0,H-1.5,3.2).cyl(1.15,1.15,.7,D,0,H-.35,3.9,{r:[PI/2,0,0]}).cyl(.8,.8,.3,T,0,H-.15,4.3,{r:[PI/2,0,0]}).box(.8,.5,.6,S,1.2,H+1.5,3.2).ball(.22,W,-.25,H+.25,4.5,{ol:0});
 b.build(g);
 const wh=kit(),R=10.5;for(const z of[-1.5,1.5]){wh.torus(R,.2,B,0,0,z).torus(R*.82,.12,T,0,0,z);for(let i=0;i<8;i++){const a=i/8*TAU;wh.bar(V(0,0,z),V(cos(a)*R,sin(a)*R,z),.09,INK,{ol:0});const q=a+PI/8;wh.ball(.28,S,cos(q)*R,sin(q)*R,z*1.15,{glow:1,halo:1,n:8})}}
 for(let i=0;i<8;i++){const a=i/8*TAU;wh.bar(V(cos(a)*R,sin(a)*R,-1.5),V(cos(a)*R,sin(a)*R,1.5),.12,INK,{ol:0})}
 const wheel=wh.build(g,0,H,0),cabins=[];
 for(let i=0;i<8;i++){const a=i/8*TAU,c=[T,S,K,B][i%4];cabins.push(kit().cyl(1.25,1,1.2,c,0,-2.6,0,{n:14}).cyl(1.05,1.05,.9,"#ffe9b0",0,-1.4,0,{n:14,ol:0}).add(new THREE.SphereGeometry(1.4,14,6,0,TAU,0,PI/2),c,0,-.6,0,{s:[1,.7,1]}).bar(V(0,.4,0),V(0,0,0),.1,INK).build(wheel,cos(a)*R,sin(a)*R,0))}
 tick(t=>{wheel.rotation.z=-t*.16;cabins.forEach((c,i)=>c.rotation.z=t*.16+sin(t*1.3+i)*.06)})}

/* 童書城堡：門前攤開一本大故事書 */
{const r=ride(work("castle"),0,-38,{hit:[21,27,14],sign:[-1,1.6,11],y:9,size:15}),b=kit();
 b.box(16,8.5,10,K,0,0,0);
 for(let i=0;i<6;i++)for(const z of[4.6,-4.6])b.box(1.5,1.4,.9,K,-6.2+i*2.5,8.5,z);
 for(const x of[-8,8])for(const z of[4.6,-4.6]){b.cyl(2.2,2.35,12.5,W,x,0,z).cyl(2.5,2.5,.6,S,x,12.5,z).cyl(0,2.9,5.6,T,x,13.1,z).ball(.3,S,x,18.8,z,{glow:1,halo:1,n:8});if(z>0)for(const y of[4,8.6])b.box(1,1.6,.3,S,x,y,z+2.12,{glow:1}).box(1.4,.3,.5,WOOD,x,y-.3,z+2.15)}
 b.box(6.6,15,6.6,W,0,0,-.6).box(7.4,.7,7.4,S,0,15,-.6).cyl(0,5,7,B,0,15.7,-.6,{n:24}).box(1.3,2.2,.3,S,0,11,2.72,{glow:1,halo:1}).box(1.7,.3,.5,WOOD,0,10.7,2.8);
 for(const x of[-4.6,4.6])b.box(1.2,1.9,.3,S,x,4.6,5,{glow:1}).box(1.6,.3,.5,WOOD,x,4.3,5.1);
 b.box(3.8,3.2,.5,D,0,0,5).cyl(1.9,1.9,.5,D,0,2.95,5,{r:[PI/2,0,0]}).torus(2.1,.22,W,0,3.2,5.25,{n:24}).bar(V(0,22,-.6),V(0,25.8,-.6),.1,INK,{ol:0});
 for(const s of[-1,1]){b.box(3.6,.25,4.6,B,s*1.75,.25,9,{r:[0,0,s*.13]}).box(3.3,.45,4.2,W,s*1.62,.5,9,{r:[0,0,s*.13]});for(let i=0;i<4;i++)b.box(2.3,.06,.16,i?"#9a8f80":T,s*1.7,1.08,7.7+i*.85,{r:[0,0,s*.13],ol:0})}
 b.build(r.g);flag(r.g,0,25.8,-.6,S,1.2);
 const m=new THREE.Shape();m.absarc(0,0,2.6,.6,TAU-.6,false);m.absarc(1.5,0,1.95,TAU-.95,.95,true);
 const moon=kit().add(new THREE.ExtrudeGeometry(m,{depth:.6,bevelEnabled:false,curveSegments:20}),S,0,0,0,{r:[0,0,.5],glow:1}).build(r.g,14,25,-2);tick(t=>moon.position.y=25+sin(t*.8)*.6)}

/* K 線雲霄飛車：軌道是走勢線，旁邊立著紅綠 K 棒 */
{const cx=28,cz=-28,r=ride(work("coaster"),cx,cz,{hit:[33,18,20],sign:[4,2,10],y:7,size:17,dir:[.15,.42,1]}),b=kit();
 const c=curve([[13,2.6,-22],[17,5.5,-21.6],[21.5,9.6,-21.6],[25.5,5.8,-21.6],[30,12.5,-21.6],[34.5,8.4,-21.6],[39,16.4,-22],[43,14.6,-26],[42.6,10.5,-32],[37,6,-35.6],[29,8.6,-36.4],[21,4.4,-35.4],[15,2.8,-32.6],[12,2.4,-27]].map(p=>[p[0]-cx,p[1],p[2]-cz]),true);
 const N=170,rail=[[],[]],at=u=>{const p=c.getPointAt((u%1+1)%1),q=c.getTangentAt((u%1+1)%1),side=V().crossVectors(q,V(0,1,0)).normalize();return{p,q,side}};
 for(let i=0;i<N;i++){const{p,side}=at(i/N);rail[0].push(p.clone().addScaledVector(side,.75));rail[1].push(p.clone().addScaledVector(side,-.75));
  if(i%2==0)b.bar(p.clone().addScaledVector(side,-.8),p.clone().addScaledVector(side,.8),.09,INK,{ol:0,n:4});
  if(i%9==0){b.bar(V(p.x,0,p.z),p,.2,W);if(p.y>7)b.bar(V(p.x-1.6,0,p.z),V(p.x,p.y*.6,p.z),.13,W)}}
 for(const pts of rail)b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),N,.24,6,true),B);
 [[17,3.2,3.4,B],[21.5,7.2,3.6,T],[25.8,4,4.4,B],[30.2,9.2,4,T],[34.6,6,4.6,B],[39.4,11.6,5,B]].forEach(([x,y,h,k])=>b.bar(V(x-cx,0,3.4),V(x-cx,y+h+1.8,3.4),.14,INK,{ol:0}).box(1.8,h,1.8,k,x-cx,y,3.4));
 b.build(r.g);
 const cars=[S,T,K].map((k,i)=>{const q=kit().box(1.9,1.1,2.4,k,0,.35,0).box(1.5,.5,1.4,D,0,1.3,0,{ol:0}).ball(.5,"#f3cfae",-.4,1.9,0,{n:10}).ball(.5,"#f3cfae",.45,1.9,0,{n:10}).ball(.52,INK,-.4,2.05,-.1,{n:10,ol:0,s:[1,.8,1]}).ball(.52,WOOD,.45,2.05,-.1,{n:10,ol:0,s:[1,.8,1]});if(!i)q.cyl(.3,.8,1,B,0,.2,1.5,{r:[PI/2,0,0],n:12}).ball(.25,S,0,.8,2,{glow:1,halo:1,n:8});return q.build(r.g)});
 let u=.02,last=0;const len=c.getLength(),aim=V();
 tick(t=>{const dt=min(.05,max(0,t-last));last=t;const y=at(u).p.y;u=(u+dt*(2.6+Math.sqrt(max(0,17-y)*9))/len)%1;
  cars.forEach((k,i)=>{const{p,q}=at(u-i*2.9/len);k.position.copy(p);k.lookAt(r.g.localToWorld(aim.copy(p).add(q)))})})}

/* 手作旋轉木馬 */
{const r=ride(work("carousel"),-16.5,-4.5,{hit:[15,16,15],sign:[0,.8,8.6],y:6,size:11}),b=kit();
 b.cyl(7.2,7.4,.7,S,0,0,0,{n:36}).cyl(6.7,6.7,.4,W,0,.7,0,{n:36});b.build(r.g);
 const s=kit().cyl(1.4,1.4,8,W,0,1,0,{n:12});for(let i=0;i<6;i++){const a=i/6*TAU;s.box(.9,3.4,.2,[T,K,S][i%3],cos(a)*1.4,3,sin(a)*1.4,{r:[0,PI/2-a,0],ol:.5})}
 stripedCone(s,8,5,16,[B,W],0,9,0);s.cyl(8,8,.7,S,0,8.4,0,{n:32});
 for(let i=0;i<16;i++){const a=(i+.5)/16*TAU;s.ball(.75,i%2?W:B,cos(a)*7.8,8.4,sin(a)*7.8,{n:10,s:[1,.8,1]});if(i%2)s.ball(.24,S,cos(a)*8.1,9.1,sin(a)*8.1,{glow:1,halo:1,n:8})}
 s.ball(.8,S,0,14.3,0);const spin=s.build(r.g),horses=[];
 for(let i=0;i<6;i++){const a=i/6*TAU,c=[W,K,T][i%3],m=i%3==0?B:W,h=kit();
  h.bar(V(0,-2.6,0),V(0,5,0),.1,S,{ol:.5}).ball(1,c,0,0,0,{s:[.62,.66,1.25]}).ball(.6,c,0,.75,1.05,{s:[.55,1.35,.6],r:[.5,0,0]}).ball(.5,c,0,1.55,1.6,{s:[.6,.62,1.15],r:[.4,0,0]}).ball(.4,m,0,1.05,.65,{s:[.35,1.5,.6],r:[.5,0,0],ol:.6}).box(.85,.25,.8,m,0,.55,-.1).ball(.35,m,0,.05,-1.35,{s:[.5,1.4,.6],r:[-.4,0,0],ol:.6}).cyl(0,.12,.4,c,.15,1.9,1.35,{n:5,ol:.5}).cyl(0,.12,.4,c,-.15,1.9,1.35,{n:5,ol:.5});
  for(const[x,z,q]of[[-.3,.8,-.7],[.3,.8,-.3],[-.3,-.8,.6],[.3,-.8,.3]])h.cyl(.16,.13,1.3,c,x,-1.55,z-q*.6,{r:[q,0,0],n:7,ol:.7});
  const o=h.build(spin,cos(a)*5.1,3.7,sin(a)*5.1);o.rotation.y=-a;horses.push(o)}
 tick(t=>{spin.rotation.y=-t*.45;horses.forEach((h,i)=>h.position.y=3.7+sin(t*2.3+i*2.1)*.7)})}

/* AI 白板教室：白板會自己寫字畫圖 */
{const r=ride(work("board"),16.5,-4.5,{hit:[15,14,10],sign:[-4,.3,10],y:5.4,size:10}),b=kit();
 b.box(14,8,8,S,0,0,0).box(14.6,.6,8.6,WOOD,0,0,0);prism(b,17,5,9.6,B,0,8,0);b.box(1.8,4,1.8,K,4.2,9.2,-1.5).box(2.2,.5,2.2,W,4.2,13.2,-1.5);
 b.box(11.4,6.2,.4,WOOD,0,1.4,4.1).box(11,.3,.9,W,0,1.1,4.5).box(.9,.3,.4,B,-3,1.4,4.6).box(.9,.3,.4,T,-1.6,1.4,4.6).cyl(.9,.9,.3,W,0,10,4.75,{r:[PI/2,0,0]}).bar(V(0,10.1,5),V(0,10.7,5),.06,INK,{ol:0}).bar(V(0,10.1,5),V(.4,10.1,5),.06,INK,{ol:0});
 b.cyl(.55,.55,6,S,8.4,1.2,3.6,{n:6}).cyl(.55,0,1.2,"#f3cfae",8.4,0,3.6,{n:6}).cyl(.55,.55,.8,K,8.4,7.2,3.6,{n:12}).box(.3,1.6,.9,S,-7.1,3.5,0,{glow:1}).box(.3,1.6,.9,S,7.1,3.5,0,{glow:1});
 b.build(r.g);
 let prog=1;const strokes=[[[60,230],[150,80],[240,230],[60,230]],[[150,80],[150,230]],[[150,212],[168,212],[168,230]]],text=["a²＋b²","＝c²"];
 const tex=textTex(640,350,(x,w,h)=>{x.fillStyle="#fffdf6";x.fillRect(0,0,w,h);x.lineWidth=8;x.lineCap=x.lineJoin="round";let left=prog*1.05*3;
  strokes.forEach((s,i)=>{const p=clamp(left-i*.5,0,.5)*2;if(!p)return;x.strokeStyle=i?B:INK;x.beginPath();x.moveTo(...s[0]);const L=s.length-1;for(let k=0;k<L;k++){const q=clamp(p*L-k,0,1);if(q)x.lineTo(lerp(s[k][0],s[k+1][0],q),lerp(s[k][1],s[k+1][1],q))}x.stroke()});
  const n=Math.floor(clamp((left-1.5)/1.2,0,1)*8+.001);x.font=`700 78px ${FONT}`;x.fillStyle=T;x.fillText(text[0].slice(0,n),310,150);x.fillText(text[1].slice(0,max(0,n-5)),350,250);
  x.fillStyle=INK;x.font=`700 34px ${FONT}`;if(left>2.9)x.fillText("懂了嗎？",70,305)});
 const m=new THREE.Mesh(new THREE.PlaneGeometry(10.6,5.6),new THREE.MeshBasicMaterial({map:tex}));m.position.set(0,4.5,4.34);r.g.add(m);
 let step=-1;tick(t=>{const p=RM?1:min(1,(t%11)/7),s=Math.floor(p*70);if(s!=step){step=s;prog=p;tex.redraw()}})}

/* 顧客預言帳篷 */
{const r=ride(work("tent"),-38,-2.5,{hit:[13,16,14],sign:[3.5,.8,8.2],y:5.5,size:10,dir:[-.12,.6,.9]}),b=kit();
 stripedCone(b,6.2,11.5,16,[W,B],0,.05,0);
 const s=new THREE.Shape([new THREE.Vector2(-1.9,0),new THREE.Vector2(1.9,0),new THREE.Vector2(0,6)]);b.add(new THREE.ExtrudeGeometry(s,{depth:.25,bevelEnabled:false}),D,0,0,6.02,{r:[-Math.atan(6.2/11.5),0,0]});
 b.bar(V(0,11,0),V(0,14.4,0),.12,INK,{ol:0});for(const a of[.5,2.6,3.7,5.8])b.bar(V(cos(a)*5.4,1.8,sin(a)*5.4),V(cos(a)*7.4,0,sin(a)*7.4),.07,INK,{ol:0});
 b.cyl(1.2,1.5,1.1,S,-2.8,0,6.6,{n:12}).cyl(.5,.8,.5,D,-2.8,1.1,6.6,{n:10});b.build(r.g);flag(r.g,0,14.4,0,T);
 const orb=new THREE.Mesh(new THREE.SphereGeometry(1.1,20,14),new THREE.MeshBasicMaterial({color:"#5cc0bd"}));orb.position.set(-2.8,2.5,6.6);r.g.add(orb);
 const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:haloTex,color:"#7fe3df",transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));halo.position.copy(orb.position);r.g.add(halo);
 tick(t=>{const k=1+sin(t*2)*.08;orb.scale.setScalar(k);halo.scale.setScalar(6*k)})}

/* 單字小火車：軌道繞園區一圈，右側是車站 */
const train={};
{const r=ride(work("train"),42.5,1,{hit:[7,9,10],sign:[-1.5,.8,7],y:3,size:8,dir:[-.75,.6,.9]});
 const c=curve(round(49,49,0,0,60,4),true),L=c.getLength(),b=kit(),rails=[[],[]],n=260;
 for(let i=0;i<n;i++){const p=c.getPointAt(i/n),q=c.getTangentAt(i/n),s=V(-q.z,0,q.x);rails[0].push(p.clone().addScaledVector(s,.85).setY(.42));rails[1].push(p.clone().addScaledVector(s,-.85).setY(.42));if(i%2==0)b.add(new THREE.BoxGeometry(.6,.22,2.7),WOOD,p.x,.2,p.z,{r:[0,Math.atan2(-q.z,q.x),0],ol:.5})}
 for(const pts of rails)b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts,true),n,.12,5,true),D,0,0,0,{ol:0});b.build(scene);
 const st=kit().box(5,.8,10,W,0,0,0).box(4,4.6,5,S,-.2,.8,0).box(1.4,2.6,.2,D,-.2,.8,2.52).box(.2,1.4,1.4,S,1.85,2.6,1.2,{glow:1}).box(.2,1.4,1.4,S,1.85,2.6,-1.2,{glow:1});
 prism(st,6.4,2.6,8,T,0,5.4,0);for(const z of[-4.4,4.4])st.bar(V(2,.8,z),V(2,4.4,z),.14,D).ball(.4,S,2,4.7,z,{glow:1,halo:1,n:10});st.build(r.g);
 const wheels=(k,zs)=>{for(const z of zs)for(const x of[-1.15,1.15])k.cyl(.62,.62,.3,D,x,.5,z,{r:[0,0,PI/2],n:14})};
 const e=kit().box(2.4,.5,5.6,D,0,.9,0).cyl(1.15,1.15,3.4,B,0,.85,1,{r:[PI/2,0,0],n:18}).cyl(1.2,1.2,.3,S,0,2.4,2.8,{r:[PI/2,0,0],n:18}).box(2.6,3,2,B,0,1.3,-1.7).box(3,.35,2.6,D,0,4.3,-1.7).box(2.7,1,1.1,"#ffe9b0",0,2.7,-1.7,{ol:.6}).cyl(.65,.4,1.5,D,0,3.5,2,{n:12}).ball(.42,S,0,3.75,.6,{n:10}).ball(.35,S,0,2.6,3.2,{glow:1,halo:1,n:10}).cyl(.1,1.2,1,D,0,.4,3.1,{r:[PI/2,0,0],n:4});
 wheels(e,[-1.7,.2,1.9]);const cars=[e.build(scene)];
 [["ABC",S,INK],["TOEIC",T,W]].forEach(([s,k,tc])=>{const q=kit().box(2.5,2.4,5,k,0,1.2,0).box(2.1,.4,4.6,D,0,3.4,0,{ol:.5});wheels(q,[-1.5,1.5]);[W,K,S,T].forEach((c,i)=>q.box(1.5,1.1,.9,c,sin(i*5)*.2,3.6,-1.6+i*1.07,{r:[0,sin(i*3)*.3,0]}));q.bar(V(0,1,2.3),V(0,1,3.6),.12,INK,{ol:0});
  const g=q.build(scene),tex=textTex(320,150,(x,w,h)=>{x.fillStyle=k;x.fillRect(0,0,w,h);x.fillStyle=tc;x.textAlign="center";x.font=`700 88px ${FONT}`;x.fillText(s,w/2,106)});
  for(const d of[-1,1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(4.2,1.95),new THREE.MeshToonMaterial({map:tex,gradientMap:grad}));m.position.set(d*1.27,2.4,0);m.rotation.y=d*PI/2;g.add(m)}cars.push(g)});
 cars.forEach(g=>{const h=new THREE.Mesh(new THREE.BoxGeometry(4,6,6.5));h.position.y=2.5;h.visible=false;h.userData.ride=r;g.add(h);r.hits.push(h)});
 const puffs=Array.from({length:6},()=>kit().ball(.8,W,0,0,0,{n:10}).build(scene,0,-50,0,false)),born=puffs.map(()=>-9);let next=0,nt=0;
 const aim=V(),chim=V();
 r.follow=()=>cars[0].position;train.r=r;
 tick(t=>{const u=(.86+t*4.6/L)%1;cars.forEach((g,i)=>{const v=(u-i*6.3/L+1)%1,p=c.getPointAt(v);g.position.set(p.x,.3+(sin(t*14+i*2)>.4?.05:0),p.z);g.lookAt(aim.copy(g.position).add(c.getTangentAt(v)))});
  if(!RM&&(t>nt||nt>t+1)){nt=t+.5;puffs[next].position.copy(cars[0].localToWorld(chim.set(0,5.4,2)));born[next]=t;next=(next+1)%puffs.length}
  puffs.forEach((p,i)=>{const a=(t-born[i])/3;if(a<0||a>=1){p.scale.setScalar(.001);return}p.position.y=5.8+a*6;p.scale.setScalar(sin(min(1,a*1.6)*PI*.62)*(a>.7?(1-a)/.3:1)*1.3+.001)})})}

/* 湖心寶藏島 */
{const r=ride(work("island"),...LAKE,{hit:[14,10,9],sign:[-7.5,.3,7],y:3,size:9,dir:[-.3,1.05,.8]}),b=kit();
 b.ball(1,S,0,.1,0,{s:[7,1.1,4.6],n:32}).ball(1,G,-.6,.7,-.3,{s:[4.9,1.2,3],n:26});
 let p=V(-1.8,1.4,-.4);for(let i=0;i<5;i++){const q=V(p.x+.12+i*.14,p.y+1.25,p.z);b.bar(p,q,.36-i*.03,WOOD,{ol:.8});p=q}
 for(let i=0;i<7;i++){const a=i/7*TAU;for(let j=0;j<3;j++)b.ball(1,j%2?G:"#4f9a4a",p.x+cos(a)*(.8+j*1.05),p.y+.35-j*j*.32,p.z+sin(a)*(.8+j*1.05),{s:[.85,.16,.5-j*.1],r:[0,-a,0],n:8,ol:.7})}
 b.ball(.36,D,p.x+.4,p.y-.3,p.z+.3,{n:8}).ball(.36,D,p.x-.35,p.y-.35,p.z+.35,{n:8});
 b.box(2.3,1.2,1.5,D,2.2,1.4,.9).cyl(.75,.75,2.3,B,2.2,1.45,.9,{r:[0,0,PI/2],n:16}).box(.5,.6,.2,S,2.2,2.1,1.7,{glow:1,halo:1});
 for(const[x,z]of[[3.9,1.6],[4.4,1],[.6,2.2],[1.1,2.6]])b.cyl(.35,.35,.16,S,x,1,z,{n:10});
 b.bar(V(4.6,.6,-.8),V(4.6,5,-.8),.1,INK,{ol:0});b.build(r.g);flag(r.g,4.6,5,-.8,B);
 const boat=kit().add(new THREE.SphereGeometry(1,14,8,0,TAU,PI/2,PI/2),B,0,.75,0,{s:[.95,.75,2]}).cyl(1,1,.12,WOOD,0,.7,0,{s:[.95,1,2],n:16}).ball(.55,"#f3cfae",0,2.1,-.2,{n:12}).cyl(.3,.65,1.1,T,0,.8,-.2,{n:10}).cyl(0,.75,.6,S,0,2.4,-.2,{n:14}).bar(V(-.4,1.4,.1),V(-2,.1,.8),.08,WOOD).bar(V(.4,1.4,.1),V(2,.1,.8),.08,WOOD).build(scene),aim=V();
 const path=curve(round(11.4,7.2,...LAKE,24),true);tick(t=>{const u=(t*.018+.2)%1,p=path.getPointAt(u);boat.position.set(p.x,.1+sin(t*1.7)*.07,p.z);boat.lookAt(aim.copy(boat.position).add(path.getTangentAt(u)));boat.rotation.z=sin(t*1.4)*.05})}

/* 魔藥大釜：藥水會冒泡，旁邊擺著藥水瓶 */
{const r=ride(work("cauldron"),32,17,{hit:[13,12,10],sign:[-4.6,.3,6.4],y:4.8,size:9.5}),b=kit(),P="#7d5fb0",L="#8fd694",IRON="#4b4058";
 b.cyl(6,6.2,.4,S,0,0,0,{n:30});
 for(let i=0;i<7;i++){const a=i/7*TAU;b.ball(.75,"#cfc3b4",cos(a)*3.6,.7,sin(a)*3.6,{s:[1,.75,1],n:8})}
 for(let i=0;i<3;i++){const a=i/3*TAU+.5;b.bar(V(cos(a)*2.6,2.6,sin(a)*2.6),V(cos(a)*3.5,.4,sin(a)*3.5),.32,D)}
 for(const a of[.3,1.35,2.4])b.bar(V(cos(a)*2.4,.75,sin(a)*2.4),V(-cos(a)*2.4,.75,-sin(a)*2.4),.34,WOOD);
 b.cyl(0,.9,1.7,S,-.7,.9,.9,{n:7,glow:1,halo:1}).cyl(0,.7,1.3,B,.8,.9,1,{n:7});
 b.add(new THREE.SphereGeometry(4,26,14,0,TAU,.82,PI-.82),IRON,0,5.1,0,{s:[1.08,.92,1.08]});
 b.cyl(3.1,3.1,.2,L,0,7.4,0,{n:30,ol:0}).torus(3.25,.34,P,0,7.65,0,{r:[PI/2,0,0]});
 for(const s of[-1,1])b.torus(.75,.2,S,s*4.55,5.6,0,{n:16});
 b.bar(V(1.2,7.3,-.6),V(3.6,11.2,-1.8),.2,WOOD).ball(.4,S,3.6,11.2,-1.8,{n:10});
 for(const[x,z,c,k]of[[4.9,3.3,B,1],[3.5,4.5,T,.8],[5.6,1.6,S,.8]])b.ball(.75*k,c,x,.4+.7*k,z,{n:12}).cyl(.26*k,.3*k,.8*k,W,x,.4+1.25*k,z,{n:10}).cyl(.2*k,.2*k,.3*k,WOOD,x,.4+2.05*k,z,{n:8});
 b.build(r.g);
 const pops=Array.from({length:6},(_,i)=>kit().ball(.5,i%3?L:W,0,0,0,{n:10}).build(r.g,0,0,0,false));
 tick(t=>pops.forEach((o,i)=>{const u=(t*.32+i/6)%1,a=i*2.4;o.position.set(cos(a)*(.5+i*.3)+sin(t*2+i)*.2,7.5+u*4.6,sin(a)*(.5+i*.3));o.scale.setScalar(max(.001,sin(min(1,u*1.15)*PI)*(.6+i%3*.3)))}))}

/* ---------- 湖畔施工區：依 works.js 的 MORE 依序蓋，沒有作品時整區不顯示 ---------- */
const TYPES={
 booth(g,c){const k=kit().cyl(5.4,5.6,.3,S,0,0,0,{n:28}).box(7,3,3.6,W,0,.3,0).box(7.6,.35,4.2,WOOD,0,3.3,0);
  for(const x of[-3.3,3.3])for(const z of[-1.7,1.7])k.bar(V(x,3.4,z),V(x,7.4,z),.14,D);
  for(let i=0;i<7;i++){const x=-3.6+i*1.2,q=i%2?W:c;k.box(1.2,.3,5.6,q,x,7.4,.3,{r:[.28,0,0]}).ball(.6,q,x,6.8,2.95,{s:[1,.8,.35],n:10})}
  [B,T,S,K].forEach((q,i)=>k.ball(.62,q,-2.3+i*1.5,4.2,.7));k.ball(.3,S,0,6.6,1.2,{glow:1,halo:1,n:8});k.build(g)},
 balloon(g,c){kit().cyl(4,4.2,.3,S,0,0,0,{n:26}).build(g);const b=kit().box(2.4,1.8,2.4,WOOD,0,0,0).ball(3.9,(i)=>Math.floor(i/2)%4<2?c:W,0,8.4,0,{s:[1,1.1,1],n:16}).cyl(1.3,.9,.7,D,0,3.9,0).ball(.3,S,0,3,0,{glow:1,halo:1,n:8});for(const x of[-1,1])for(const z of[-1,1])b.bar(V(x,1.8,z),V(x*1.1,4.8,z*1.1),.07,INK,{ol:0});const o=b.build(g);tick(t=>o.position.y=1.6+sin(t*.9)*.9)},
 tower(g,c){const k=kit().cyl(4.6,4.8,.5,S,0,0,0,{n:26}).box(1.6,14,1.6,W,0,.5,0).cyl(0,2.2,2.4,c,0,14.5,0,{n:4});for(let y=2;y<14;y+=2.4)k.box(1.75,.2,1.75,T,0,y,0,{ol:0});k.build(g);
  const s=kit();for(const[w,d,x,z]of[[4.6,1,0,1.5],[4.6,1,0,-1.5],[1,2.2,1.8,0],[1,2.2,-1.8,0]])s.box(w,1,d,c,x,0,z);[K,T,S].forEach((q,i)=>s.ball(.5,q,-1.4+i*1.4,1.5,1.5,{n:10}));const o=s.build(g);tick(t=>{const u=(t/5)%1;o.position.y=u<.55?lerp(1,11.4,ease(u/.55)):u<.72?11.4:u<.84?lerp(11.4,1,((u-.72)/.12)**2):1})},
 teacup(g,c){const plate=kit().cyl(5.2,5.4,.6,W,0,0,0,{n:32}).torus(4.8,.14,c,0,.65,0,{r:[PI/2,0,0]}).build(g),cups=[B,T,S].map((q,i)=>{const a=i/3*TAU;return kit().cyl(1.7,1,1.7,q,0,0,0).cyl(1.45,1.45,.1,D,0,1.66,0,{ol:0}).torus(.6,.16,q,1.7,.9,0,{n:14}).ball(.5,"#f3cfae",0,2.1,0,{n:10}).build(plate,cos(a)*2.9,.6,sin(a)*2.9)});
  tick(t=>{plate.rotation.y=t*.3;cups.forEach((q,i)=>q.rotation.y=-t*(1+i*.25))});const f=kit();for(const x of[-6,6])f.cyl(0,.6,1.6,B,x,0,2);f.build(g)}};
const SLOTS=[[-32,17],[-31.5,28.5],[31.5,28.5],[-23,40],[23,40]];
MORE.slice(0,SLOTS.length).forEach((w,i)=>{const r=ride(w,...SLOTS[i],{hit:[10,10,8],sign:[0,.8,5.6],y:4.5,size:9});(TYPES[w.type]||TYPES.booth)(r.g,w.c||S)});
if(MORE.length){kit().cyl(.16,.2,1.6,D,12,0,11.4,{n:7}).build(scene);sign(scene,"湖畔施工區","還沒上線的作品",INK,12,1.2,11.5,{k:.8,bg:S});$("soonNote").hidden=false}

/* ---------- 大門、噴水池、樹、雲、小丸人 ---------- */
{const k=kit();for(const x of[-5.4,5.4]){k.box(2,8,2,W,x,0,44).box(2.5,.6,2.5,S,x,8,44).cyl(0,1.9,2.6,x<0?T:B,x,8.6,44,{n:4,r:[0,PI/4,0]}).ball(.35,S,x,11.4,44,{glow:1,halo:1,n:8})}
 k.box(13,3,.8,B,0,7.2,44);k.build(scene);
 const tex=textTex(900,200,(x,w,h)=>{x.fillStyle=B;x.fillRect(0,0,w,h);x.textAlign="center";x.font=`900 130px 'Chiron GoRound TC',${FONT}`;x.fillStyle="#1b6262";x.fillText("小丸童樂園",w/2+6,150);x.fillStyle=W;x.fillText("小丸童樂園",w/2,144)});
 for(const s of[1,-1]){const m=new THREE.Mesh(new THREE.PlaneGeometry(11.6,2.58),new THREE.MeshBasicMaterial({map:tex}));m.position.set(0,8.7,44+s*.43);if(s<0)m.rotation.y=PI;scene.add(m)}}
{kit().cyl(4,4.2,1,W,0,0,-12,{n:32}).cyl(3.5,3.5,.12,T,0,1,-12,{n:32,ol:0}).cyl(.5,.7,2.4,W,0,1,-12,{n:12}).cyl(1.6,.5,.6,S,0,3.2,-12,{n:18}).build(scene);
 const n=70,p=new Float32Array(n*3),g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.BufferAttribute(p,3));
 const jets=new THREE.Points(g,new THREE.PointsMaterial({color:"#7cc9c9",size:.55}));jets.frustumCulled=false;scene.add(jets);
 tick(t=>{for(let i=0;i<n;i++){const u=(t*.75+i/n*7)%1,a=(i%10)/10*TAU,r=u*3;p[i*3]=cos(a)*r;p[i*3+1]=3.8+u*7.5-u*u*10.2;p[i*3+2]=-12+sin(a)*r}g.attributes.position.needsUpdate=true})}
{const k=kit(),tree=(x,z,s,i)=>{const c=[T,G,"#3f9f8f","#4f9a4a"][i%4];k.cyl(.28*s,.36*s,2.4*s,WOOD,x,0,z,{n:7});if(i%5==3){k.cyl(0,2*s,3*s,c,x,1.6*s,z,{n:12}).cyl(0,1.5*s,2.6*s,c,x,3.4*s,z,{n:12})}else{k.ball(1.75*s,c,x,3.7*s,z,{s:[1,1.12,1],n:12});if(i%3==0)k.ball(1.1*s,c,x+1.2*s,2.9*s,z+.3*s,{n:10})}};
 [[-45,-39],[-40,-44],[-20,-42],[-14.5,-45],[-20,-33],[-44,-12],[-45,8],[-46,15],[-21,14.5],[-41,36],[-37,40],[-44,22],[-13,41.5],[13,41.5],[38,39],[42,34],[44,22],[23,14],[37,-10],[43,-14],[-8.6,-22],[8.6,-22],[-6,1],[6.5,0],[-8,-3],[8,-4],[20,-44],[36,-43],[14.5,-44],[44,-40],[28,-9],[-31,44],[31,44],[33,3.5]].forEach(([x,z],i)=>tree(x,z,.85+.3*abs(sin(i*2.3)),i));
 for(let i=0;i<60;i++){const a=i*2.4,x=cos(a)*(8+i*.68),z=sin(a)*(8+i*.68);if(abs(x)<46&&abs(z)<46&&hypot(x/22.5,(z-26)/17)>1)k.ball(.22,[B,K,W,S][i%4],x,.35,z,{n:6,ol:.6})}
 for(const[x,z]of[[-3.4,9],[3.4,1.5],[-3.4,-20],[3.4,-26],[-22,-19.5],[22,-18.5],[-24.5,-8],[25,-4],[-18,9.6],[18,9.6],[-4,41.5],[4,41.5]])k.bar(V(x,0,z),V(x,4,z),.13,D).ball(.48,S,x,4.4,z,{glow:1,halo:1,n:10}).cyl(.1,.6,.4,D,x,4.75,z,{n:8});
 k.build(scene)}
const clouds=[[-52,4,-72,1.3],[48,2,-76,1.5],[80,-5,6,1.1],[-80,-4,16,1.2]].map(([x,y,z,s],i)=>{const k=kit();[[0,0,3.4],[3.6,-.5,2.5],[-3.6,-.4,2.7],[1.5,1.4,2.4]].forEach(([a,b,r])=>k.ball(r*s,W,a*s,b*s,0,{s:[1,.75,.8]}));const o=k.build(scene,x,y,z,false);tick(t=>o.position.x=x+sin(t*.07+i*2)*7);return o});
/* 小丸人在步道上散步 */
[["west",B,INK],["east",T,WOOD],["ring",S,INK],["mid",K,D],["ring",T,"#c7793a"],["west",S,WOOD],["east",K,INK],["up",W,D],["main",B,WOOD]].forEach(([way,c,hair],i)=>{
 const o=kit().cyl(.35,.85,1.7,c,0,.35,0,{n:12}).ball(.85,"#f6d4b4",0,2.6,0,{n:14}).ball(.9,hair,0,2.85,-.14,{n:14,s:[1,.86,.95],ol:.8}).ball(.09,INK,-.3,2.5,.82,{n:6,ol:0}).ball(.09,INK,.3,2.5,.82,{n:6,ol:0}).ball(.14,K,-.52,2.3,.68,{n:6,ol:0}).ball(.14,K,.52,2.3,.68,{n:6,ol:0}).ball(.26,D,-.32,.3,.1,{n:8}).ball(.26,D,.32,.3,.1,{n:8}).build(scene);
 const c2=ways[way],L=c2.getLength(),aim=V(),off=i%2?.8:-.8;
 tick(t=>{let u=(t*1.7/L+i*.37),d=1;if(c2.closed){u%=1;if(i%4==0){u=1-u;d=-1}}else{u%=2;if(u>1){u=2-u;d=-1}}u=clamp(u,.001,.999);
  const p=c2.getPointAt(u),q=c2.getTangentAt(u);o.position.set(p.x-q.z*off,.15+abs(sin(t*6+i))*.22,p.z+q.x*off);o.lookAt(aim.copy(o.position).addScaledVector(q,d));o.rotation.z=sin(t*6+i)*.07})});

/* ---------- 光線、星星、煙火 ---------- */
const amb=new THREE.HemisphereLight("#ffffff","#f3dfc0",2),sun=new THREE.DirectionalLight("#fff4dd",1.35);
sun.position.set(-48,82,52);sun.castShadow=true;sun.shadow.mapSize.setScalar(small?1024:2048);
Object.assign(sun.shadow.camera,{left:-72,right:72,top:72,bottom:-72,near:10,far:210});sun.shadow.bias=-.0006;sun.shadow.normalBias=.18;sun.shadow.radius=2;
scene.add(amb,sun);
const lamps=[[0,9,-27,"#ffd58a"],[-16.5,7,4,"#ffb98a"],[-33,14,-18,"#ffd58a"]].map(([x,y,z,c])=>{const l=new THREE.PointLight(c,0,40,1.4);l.position.set(x,y,z);scene.add(l);return l});
const starGeo=new THREE.BufferGeometry();{const p=[];for(let i=0;i<260;i++){const a=i*2.399,y=-1+2*((i*.618)%1),r=Math.sqrt(max(.05,1-min(1,y*y)));p.push(cos(a)*r*420,y*420,sin(a)*r*420)}starGeo.setAttribute("position",new THREE.Float32BufferAttribute(p,3))}
const stars=new THREE.Points(starGeo,new THREE.PointsMaterial({color:"#ffe9b8",size:2.4,sizeAttenuation:false,transparent:true,opacity:0,depthWrite:false}));scene.add(stars);
const FW=[[-66,22,-30,"#ff9d96"],[26,26,-66,"#ffd98a"],[60,18,-36,"#7fe0da"]].map(([x,y,z,c],j)=>{const n=80,g=new THREE.BufferGeometry(),p=new Float32Array(n*3),d=Array.from({length:n},(_,i)=>{const q=1-2*(i+.5)/n,r=Math.sqrt(1-q*q);return[cos(i*2.4)*r,q,sin(i*2.4)*r]});g.setAttribute("position",new THREE.BufferAttribute(p,3));
 const m=new THREE.Points(g,new THREE.PointsMaterial({color:c,map:haloTex,size:5,transparent:true,opacity:0,depthWrite:false,blending:THREE.AdditiveBlending}));m.position.set(x,y,z);m.frustumCulled=false;scene.add(m);
 return t=>{const u=((t+j*1.7)%5.1)/2.4;m.visible=!RM&&nightK>.5&&u<1;if(!m.visible)return;const r=14*(1-(1-u)**3);d.forEach((q,i)=>{p[i*3]=q[0]*r;p[i*3+1]=q[1]*r-u*u*5;p[i*3+2]=q[2]*r});g.attributes.position.needsUpdate=true;m.material.opacity=(1-u)*1.2}});
const store={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}}}; // 無痕模式等情況存不了就算了
let night=store.get("park-night")=="1",nightK=+night;
const cDay=new THREE.Color("#ffffff"),cNight=new THREE.Color("#8fa6dc"),sDay=new THREE.Color("#fff4dd"),sNight=new THREE.Color("#a9c0ff");
function light(){const k=nightK;amb.color.lerpColors(cDay,cNight,k);amb.intensity=lerp(2,1.15,k);sun.color.lerpColors(sDay,sNight,k);sun.intensity=lerp(1.35,.75,k);
 hatch.lo.value=lerp(.66,.2,k);hatch.hi.value=lerp(.8,.34,k);
 glowMat.color.lerpColors(DAYG,NIGHTG,k);haloMat.opacity=k;stars.material.opacity=k;lamps.forEach(l=>l.intensity=k*55)}
light();
const nightUI=()=>{stage.classList.toggle("night",night);$("night").textContent=night?"白天":"夜晚"};nightUI();
$("night").onclick=()=>{night=!night;nightUI();store.set("park-night",+night)};
$("night").removeAttribute("aria-pressed");

/* ---------- 鏡頭 ---------- */
const ctl=new OrbitControls(camera,canvas);
Object.assign(ctl,{enableDamping:!RM,dampingFactor:.08,minDistance:14,maxPolarAngle:1.46,screenSpacePanning:false,zoomSpeed:.8});
let W0=1,H0=1,sel=null,tw=null;const off=[0,0],prev=V(),tmp=V();
const tan=()=>Math.tan(camera.fov*PI/360);
const LAND=matchMedia("(orientation:landscape) and (max-height:500px)"); // 手機橫拿，和 index.html 的條件一致
const goal=r=>{ // 回傳 {目標點, 鏡頭位置, 畫面偏移}
 const a=W0/H0,land=LAND.matches,phone=!land&&W0<=760;
 if(!r){const d=max(66/tan()/1.24,(phone?54:63)/(tan()*a));return{t:V(0,2,phone?4:3),p:(phone?V(.1,1.5,1):V(.26,.72,1)).normalize().multiplyScalar(d*(land?1.12:1)).add(V(0,2,3)),o:[land?(office?W0*.24:-W0*.1):0,phone?0:H0*(land?.06:.02)]}}
 const t=r.follow?r.follow().clone().setY(3):r.look.clone(),card=$("info"),side=land?card.offsetWidth+16:390,usableW=phone?1:max(.5,1-side/W0);
 const top=58,free=max(90,card.offsetTop-top),usableH=phone?min(.5,(free+24)/H0):land?.66:.82; // 直拿：設施放在按鈕列和卡片之間
 const d=r.size/tan()/min(usableH,a*usableW)*1.05;
 return{t,p:r.dir.clone().multiplyScalar(d*(r.follow?1.5:1)).add(t),o:phone?[0,H0/2-top-free/2]:[land?side/2:min(195,W0*.2),0]}};
const setOff=()=>camera.setViewOffset(W0,H0,off[0],off[1],W0,H0);
function fly(r,sec=1.5){tw={r,p:camera.position.clone(),t:ctl.target.clone(),o:[...off],k:0,sec:RM?0:sec};ctl.enabled=false}
function resize(){const w=stage.clientWidth,h=stage.clientHeight;if(!w||!h||(w==W0&&h==H0))return;W0=w;H0=h;renderer.setSize(w,h,false);camera.aspect=w/h;setOff();
 ctl.maxDistance=goal(null).p.length()*1.25;if(ready&&(sel||!moved))fly(sel,.4);else if(ready){[off[0],off[1]]=goal(null).o;setOff()}} // 自己轉過的視角不重置，只更新畫面偏移
let ready=false,moved=false;ctl.addEventListener("start",()=>moved=true);
canvas.addEventListener("wheel",e=>{if(tw)e.preventDefault()},{passive:false}); // 飛行中不要捲動整頁

/* ---------- 選設施 ---------- */
let opener=null,office=false,tour=null;
// 作品專屬網址：#作品id 或 #office。用 replaceState，不增加瀏覽紀錄
const setHash=h=>{try{history.replaceState(null,"",location.pathname+location.search+(h?"#"+h:""))}catch{}};
const tourBtn=make("button","btn tourbtn","導覽全園");tourBtn.type="button";$("stops").append(tourBtn);
const chips=new Map();
[...rides].sort((a,b)=>rank(a.w)-rank(b.w)).forEach(r=>{const b=make("button","btn",r.w.tr);b.type="button";b.style.setProperty("--c",r.w.c);b.setAttribute("aria-pressed","false");b.setAttribute("aria-label",`${r.w.tr}：${r.w.n}`);b.onclick=()=>pick(r,b);$("stops").append(b);chips.set(r,b)});
const fill=(id,list)=>{$(id).replaceChildren(...(list||[]).map(x=>make("li","",x)));$(id).hidden=!list?.length};
const img=$("iImg"),shot=$("iShot"),zoom=$("zoom");img.onload=()=>img.style.opacity=1;img.onerror=()=>shot.hidden=true;
shot.onclick=()=>{$("zImg").src=img.src;$("zImg").alt=img.alt;zoom.showModal()};zoom.onclick=()=>zoom.close(); // 點截圖看完整畫面，點任何地方關閉
function show(w){ // 作品卡和園長室共用
 shot.hidden=!w.img;img.style.opacity=0;if(w.img){img.alt=`${w.n} 的畫面`;shot.setAttribute("aria-label",`放大 ${w.n} 的畫面`);img.src=w.img}
 fill("iTech",w.k);fill("iPts",w.p);$("iWait").textContent=w.w||"";$("iWait").hidden=!w.w;$("iBody").scrollTop=0;
 $("iBody").setAttribute("aria-label",w==ME?"關於園長":"作品介紹");
 const src=w.s&&w.s!=w.u;$("iSrc").hidden=!src;if(src){$("iSrc").href=w.s;$("iSrc").textContent=w==ME?"GitHub":"原始碼"}
 $("iName").textContent=w.n;$("iRide").textContent=w.r;$("iDesc").textContent=w.d;$("info").style.setProperty("--c",w.c);
 $("iGo").hidden=!w.u;$("iSoon").hidden=!!w.u||w==ME;if(w.u){$("iGo").href=w.u;$("iGo").textContent=w.t.includes("GitHub")?"看原始碼":"進入作品"}else{$("iGo").removeAttribute("href");$("iSoon").textContent=w.t?`${w.t}，還沒有網址`:""}
 $("info").classList.add("open");stage.classList.add("focus")}
function pick(r,from,touring){
 if(!touring)endTour();
 setHash(WORKS.includes(r.w)?r.w.id:"");sel=r;office=false;$("officeBtn").setAttribute("aria-expanded","false");opener=from||null;show(r.w);
 chips.forEach((b,q)=>b.setAttribute("aria-pressed",q==r));
 const b=chips.get(r),n=$("stops");n.scrollTo({left:b.offsetLeft-n.clientWidth/2+b.offsetWidth/2,behavior:RM?"auto":"smooth"});fly(r)}
function leave(){endTour();setHash("");office=false;$("officeBtn").setAttribute("aria-expanded","false");moved=false;if($("info").contains(document.activeElement))(opener||chips.get(sel)||$("home")).focus({preventScroll:true});sel=null;$("info").classList.remove("open");stage.classList.remove("focus");chips.forEach(b=>b.setAttribute("aria-pressed","false"));fly(null)}
$("close").onclick=$("home").onclick=leave;
function openOffice(){if(sel)leave();setHash("office");office=true;opener=$("officeBtn");show(ME);if(LAND.matches)fly(null);$("officeBtn").setAttribute("aria-expanded","true")}
$("officeBtn").onclick=()=>office?leave():openOffice();
function openHash(){const h=location.hash.slice(1),r=rides.find(r=>r.w.id==h&&WORKS.includes(r.w));if(r)pick(r);else if(h=="office")openOffice();return!!r||h=="office"}
addEventListener("hashchange",()=>{if(!openHash())leave()});

/* ---------- 自動導覽：依門票順序逛已上線的作品 ---------- */
const STOPS=rides.filter(r=>WORKS.includes(r.w)).sort((a,b)=>rank(a.w)-rank(b.w)),STAY=7; // 每站飛到後停留秒數
function pauseTour(v){if(tour){tour.paused=v;$("tPause").textContent=v?"繼續":"暫停"}}
function endTour(){tour=null;$("tour").hidden=true;tourBtn.textContent="導覽全園"}
function nextStop(){
 if(++tour.i>=STOPS.length)return leave();
 tour.left=STAY;pauseTour(false);$("tNum").textContent=`導覽 ${tour.i+1} / ${STOPS.length}`;$("tNext").textContent=tour.i==STOPS.length-1?"看全園":"下一站";$("tBar").style.transform="scaleX(0)";
 pick(STOPS[tour.i],tourBtn,true)}
function tourTick(sec){if(!tour||tour.paused||tw)return;tour.left-=sec;$("tBar").style.transform=`scaleX(${clamp(1-tour.left/STAY,0,1)})`;if(tour.left<=0)nextStop()}
tourBtn.onclick=()=>{if(tour)return leave();tour={i:-1};$("tour").hidden=false;tourBtn.textContent="結束導覽";nextStop()};
$("tPause").onclick=()=>pauseTour(!tour.paused);$("tNext").onclick=nextStop;
for(const e of["pointerdown","wheel"])canvas.addEventListener(e,()=>{if(tour)endTour()},{passive:true}); // 自己動手看就停止導覽
for(const e of["wheel","touchmove","pointerdown","keydown"])$("iBody").addEventListener(e,v=>{if(v.key!="Tab")pauseTour(true)},{passive:true}); // 在捲動看內容就先暫停
addEventListener("keydown",e=>{if(e.key=="Escape"&&!zoom.open&&(sel||office))leave()});

const ray=new THREE.Raycaster(),mouse=new THREE.Vector2(),hits=rides.flatMap(r=>r.hits);
let hover=null,down=null;const touches=new Set();
const at=e=>{const b=canvas.getBoundingClientRect();mouse.set((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2);ray.setFromCamera(mouse,camera);const h=ray.intersectObjects(hits,false);return(h.find(i=>i.object.isSprite)||h[0])?.object.userData.ride||null} // 招牌畫在最上層，優先點到;
const point=r=>{hover=r;canvas.classList.toggle("hit",!!r)};
canvas.addEventListener("pointerdown",e=>{touches.add(e.pointerId);down=touches.size==1?{x:e.clientX,y:e.clientY}:null;canvas.classList.add("grab")});
canvas.addEventListener("pointermove",e=>{if(down&&hypot(e.clientX-down.x,e.clientY-down.y)>7)down=null;if(e.pointerType=="mouse"&&!e.buttons)point(at(e))});
addEventListener("pointerup",e=>{if(!touches.delete(e.pointerId))return;canvas.classList.remove("grab");if(down&&e.button==0){const r=at(e);if(r&&r!=sel)pick(r)}down=null});
addEventListener("pointercancel",e=>{touches.delete(e.pointerId);down=null;canvas.classList.remove("grab")});
canvas.addEventListener("pointerleave",()=>point(null));

/* ---------- 主迴圈：捲到下方看門票時會暫停 ---------- */
let seen=true;new IntersectionObserver(e=>{seen=e.at(-1).isIntersecting}).observe(stage);
let time=2,then=performance.now(),slow=0,frames=0;
function frame(now){
 requestAnimationFrame(frame);const real=(now-then)/1000,dt=min(.05,real);then=now;if(!seen)return;
 tourTick(min(.25,real));
 if(!RM)time+=dt;
 if(nightK!=+night){nightK=RM?+night:clamp(nightK+(night?dt:-dt)*1.3,0,1);light()}
 const f=sel?.follow&&!tw?sel.follow:null;if(f)prev.copy(f());
 if(!RM||frames<2)for(const t of ticks)t(time);
 for(const t of FW)t(time);
 if(f){tmp.copy(f()).sub(prev);tmp.y=0;camera.position.add(tmp);ctl.target.add(tmp)}
 if(tw){tw.k=tw.sec?min(1,tw.k+dt/tw.sec):1;const k=ease(tw.k),g=goal(tw.r);camera.position.lerpVectors(tw.p,g.p,k);camera.position.y+=sin(k*PI)*(tw.sec>1?5:0);ctl.target.lerpVectors(tw.t,g.t,k);off[0]=lerp(tw.o[0],g.o[0],k);off[1]=lerp(tw.o[1],g.o[1],k);setOff();if(tw.k==1){tw=null;ctl.enabled=true}camera.lookAt(ctl.target)}
 else{const q=ctl.target,x=clamp(q.x,-50,50),z=clamp(q.z,-50,50);camera.position.x+=x-q.x;camera.position.z+=z-q.z;q.set(x,q.y,z);ctl.update()}
 for(const r of rides){const goalY=r==hover&&r!=sel?1:0;r.lift+=(goalY-r.lift)*(RM?1:min(1,dt*11));r.g.position.y=r.lift*1.1}
 const zoom=W0<=760?.0125:.0096;
 for(const s of signs){const d=s.getWorldPosition(tmp).distanceTo(camera.position),k=clamp(d*zoom,.62,W0<=760?2:1.7)*s.userData.k*(1+(s.userData.ride?.lift||0)*.12);s.scale.set(8.7*k,2.8*k,1)}
 renderer.render(scene,camera);
 // 跑不動時自動降畫質
 if(++frames>40&&!document.hidden&&real<.5){slow=real>.036?slow+1:max(0,slow-1);if(slow>50&&ratio>1){ratio=max(1,ratio*.75);renderer.setPixelRatio(ratio);renderer.setSize(W0,H0,false);slow=0}else if(slow>90&&renderer.shadowMap.enabled){sun.castShadow=false;renderer.shadowMap.enabled=false;slow=0}}
}
resize();{const g=goal(null);camera.position.copy(g.p).multiplyScalar(RM?1:1.45);ctl.target.copy(g.t)}
ready=true;if(!openHash())fly(null,2);new ResizeObserver(resize).observe(stage);
requestAnimationFrame(frame);$("msg").classList.add("done");
// 中文字型載完後重畫招牌
const words=all.map(w=>w.n+w.r).join("")+"湖畔施工區還沒上線的作品小丸童樂園懂了嗎？a²＋b²＝c²ABCTOEIC";
Promise.allSettled([document.fonts.load("700 40px 'LXGW WenKai TC'",words),document.fonts.load("900 40px 'Chiron GoRound TC'","小丸童樂園")]).then(()=>redraw.forEach(f=>f()));
})();
