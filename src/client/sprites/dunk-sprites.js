// Dunk Fest player sprites: code-drawn 3D-skeleton pixel art, baked to cached canvases.
// Source of truth for the look: sprites/sprite-lab.html. Generated from it; see INTEGRATION.md.
/* eslint-disable */

const TAU=Math.PI*2, OBL=0.5;
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>{t=clamp(t,0,1);return t<.5?2*t*t:1-2*(1-t)*(1-t)};
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]};
const mix3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
const fvec=y=>[Math.cos(y),0,Math.sin(y)];

/* ---------- colors & materials ---------- */
const hexRGB=h=>{const n=parseInt(h.slice(1),16);return [n>>16&255,n>>8&255,n&255]};
const mixc=(a,b,t)=>a.map((v,i)=>Math.round(v+(b[i]-v)*t));
const U=c=>((255<<24)|(c[2]<<16)|(c[1]<<8)|c[0])>>>0;
const toRGB=u=>[u&255,u>>8&255,u>>16&255];
function tonesRGB(c){return [mixc(c,[30,16,52],.55),mixc(c,[44,24,70],.3),c,mixc(c,[255,246,222],.3),mixc(c,[14,8,24],.72)]}
const MAT=[], MATIDX={};
function setMat(name,hex){const t=tonesRGB(hexRGB(hex)).map(U);if(name in MATIDX)MAT[MATIDX[name]]=t;else{MATIDX[name]=MAT.length;MAT.push(t)}}
const M=n=>MATIDX[n];
const OUTLINE=U([16,9,26]);
const LS=norm([-.45,-.55,.7]); // screen light: up-left, toward viewer
const LW=norm([-.5,.7,.6]);    // world light for heads


setMat("sock","#f4f4f8");setMat("ball","#e0661c");setMat("rim","#ef4a26");setMat("net","#f2f2f2");
setMat("pole","#c9ccd6");setMat("pad","#2b56d6");setMat("dust","#ead9b8");setMat("fire1","#ffe14a");setMat("fire2","#ff8a1c");setMat("fire3","#e33a1a");
setMat("board","#bfe0f0");setMat("hair","#21160f");
setMat("boot","#e89a3a");setMat("sole","#5c3b26");setMat("bootcol","#3a2219");setMat("belt","#4a2a1f");setMat("buckle","#c9ccd6");setMat("pouch","#b5793a");setMat("hem","#dfe3ea");setMat("vtrim","#3fa6d8");setMat("paw","#e3d2b8");

/* ---------- builds ---------- */
export const BUILDS={
  guard:{k:1.5,thigh:17.5,shin:18,torso:24.5,upper:13.2,fore:12.4,shW:9.2,hipW:4.8,tR:7,tR2:8.2},
  wing:{k:1.68,thigh:18.5,shin:18.5,torso:26,upper:14,fore:13,shW:10.2,hipW:5.3,tR:7.8,tR2:9.2},
  big:{k:1.95,thigh:19.5,shin:19.5,torso:27.5,upper:14.8,fore:13.6,shW:11.6,hipW:6.2,tR:9.4,tR2:10.8}
};

const BODY0={armK:1,legK:1,delt:0,belly:0};
/** A preset name or an object of body numbers (missing keys come from "wing"). */
export function resolveBuild(b){return b&&typeof b==="object"?{...BUILDS.wing,...BODY0,...b}:{...BODY0,...BUILDS[b||"wing"]}}

/* ---------- heads (24x24, rendered per facing from a little 3D model) ---------- */
export const HEAD_PRESETS=[
  {name:"Crop + band",style:"short",band:"#f4f1f6",beard:false,hair:"#1d130d"},
  {name:"Afro",style:"afro",band:null,beard:false,hair:"#20140e"},
  {name:"Flat-top",style:"flattop",band:null,beard:true,hair:"#17100b"},
  {name:"Bald + beard",style:"bald",band:null,beard:true,hair:"#24180f"},
];
const headCache=new Map();
function rayEll(o,d,c,R){
  const ox=(o[0]-c[0])/R[0],oy=(o[1]-c[1])/R[1],oz=(o[2]-c[2])/R[2];
  const dx=d[0]/R[0],dy=d[1]/R[1],dz=d[2]/R[2];
  const a=dx*dx+dy*dy+dz*dz,b=2*(ox*dx+oy*dy+oz*dz),cc=ox*ox+oy*oy+oz*oz-1;
  const disc=b*b-4*a*cc; if(disc<0)return 1e9; return (-b-Math.sqrt(disc))/(2*a);
}
function rayBox(o,d,lo,hi){
  let t0=-1e9,t1=1e9,ax=-1;
  for(let i=0;i<3;i++){
    if(Math.abs(d[i])<1e-9){if(o[i]<lo[i]||o[i]>hi[i])return [1e9,0];continue}
    let a=(lo[i]-o[i])/d[i],b=(hi[i]-o[i])/d[i]; if(a>b)[a,b]=[b,a];
    if(a>t0){t0=a;ax=i} if(b<t1)t1=b; if(t0>t1)return [1e9,0];
  }
  return [t0,ax];
}
function getHead(spec,yaw){
  const q=((Math.round(yaw/(TAU/16))%16)+16)%16, key=spec.key+"|"+q;
  let h=headCache.get(key); if(!h){h=(spec.face?renderHeadFace:spec.style==="dog"?renderDogHead:spec.hd&&spec.hs>=1.8?renderHeadHD:renderHead)(spec,q*TAU/16);headCache.set(key,h)} return h;
}
function renderHead(spec,yaw){
  const hs=spec.hs||1,W=Math.round(24*hs),H=W,S=9.4*hs,CX=W/2,CY=13.4*hs,R=[.82,1,.9];
  const ct=Math.cos(.4),st=Math.sin(.4), d=[0,-st,-ct];
  const f=fvec(yaw), r=[-Math.sin(yaw),0,Math.cos(yaw)];
  const L=v=>[v[0]*r[0]+v[2]*r[2],v[1],v[0]*f[0]+v[2]*f[2]];
  const dl=L(d), ll=L(LW);
  const sk=tonesRGB(hexRGB(spec.skin)).map(U), hr=tonesRGB(hexRGB(spec.hair)).map(U);
  const bd=spec.band?tonesRGB(hexRGB(spec.band)).map(U):null;
  const bc=spec.beardc?tonesRGB(hexRGB(spec.beardc)).map(U):hr, gl=spec.glasses?tonesRGB(hexRGB(spec.glasses)).map(U):null;
  const lip=tonesRGB(mixc(hexRGB(spec.skin),[120,30,40],.45)).map(U);
  const px=new Uint32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const u=(x+.5-CX)/S, v=-(y+.5-CY)/S;
    const o=L([u, v*ct+6*st, -v*st+6*ct]);
    let best=1e9,hit=null,c=null,RR=null;
    const tryE=(cc,rr,kind)=>{const s=rayEll(o,dl,cc,rr);if(s<best){best=s;hit=kind;c=cc;RR=rr}};
    tryE([0,0,0],R,"face");
    tryE([0,-.13,.84],[.13,.15,.17],"nose");
    tryE([.8,0,-.06],[.13,.22,.2],"ear");tryE([-.8,0,-.06],[.13,.22,.2],"ear");
    let boxN=null;
    if(spec.style==="afro"){
      const cc=[0,.24,-.1],rr=[1.06,1.0,1.06],s=rayEll(o,dl,cc,rr);
      if(s<best){const p=add(o,mul(dl,s));if(p[1]>.2||p[2]<-.15){best=s;hit="hairv";c=cc;RR=rr}}
    }else if(spec.style==="slick"){
      const cc=[0,.06,-.06],rr=[.87,1.03,.98],s=rayEll(o,dl,cc,rr);
      if(s<best){const p=add(o,mul(dl,s));if(p[1]>.5||(p[2]<-.3&&p[1]>-.25)){best=s;hit="hairv";c=cc;RR=rr}}
    }else if(spec.style==="flattop"){
      const [s,ax]=rayBox(o,dl,[-.78,.25,-.86],[.78,1.22,.74]);
      if(s<best){const p=add(o,mul(dl,s));if(p[1]>.5||p[2]<-.25){best=s;hit="hairb";boxN=[0,0,0];boxN[ax]=-Math.sign(dl[ax])}}
    }
    if(!hit)continue;
    const p=add(o,mul(dl,best));
    let n;
    if(hit==="hairb")n=boxN; else n=norm([(p[0]-c[0])/(RR[0]*RR[0]),(p[1]-c[1])/(RR[1]*RR[1]),(p[2]-c[2])/(RR[2]*RR[2])]);
    const lt=dot(n,ll), k=lt>.62?3:lt>.2?2:lt>-.25?1:0;
    let T=sk;
    if(hit==="hairv"||hit==="hairb")T=hr;
    else if(hit==="face"){
      const q=[p[0]/R[0],p[1]/R[1],p[2]/R[2]], ax=Math.abs(q[0]);
      const eye=q[2]>.5&&((ax-.34)**2+(q[1]-.05)**2)<.012;
      const brow=q[2]>.45&&Math.abs(ax-.35)<.16&&q[1]>.18&&q[1]<.28;
      const mouth=q[2]>.6&&ax<.21&&q[1]<-.42&&q[1]>-.53;
      const hl=spec.band?.44:spec.style==="slick"?.5:.36;
      const isHair=(spec.style!=="bald")&&(q[1]>hl-.62*Math.max(0,-q[2])||(ax>.82&&q[1]>.05&&q[2]>-.4&&spec.style!=="bald"));
      const stache=spec.mustache&&q[2]>.5&&((ax<.3&&q[1]<-.3&&q[1]>-.43)||(ax>=.3&&ax<.4&&q[1]<-.36&&q[1]>-.56));
      const band=spec.band&&q[1]>.25&&q[1]<.44;
      const beard=spec.beard&&q[2]>-.25&&(q[1]<-.22||(ax>.62&&q[1]<.12));
      if(gl){const gy=q[1]-.04,ex=Math.abs(ax-.34);
        const arm=q[2]<.5&&q[2]>-.3&&Math.abs(gy)<.06&&ax>.6;
        const lens=!spec.photo&&q[2]>.45&&ex<.22&&Math.abs(gy)<.15;
        const bridge=!spec.photo&&q[2]>.8&&ax<.14&&Math.abs(gy-.04)<.05;
        if(arm||bridge){px[y*W+x]=gl[k>1?2:1];continue}
        if(lens){if(!(ex<.13&&Math.abs(gy)<.08)){px[y*W+x]=gl[k>1?2:1];continue}
          px[y*W+x]=(ex<.07&&Math.abs(gy)<.06)?U([20,12,22]):U(mixc(toRGB(sk[k]),[236,242,252],.35));continue}}
      if(spec.photo&&q[2]>.05&&!isHair){
        const ph=spec.photo, uu=clamp(.5+q[0]*.5,0,.999), vv=clamp(.52-q[1]*.5,0,.999);
        const i=(Math.floor(vv*ph.h)*ph.w+Math.floor(uu*ph.w))*4;
        const m=k===3?1.1:k===2?1:k===1?.86:.7;
        px[y*W+x]=U([0,1,2].map(j=>clamp(Math.round(ph.d[i+j]*m/16)*16,0,255)));continue;
      }
      if(eye){px[y*W+x]=U([20,12,22]);continue}
      if(band)T=bd; else if(brow||isHair)T=hr; else if(stache||(beard&&!mouth))T=bc; else if(mouth)T=lip;
    }
    px[y*W+x]=T[k+ (T===sk?0:0)];
  }
  return {w:W,h:H,px};
}

/* ---------- scene / rasterizer ---------- */
export class Scene{
  constructor(cv,w,h,ox,oy){
    cv.width=w;cv.height=h;this.cv=cv;this.ctx=cv.getContext("2d");
    this.w=w;this.h=h;this.ox=ox;this.oy=oy;this.oy0=oy;this.ox0=ox;
    this.img=this.ctx.createImageData(w,h);this.col=new Uint32Array(this.img.data.buffer);
    this.dep=new Float32Array(w*h);this.pid=new Int16Array(w*h);this.mat=new Uint8Array(w*h);
    this.ghost=0;this.k=1;
  }
  P(p){const k=this.k;return [this.ox+p[0]*k, this.oy+(-p[1]+p[2]*OBL)*k, (p[2]+p[1]*.02)*k]}
  floor(fn,key){
    const {w,h,col,dep,pid}=this;
    if(key!=null&&this.fkey===key&&this.fbuf){col.set(this.fbuf);dep.fill(-1e9);pid.fill(0);return}
    for(let y=0;y<h;y++){const Z=(y+.5-this.oy)/OBL;for(let x=0;x<w;x++){const i=y*w+x;col[i]=fn(x+.5-this.ox,Z,x,y);dep[i]=-1e9;pid[i]=0}}
    if(key!=null){this.fkey=key;this.fbuf=col.slice()}
  }
  shadow(X,Z,rx,ry,strength){
    const c=this.P([X,0,Z]);const {w,h,col}=this;
    for(let y=Math.floor(c[1]-ry);y<=c[1]+ry;y++)for(let x=Math.floor(c[0]-rx);x<=c[0]+rx;x++){
      if(x<0||y<0||x>=w||y>=h)continue;const dx=(x+.5-c[0])/rx,dy=(y+.5-c[1])/ry,d=dx*dx+dy*dy;if(d>1)continue;
      if(d>.55&&((x+y)&1))continue;
      const i=y*w+x,v=col[i],m=strength;col[i]=U([(v&255)*m,(v>>8&255)*m,(v>>16&255)*m].map(Math.round));
    }
  }
  put(x,y,depth,m,id,nx,ny,nz){
    if(x<0||y<0||x>=this.w||y>=this.h)return;const i=y*this.w+x;
    if(this.ghost){if(this.pid[i]!==0||((x+y)&1))return;const c=toRGB(this.col[i]);this.col[i]=U(mixc(c,this.ghost,.5));this.pid[i]=-2;return}
    if(depth<=this.dep[i])return;this.dep[i]=depth;
    const l=nx*LS[0]+ny*LS[1]+nz*LS[2];const k=l>.8?3:l>.42?2:l>.08?1:0;
    this.col[i]=MAT[m][k];this.pid[i]=id;this.mat[i]=m;
  }
  cap(a,b,ra,rb,m,id){
    ra*=this.k;rb*=this.k;const A=this.P(a),B=this.P(b);
    const x0=Math.floor(Math.min(A[0]-ra,B[0]-rb)),x1=Math.ceil(Math.max(A[0]+ra,B[0]+rb));
    const y0=Math.floor(Math.min(A[1]-ra,B[1]-rb)),y1=Math.ceil(Math.max(A[1]+ra,B[1]+rb));
    const dx=B[0]-A[0],dy=B[1]-A[1],L2=dx*dx+dy*dy||1e-6;
    for(let y=Math.max(0,y0);y<=Math.min(this.h-1,y1);y++)for(let x=Math.max(0,x0);x<=Math.min(this.w-1,x1);x++){
      const px=x+.5,py=y+.5;const t=clamp(((px-A[0])*dx+(py-A[1])*dy)/L2,0,1);
      const cx=A[0]+dx*t,cy=A[1]+dy*t,r=ra+(rb-ra)*t,ex=px-cx,ey=py-cy,d2=ex*ex+ey*ey;
      if(d2>r*r)continue;const nx=ex/r,ny=ey/r,nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
      this.put(x,y,A[2]+(B[2]-A[2])*t+nz*r,m,id,nx,ny,nz);
    }
  }
  /** cap() with a per-pixel material: fn(x,y,z, ax,ay,az) gets the world surface point and the axis point under it,
   *  and returns a material index, or -1 to leave the pixel empty. */
  capFn(a,b,ra,rb,id,fn){
    const k=this.k,ox=this.ox,oy=this.oy,q=1+.02*OBL;
    ra*=this.k;rb*=this.k;const A=this.P(a),B=this.P(b);
    const x0=Math.floor(Math.min(A[0]-ra,B[0]-rb)),x1=Math.ceil(Math.max(A[0]+ra,B[0]+rb));
    const y0=Math.floor(Math.min(A[1]-ra,B[1]-rb)),y1=Math.ceil(Math.max(A[1]+ra,B[1]+rb));
    const dx=B[0]-A[0],dy=B[1]-A[1],L2=dx*dx+dy*dy||1e-6;
    for(let y=Math.max(0,y0);y<=Math.min(this.h-1,y1);y++)for(let x=Math.max(0,x0);x<=Math.min(this.w-1,x1);x++){
      const px=x+.5,py=y+.5;const t=clamp(((px-A[0])*dx+(py-A[1])*dy)/L2,0,1);
      const cx=A[0]+dx*t,cy=A[1]+dy*t,r=ra+(rb-ra)*t,ex=px-cx,ey=py-cy,d2=ex*ex+ey*ey;
      if(d2>r*r)continue;const nx=ex/r,ny=ey/r,nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
      const ad=A[2]+(B[2]-A[2])*t,d=ad+nz*r;
      if(!this.ghost&&d<=this.dep[y*this.w+x])continue;
      // inverse of P() for the surface pixel and its axis point
      const sy=(OBL*d/k-(py-oy)/k)/q,ay=(OBL*ad/k-(cy-oy)/k)/q;
      const m=fn((px-ox)/k,sy,d/k-.02*sy,(cx-ox)/k,ay,ad/k-.02*ay);if(m<0)continue;
      this.put(x,y,d,m,id,nx,ny,nz);
    }
  }
  ball(c,r,spin,id){
    r*=this.k;const C=this.P(c),cs=Math.cos(spin),sn=Math.sin(spin),m=M("ball");
    for(let y=Math.floor(C[1]-r);y<=C[1]+r;y++)for(let x=Math.floor(C[0]-r);x<=C[0]+r;x++){
      if(x<0||y<0||x>=this.w||y>=this.h)continue;
      const nx=(x+.5-C[0])/r,ny=(y+.5-C[1])/r,d=nx*nx+ny*ny;if(d>1)continue;const nz=Math.sqrt(1-d);
      const i=y*this.w+x,depth=C[2]+nz*r;
      if(this.ghost){this.put(x,y,0,m,id,0,0,1);continue}
      if(depth<=this.dep[i])continue;
      const a=nx*cs-ny*sn,b=(nx*sn+ny*cs);
      this.put(x,y,depth,m,id,nx,ny,nz);
      if(Math.abs(a)<.1||Math.abs(b*.9+a*a*.5)<.09)this.col[i]=MAT[m][4];
    }
  }
  head(spr,cx,cy,depth,rot,id){
    const k=spr.native?1:this.k,c=Math.cos(rot),s=Math.sin(rot),hw=spr.w/2,hh=spr.h/2,Rr=Math.ceil(Math.hypot(hw,hh)*k),m=M("skin");
    for(let y=Math.floor(cy-Rr);y<=cy+Rr;y++)for(let x=Math.floor(cx-Rr);x<=cx+Rr;x++){
      if(x<0||y<0||x>=this.w||y>=this.h)continue;
      const dx=x+.5-cx,dy=y+.5-cy,u=(c*dx+s*dy)/k+hw,v=(-s*dx+c*dy)/k+hh;
      const iu=Math.floor(u),iv=Math.floor(v);if(iu<0||iv<0||iu>=spr.w||iv>=spr.h)continue;
      const p=spr.px[iv*spr.w+iu];if(!p)continue;
      const i=y*this.w+x;
      if(this.ghost){if(this.pid[i]!==0||((x+y)&1))continue;this.col[i]=U(mixc(toRGB(this.col[i]),this.ghost,.5));this.pid[i]=-2;continue}
      const rr=(dx*dx+dy*dy)/(hw*hw*k*k),d=depth+8*k*Math.sqrt(Math.max(0,1-rr));
      if(d<=this.dep[i])continue;this.dep[i]=d;this.col[i]=p;this.pid[i]=id;this.mat[i]=m;
    }
  }
  quad(pts,colorFn,m,id){
    const P=pts.map(p=>this.P(p));const uv=[[0,0],[1,0],[1,1],[0,1]];
    for(const tri of [[0,1,2],[0,2,3]]){
      const [a,b,c]=tri.map(i=>P[i]),[ua,ub,uc]=tri.map(i=>uv[i]);
      const x0=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),x1=Math.min(this.w-1,Math.ceil(Math.max(a[0],b[0],c[0])));
      const y0=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),y1=Math.min(this.h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
      const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(Math.abs(den)<1e-6)continue;
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const px=x+.5,py=y+.5;
        const l1=((b[1]-c[1])*(px-c[0])+(c[0]-b[0])*(py-c[1]))/den,l2=((c[1]-a[1])*(px-c[0])+(a[0]-c[0])*(py-c[1]))/den,l3=1-l1-l2;
        if(l1<-.001||l2<-.001||l3<-.001)continue;
        const u=l1*ua[0]+l2*ub[0]+l3*uc[0],v=l1*ua[1]+l2*ub[1]+l3*uc[1],d=l1*a[2]+l2*b[2]+l3*c[2];
        const i=y*this.w+x;if(d<=this.dep[i])continue;const cl=colorFn(u,v);if(cl==null)continue;
        this.dep[i]=d;this.col[i]=cl;this.pid[i]=id;this.mat[i]=m;
      }
    }
  }
  outline(){
    const {w,h,pid,dep,col,mat}=this;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=y*w+x,p=pid[i];
      if(p<=0){
        if((x>0&&pid[i-1]>0)||(x<w-1&&pid[i+1]>0)||(y>0&&pid[i-w]>0)||(y<h-1&&pid[i+w]>0))col[i]=OUTLINE;
      }else{
        const d=dep[i]+3.5*this.k;
        if((x>0&&pid[i-1]>0&&pid[i-1]!==p&&dep[i-1]>d)||(x<w-1&&pid[i+1]>0&&pid[i+1]!==p&&dep[i+1]>d)||
           (y>0&&pid[i-w]>0&&pid[i-w]!==p&&dep[i-w]>d)||(y<h-1&&pid[i+w]>0&&pid[i+w]!==p&&dep[i+w]>d))col[i]=MAT[mat[i]][4];
      }
    }
  }
  floorWide(fn,oxMin,oxMax){ // static floor rendered once, then scrolled by copying rows
    const {w,h,col,dep,pid}=this,W2=w+oxMax-oxMin;
    if(!this.wide){const big=new Uint32Array(W2*h);for(let y=0;y<h;y++){const Z=(y+.5-this.oy)/OBL;for(let x=0;x<W2;x++)big[y*W2+x]=fn(x+.5-oxMax,Z,x,y)}this.wide=big}
    const off=oxMax-this.ox;for(let y=0;y<h;y++)col.set(this.wide.subarray(y*W2+off,y*W2+off+w),y*w);
    dep.fill(-1e9);pid.fill(0);
  }
  present(){this.ctx.putImageData(this.img,0,0)}
}

/* ---------- skeleton ---------- */
function dirSA(s,a,side){return [side*Math.sin(a),-Math.cos(a)*Math.cos(s),Math.cos(a)*Math.sin(s)]}
const LIMB=(s,k,f,a)=>({s,k,f:f||0,a:a||.05});
const ARM=(s,e,a)=>({s,e,a:a==null?.16:a});
function P0(){return {root:[0,0,0],air:null,yaw:0,pitch:0,lean:.08,twist:0,lL:LIMB(.04,.15),lR:LIMB(-.04,.15),aL:ARM(.1,.35),aR:ARM(.1,.35),ball:null}}
function build(P,B){
  const sp=[0,Math.cos(P.lean),Math.sin(P.lean)];
  const ct=Math.cos(P.twist),st=Math.sin(P.twist);
  const tw=v=>[v[0]*ct-v[2]*st,v[1],v[0]*st+v[2]*ct];
  const chest=mul(sp,B.torso),neck=add(chest,mul(sp,4));
  const J={pel:[0,0,0],chest:tw(chest),neck:tw(neck),sp:tw(sp)};
  for(const side of [1,-1]){
    const k=side>0?"R":"L",lg=P["l"+k],ar=P["a"+k];
    const hip=[side*B.hipW,-1.5,0];
    const knee=add(hip,mul(dirSA(lg.s,lg.a,side),B.thigh));
    const ank=add(knee,mul(dirSA(lg.s-lg.k,lg.a,side),B.shin));
    const fa=lg.f||0,toe=add(ank,[side*.6,(Math.sin(fa)-.12)*6.4,Math.cos(fa)*6.4]);
    const sh=tw(add(chest,[side*B.shW,-2.8,0]));
    const d1=tw(dirSA(ar.s+P.lean,ar.a,side)),el=add(sh,mul(d1,B.upper));
    const d2=tw(dirSA(ar.s+P.lean+ar.e,ar.a*.7,side)),hd=add(el,mul(d2,B.fore));
    J["hip"+k]=hip;J["knee"+k]=knee;J["ank"+k]=ank;J["toe"+k]=toe;J["sh"+k]=sh;J["el"+k]=el;J["hand"+k]=hd;J["fd"+k]=d2;
  }
  const b=P.ball;let ball=null;
  if(b==="R"||b==="L")ball=add(J["hand"+b],mul(J["fd"+b],BALL_R-.4));
  else if(b==="B"){const m=mul(add(J.handR,J.handL),.5),fd=norm(add(J.fdR,J.fdL));ball=add(m,mul(fd,BALL_R-1.4))}
  if(ball)J.ball=ball;
  if(P.pitch){
    const c=Math.cos(P.pitch),s=Math.sin(P.pitch),m0=P.pivotHands?mul(add(J.handR,J.handL),.5):null;
    for(const key in J){if(key==="sp"||key==="fdR"||key==="fdL")continue;const v=J[key];J[key]=[v[0],v[1]*c-v[2]*s,v[1]*s+v[2]*c]}
    for(const key of ["sp","fdR","fdL"]){const v=J[key];J[key]=[v[0],v[1]*c-v[2]*s,v[1]*s+v[2]*c]}
    if(m0){const m1=mul(add(J.handR,J.handL),.5),d=sub(m0,m1);for(const key in J)if(key!=="sp"&&key!=="fdR"&&key!=="fdL")J[key]=add(J[key],d)} // swing about the hands (hanging on the rim)
  }
  const oy=P.air==null?-Math.min(J.ankR[1],J.ankL[1],J.toeR[1]+1,J.toeL[1]+1)+3.4:B.thigh+B.shin+4.5+P.air;
  const f=fvec(P.yaw),r=[-Math.sin(P.yaw),0,Math.cos(P.yaw)];
  const W=v=>[P.root[0]+r[0]*v[0]+f[0]*v[2],v[1]+oy,P.root[2]+r[2]*v[0]+f[2]*v[2]];
  const Wd=v=>[r[0]*v[0]+f[0]*v[2],v[1],r[2]*v[0]+f[2]*v[2]];
  const out={f,r,yaw:P.yaw+P.twist*.5,pitch:P.pitch,lift:oy-(B.thigh+B.shin+4.5)};
  for(const key in J)out[key]=(key==="sp"||key==="fdR"||key==="fdL")?Wd(J[key]):W(J[key]);
  if(b&&b.drib!=null){const h=out.handR;out.ball=[h[0]+f[0]*2+r[0]*1.5,lerp(BALL_R,h[1]-BALL_R-1,b.drib),h[2]+f[2]*2+r[2]*1.5]}
  if(b&&b.w)out.ball=b.w;
  return out;
}
/* ---------- team kit (Classic): tank-top cut, trim binding and a number, painted onto the torso capsules ---------- */
const GLYPHS=["111101101101111","010110010010111","111001111100111","111001111001111","101101111001001","111100111001111","111100111101111","111001001001001","111101111101111","111101111001111"].map(g=>[...g].map(Number));
/** Material picker for jersey pixels, in torso space: u across (toward the right hip), v up from the chest, w out the front. */
function kitTorso(K,B,J){
  const s=J.sp,ha=norm(sub(J.hipR,J.hipL)),fw=norm(mul(cross(ha,s),-1)),c=J.chest,k=B.k;
  const jer=M("jersey"),tr=M("trim"),ink=M("ink");
  // scoop neck; armhole = a quarter ellipse from the strap's outer edge at shoulder height down and out to the armpit
  const nw=2.7*k+1.2, strap=nw+2.4*k, aa=7, ax=strap+aa, ay=-2.8, ab=5.5, pit=ay-ab;
  const digits=[...String(K.number??"").slice(0,2)].map(d=>GLYPHS[+d]).filter(Boolean), cells=digits.length*4-1;
  const cw=digits.length>1?1.5:1.8, ch=1.9, nTop=-5.5;
  return (x,y,z)=>{
    const dx=x-c[0],dy=y-c[1],dz=z-c[2];
    const u=dx*ha[0]+dy*ha[1]+dz*ha[2],v=dx*s[0]+dy*s[1]+dz*s[2],w=dx*fw[0]+dy*fw[1]+dz*fw[2],au=u<0?-u:u;
    let f=1e9;
    if(au<nw){const q=au/nw;f=-.5-(w>0?6.5:2.5)*(1-q*q)-v}
    if(au>=ax)f=Math.min(f,pit-v);
    else if(v>ay)f=Math.min(f,strap-au);
    else f=Math.min(f,(Math.hypot((au-ax)/aa,(v-ay)/ab)-1)*ab);
    if(f<0)return -1;
    if(f<1.3)return tr;
    if(cells>0&&(w<0?-w:w)>au*.8){
      const uu=(w>0?-u:u)/cw+cells/2,vv=(nTop-v)/ch;
      if(uu>=0&&uu<cells&&vv>=0&&vv<5){const cx=Math.floor(uu)%4;if(cx<3&&digits[Math.floor(uu/4)][Math.floor(vv)*3+cx])return ink}
    }
    return jer;
  };
}
/** Shorts leg: a trim stripe down the outside of each thigh. */
function kitShorts(J,side){
  const ha=norm(sub(J.hipR,J.hipL)),sg=side==="R"?1:-1,sh=M("shorts"),tr=M("trim");
  return (x,y,z,ax,ay,az)=>{const ex=x-ax,ey=y-ay,ez=z-az;return (ex*ha[0]+ey*ha[1]+ez*ha[2])*sg>.86*Math.hypot(ex,ey,ez)?tr:sh};
}

let BALLSPIN=0;
const BALL_R=8.4; // ball radius in art pixels at scale 1 (was 5, then 7; bigger reads better at arcade size)
function drawPlayer(sc,J,B,id0){
  const k=B.k,K=sc.kit;
  for(const [side,o] of [["R",0],["L",6]]){
    const id=id0+o, g=s=>J[s+side], la=B.legK, aa=B.armK;
    sc.cap(g("ank"),g("toe"),2.4*k,2.1*k,M("shoe"),id+1);
    sc.cap(g("ank"),mix3(g("ank"),g("knee"),.3),2.2*k,2.3*k,M("sock"),id+2);
    sc.cap(g("knee"),g("ank"),2.6*k*la,2.0*k*la,M("skin"),id+2);
    sc.cap(g("hip"),g("knee"),3.4*k*la,2.7*k*la,M("skin"),id+3);
    if(K)sc.capFn(g("hip"),mix3(g("hip"),g("knee"),.8),4.4*k*la,4.0*k*la,id+4,kitShorts(J,side));
    else sc.cap(g("hip"),mix3(g("hip"),g("knee"),.8),4.4*k*la,4.0*k*la,M("shorts"),id+4);
    sc.cap(mix3(g("hip"),g("knee"),.72),mix3(g("hip"),g("knee"),.8),4.1*k*la,4.05*k*la,M("trim"),id+4);
    sc.cap(g("sh"),g("el"),2.5*k*aa,2.1*k*aa,M("skin"),id+5);
    if(B.delt)sc.cap(g("sh"),mix3(g("sh"),g("el"),.32),B.delt,B.delt*.78,M("skin"),id+5);
    if(sc.armband&&sc.armband[side])sc.cap(mix3(g("sh"),g("el"),.5),mix3(g("sh"),g("el"),.7),2.5*k*aa,2.4*k*aa,M("armband"+side),id+5); // upper-arm band, a little thicker than the arm
    sc.cap(g("el"),g("hand"),2.1*k*aa,1.8*k*aa,M("skin"),id+6);
    sc.cap(mix3(g("el"),g("hand"),.76),mix3(g("el"),g("hand"),.88),2.3*k,2.15*k,M("trim"),id+6);
    sc.cap(g("hand"),g("hand"),2.3*k,2.3*k,M("skin"),id+6);
  }
  const t=id0+13;
  // with a kit the jersey is cut to a tank top; the same capsules drawn slightly smaller in skin show through the cuts
  const torso=[[add(J.hipL,mul(J.sp,3)),J.shL,B.tR*.7,B.tR*.78],[add(J.hipR,mul(J.sp,3)),J.shR,B.tR*.7,B.tR*.78],[add(J.pel,mul(J.sp,2)),sub(J.chest,mul(J.sp,1)),B.tR,B.tR2]];
  if(B.belly){ // gut: a jersey capsule pushed out the front of the torso (front = hip axis x spine)
    const ha=norm(sub(J.hipR,J.hipL)),s=J.sp,fw=norm([-(ha[1]*s[2]-ha[2]*s[1]),-(ha[2]*s[0]-ha[0]*s[2]),-(ha[0]*s[1]-ha[1]*s[0])]);
    const bf=mul(fw,B.belly*3.6);
    torso.push([add(add(J.pel,mul(s,6)),bf),add(add(J.pel,mul(s,15)),mul(bf,.6)),B.tR*.9,B.tR*.8]);
  }
  if(K){const fn=kitTorso(K,B,J);for(const [a,b,ra,rb] of torso)sc.capFn(a,b,ra,rb,t,fn);for(const [a,b,ra,rb] of torso)sc.cap(a,b,ra*.93,rb*.93,M("skin"),t)}
  else for(const [a,b,ra,rb] of torso)sc.cap(a,b,ra,rb,M("jersey"),t);
  sc.cap(J.hipL,J.hipR,4.6*k,4.6*k,M("shorts"),id0+14);
  sc.cap(J.pel,add(J.pel,mul(J.sp,3)),B.tR*1.05,B.tR*1.05,M("shorts"),id0+14);
  sc.cap(add(J.pel,mul(J.sp,3)),add(J.pel,mul(J.sp,4.2)),B.tR*1.07,B.tR*1.07,M("trim"),id0+14);
  if(!K)sc.cap(sub(J.chest,mul(J.sp,1.2)),add(J.chest,mul(J.sp,.4)),2.9*k,3.1*k,M("trim"),t);
  sc.cap(J.chest,add(J.neck,mul(J.sp,2)),2.5*k,2.4*k,M("skin"),id0+15);
  const hc=add(J.neck,mul(J.sp,9.5*(sc.headSpec.hs||1)+(B.neckUp||0)));
  const a=sc.P(J.neck),b=sc.P(add(J.neck,J.sp)),ang=Math.atan2(b[0]-a[0],-(b[1]-a[1]));
  const rot=Math.abs(J.pitch)>.01?ang:ang*.35;
  const C=sc.P(hc);
  sc.head(getHead(sc.headSpec,J.yaw),C[0],C[1],C[2]+(B.headZ||0)*sc.k,rot,id0+16);
  if(J.ball)sc.ball(J.ball,BALL_R,BALLSPIN,id0+17);
}
function drawShadow(sc,J,B){
  const x=J.pel[0],z=J.pel[2],h=Math.max(0,J.lift||0);
  const s=clamp(1-h/160,.45,1);
  sc.shadow(x,z,12*B.k/1.5*s+2,4.6*s,.58);
}

/* ---------- keyframe helper ---------- */
function kf(u,keys){
  if(u<=keys[0][0])return Object.assign({},keys[0][1]);
  for(let i=0;i<keys.length-1;i++){
    const a=keys[i],b=keys[i+1];
    if(u<=b[0]){const t=ease((u-a[0])/(b[0]-a[0])),o={};for(const k in a[1])o[k]=lerp(a[1][k],b[1][k]??a[1][k],t);return o}
  }
  return Object.assign({},keys[keys.length-1][1]);
}
const kn=(u,keys)=>kf(u,keys.map(([t,v])=>[t,{v}])).v;

/* ---------- animations ---------- */
function runPose(ph,turbo,P=P0()){
  const th=ph*TAU,A=turbo?.95:.68,K=turbo?1.95:1.45;
  for(const side of [1,-1]){
    const t=side>0?th:th+Math.PI;
    P[side>0?"lR":"lL"]=LIMB(A*Math.sin(t)+(turbo?.12:.06),.22+K*Math.pow(Math.max(0,Math.cos(t)),1.2),-.55*Math.max(0,-Math.sin(t)));
  }
  const aa=turbo?1.05:.72;
  P.aL=ARM(aa*Math.sin(th)+.15,turbo?1.7:1.35,.2);
  P.aR=ARM(-aa*Math.sin(th)+.15,turbo?1.7:1.35,.2);
  P.lean=turbo?.36:.14;P.twist=-(turbo?.2:.14)*Math.sin(th);
  // dribble with right hand: one bounce per stride
  const dp=(ph*1)%1,h=Math.abs(Math.cos(Math.PI*dp));
  P.aR=ARM(.5+.25*h-(turbo?.25:0),.55+.6*(1-h),.34);
  P.ball={drib:Math.pow(h,1.1)};
  return P;
}
function idlePose(t,P=P0()){
  P.lL=LIMB(.18,.42);P.lR=LIMB(-.06,.34);P.lean=.16;
  const dp=(t/.55)%1,h=Math.abs(Math.cos(Math.PI*dp));
  P.aR=ARM(.55+.25*h,.55+.6*(1-h),.34);P.aL=ARM(.35,.7,.3);P.ball={drib:h};
  return P;
}
const SHOT_D=1.5;
const SHOT={
  aR:[[0,ARM(.6,1.5,.3)],[.14,ARM(1.1,1.4,.3)],[.32,ARM(2.7,.32,.16)],[.44,ARM(2.78,.04,.12)],[.66,ARM(2.75,.12,.12)],[.86,ARM(.25,.4,.18)],[1,ARM(.6,1.5,.3)]],
  aL:[[0,ARM(.6,1.5,.3)],[.14,ARM(1.1,1.4,.35)],[.32,ARM(2.62,.42,.42)],[.44,ARM(2.6,.3,.48)],[.66,ARM(2.3,.3,.4)],[.86,ARM(.2,.4,.18)],[1,ARM(.6,1.5,.3)]],
  lR:[[0,LIMB(.1,.25)],[.14,LIMB(.55,1.15)],[.22,LIMB(.08,.08,-.8)],[.42,LIMB(.3,.55,-.5)],[.62,LIMB(.2,.3,-.3)],[.7,LIMB(.5,1.0)],[.84,LIMB(.1,.25)]],
  lL:[[0,LIMB(-.02,.2)],[.14,LIMB(.45,1.05)],[.22,LIMB(-.02,.06,-.8)],[.42,LIMB(.05,.35,-.6)],[.62,LIMB(.0,.2,-.3)],[.7,LIMB(.4,.9)],[.84,LIMB(-.02,.2)]],
  lean:[[0,.12],[.14,.32],[.22,.02],[.66,.05],[.72,.28],[.86,.1],[1,.12]]
};
function shotPose(u,P=P0()){
  P.aR=kf(u,SHOT.aR);P.aL=kf(u,SHOT.aL);P.lR=kf(u,SHOT.lR);P.lL=kf(u,SHOT.lL);P.lean=kn(u,SHOT.lean);
  P.air=(u>.2&&u<.64)?26*Math.sin(Math.PI*(u-.2)/.44):null;
  P.ball=u<.2?"B":u<.44?"R":u>.9?"B":null;
  return P;
}

/* block and rebound jump: both arms straight up, no wind-up (phase 0..1 over JUMP_D seconds) */
const JUMP_D=.9;
function jumpPose(u,kind,P=P0()){
  const up=kind==="block"?ARM(2.82,.12,.42):ARM(2.98,.08,.22);
  P.aR=kf(u,[[0,ARM(1.3,.7,.3)],[.14,up],[.66,up],[.9,ARM(.3,.4,.18)]]);P.aL=P.aR;
  if(kind==="block")P.aL=kf(u,[[0,ARM(1.3,.7,.3)],[.14,ARM(2.75,.12,.45)],[.66,ARM(2.75,.12,.45)],[.9,ARM(.3,.4,.18)]]);
  P.lR=kf(u,[[0,LIMB(.4,.7,-.4)],[.12,LIMB(.12,.25,-.8)],[.4,LIMB(.35,.7,-.6)],[.7,LIMB(.2,.3,-.3)],[.8,LIMB(.45,.95)],[1,LIMB(.04,.15)]]);
  P.lL=kf(u,[[0,LIMB(.3,.6,-.4)],[.12,LIMB(.0,.15,-.8)],[.4,LIMB(.15,.55,-.6)],[.7,LIMB(.05,.2,-.3)],[.8,LIMB(.35,.85)],[1,LIMB(-.04,.15)]]);
  P.lean=kn(u,[[0,.2],[.12,.02],[.7,.04],[.8,.25],[1,.1]]);
  P.air=(u>.06&&u<.74)?30*Math.sin(Math.PI*(u-.06)/.68):null;P.ball="B"; // dropped by _bake when the jumper isn't holding the ball
  return P;
}

/* pass, shove, steal: one-button actions with no wind-up (phase 0..1 over ACT_D[kind] seconds) */
const ACT_D={pass:.42,shove:.5,steal:.4};
const ACT_KEYS={pass:{release:.22},shove:{contact:.18},steal:{contact:.3}};
function actionPose(u,kind,P=P0()){
  if(kind==="pass"){ // chest pass: both arms punch straight out, step into it
    const a=[[0,ARM(.9,1.6,.32)],[.22,ARM(1.3,.05,.2)],[.55,ARM(1.28,.08,.2)],[1,ARM(.2,.4,.16)]];
    P.aR=kf(u,a);P.aL=kf(u,a);
    P.lR=kf(u,[[0,LIMB(.1,.3)],[.22,LIMB(.5,.45)],[.6,LIMB(.45,.4)],[1,LIMB(.04,.15)]]);
    P.lL=kf(u,[[0,LIMB(-.05,.25)],[.22,LIMB(-.3,.15,-.3)],[.6,LIMB(-.25,.2)],[1,LIMB(-.04,.15)]]);
    P.lean=kn(u,[[0,.12],[.22,.28],[.6,.22],[1,.1]]);P.ball=u<.22?"B":null;
  }else if(kind==="shove"){ // bend over at the waist and drive both straight arms out, planted in a wide stance
    const a=[[0,ARM(.9,1.5,.42)],[.16,ARM(.55,0,.34)],[.6,ARM(.5,0,.36)],[1,ARM(.2,.4,.16)]];
    P.aR=kf(u,a);P.aL=kf(u,a);
    P.lR=kf(u,[[0,LIMB(.2,.5)],[.16,LIMB(.95,.7)],[.6,LIMB(.9,.7)],[1,LIMB(.04,.15)]]);
    P.lL=kf(u,[[0,LIMB(-.1,.4)],[.16,LIMB(-.7,.2,-.5)],[.6,LIMB(-.65,.22,-.4)],[1,LIMB(-.04,.15)]]);
    P.lean=kn(u,[[0,.25],[.16,1.0],[.6,.95],[1,.1]]);P.ball=null;
  }else{ // steal: right arm swipes low across the body, shoulders turn with it
    P.aR=kf(u,[[0,ARM(.8,.25,1.25)],[.3,ARM(.95,.08,-.35)],[.55,ARM(.85,.3,-.45)],[1,ARM(.2,.4,.16)]]);
    P.aL=kf(u,[[0,ARM(.6,.6,.5)],[.3,ARM(-.2,.5,.5)],[1,ARM(.2,.4,.16)]]);
    P.lR=kf(u,[[0,LIMB(.45,.8)],[.3,LIMB(.6,.9)],[1,LIMB(.04,.15)]]);P.lL=kf(u,[[0,LIMB(-.1,.6)],[.3,LIMB(-.25,.5)],[1,LIMB(-.04,.15)]]);
    P.lean=kn(u,[[0,.35],[.3,.5],[1,.1]]);P.twist=kn(u,[[0,-.35],[.3,.4],[.55,.45],[1,0]]);P.ball=null;
  }
  return P;
}

/* backboard shatter: glass shards burst out of the board, fall and settle on the floor.
   corners = board corners on screen [TL,TR,BR,BL]; t = seconds since impact; deterministic, no state. */
function drawShatter(g,corners,t,opts={}){
  const n=opts.count||84,floorY=opts.floorY??1e9,k=opts.scale||1;let s=opts.seed||7;
  const rnd=()=>(s=(s*16807)%2147483647)/2147483647;
  const P=(u,v)=>{const a=corners;const tx=a[0][0]+(a[1][0]-a[0][0])*u,ty=a[0][1]+(a[1][1]-a[0][1])*u,bx=a[3][0]+(a[2][0]-a[3][0])*u,by=a[3][1]+(a[2][1]-a[3][1])*u;return [tx+(bx-tx)*v,ty+(by-ty)*v]};
  const TONES=["#ffffff","#e4f4ff","#bfe0f0","#93c3dc"];
  if(t<.09){g.fillStyle="rgba(255,255,255,"+(1-t/.09)*.9+")";g.beginPath();corners.forEach((c,i)=>i?g.lineTo(c[0],c[1]):g.moveTo(c[0],c[1]));g.fill()}
  for(let i=0;i<n;i++){
    const u=rnd(),v=rnd(),size=(3+rnd()*8)*k,ang0=rnd()*TAU,spin=(rnd()-.5)*16,tone=TONES[Math.floor(rnd()*4)];
    const vx=((u-.5)*260+(rnd()-.5)*120)*k,vy=-(40+rnd()*190)*k,land=floorY+(rnd()-.3)*14*k;
    const tri=[[rnd()-.5,rnd()-.8],[rnd()+.2,rnd()-.4],[rnd()-.7,rnd()+.2]];
    const b=P(u,v);let x=b[0]+vx*t,y=b[1]+vy*t+.5*620*k*t*t,a=ang0+spin*t;
    if(y>land){const tl=(-vy+Math.sqrt(Math.max(0,vy*vy+2*620*k*(land-b[1]))))/(620*k);x=b[0]+vx*tl;y=land;a=ang0+spin*tl}
    const alpha=t<1.6?1:Math.max(0,1-(t-1.6)/.8);if(alpha<=0)continue;
    g.globalAlpha=alpha;g.fillStyle=tone;g.beginPath();
    tri.forEach((p,j)=>{const c=Math.cos(a),sn=Math.sin(a),px=Math.round(x+(p[0]*c-p[1]*sn)*size),py=Math.round(y+(p[0]*sn+p[1]*c)*size);j?g.lineTo(px,py):g.moveTo(px,py)});
    g.fill();
  }
  g.globalAlpha=1;
}

/* Shatter Special cinematic: slow motion, camera zoom, arena lights down, two corner spotlights on the dunker.
   shatterCine(u, since) -> {c, timeScale, zoom, dark}: u = dunk phase 0..1, since = game seconds since the slam (null before it).
   Starts after liftoff so the press itself is never slowed; multiply the sim's dt by timeScale while it is active. */
function shatterCine(u,since){
  let c=clamp((u-.24)/.14,0,1);
  if(since!=null)c=since<.6?1:clamp(1-(since-.6)/.4,0,1);
  const e=c*c*(3-2*c);
  return {c:e,timeScale:1-.6*e,zoom:1+.6*e,dark:.72*e,active:e>0};
}
let _cineTmp=null;
// zoom the finished frame so (fx,fy) on screen ends up centred (clamped to the frame); nearest-neighbour so pixels stay crisp
function cineZoom(g,zoom,fx,fy){
  if(zoom<=1.001)return;const cv=g.canvas,w=cv.width,h=cv.height;
  if(!_cineTmp)_cineTmp=document.createElement("canvas");if(_cineTmp.width!==w||_cineTmp.height!==h){_cineTmp.width=w;_cineTmp.height=h}
  const tg=_cineTmp.getContext("2d");tg.clearRect(0,0,w,h);tg.drawImage(cv,0,0);
  const sw=w/zoom,sh=h/zoom,sx=clamp(fx-sw/2,0,w-sw),sy=clamp(fy-sh/2,0,h-sh);
  g.save();g.imageSmoothingEnabled=false;g.drawImage(_cineTmp,sx,sy,sw,sh,0,0,w,h);g.restore();
  return {sx,sy,s:zoom};
}
let _cineLight=null;
// lights down + two spotlights from the top corners onto the player.
// (cx,cy) = middle of the player's body on screen, r = lit radius, (fx,fy) = floor point under him for the light pool
function cineLights(g,dark,cx,cy,r,fx,fy){
  if(dark<=.001)return;const cv=g.canvas,w=cv.width,h=cv.height,a=dark/.72;
  if(!_cineLight)_cineLight=document.createElement("canvas");if(_cineLight.width!==w||_cineLight.height!==h){_cineLight.width=w;_cineLight.height=h}
  const L=_cineLight.getContext("2d");L.globalCompositeOperation="source-over";L.clearRect(0,0,w,h);
  L.fillStyle="rgba(6,3,18,"+dark+")";L.fillRect(0,0,w,h);
  // punch the lit circle on the player and the pool on the floor out of the darkness, in hard steps for a pixel look
  L.globalCompositeOperation="destination-out";
  for(const [k,al] of [[1.3,.3],[1.1,.55],[.9,1]]){L.fillStyle="rgba(0,0,0,"+al+")";
    L.beginPath();L.ellipse(cx,cy,r*k,r*1.15*k,0,0,TAU);L.fill();
    L.beginPath();L.ellipse(fx,fy,r*.95*k,r*.3*k,0,0,TAU);L.fill()}
  g.drawImage(_cineLight,0,0);
  // beams from both top corners, crossing on the player
  g.save();g.globalCompositeOperation="lighter";
  for(const ox of [-6,w+6]){
    const dx=cx-ox,dy=cy+6,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len,half=r*1.05,ex=cx+dx/len*r*.6,ey=cy+dy/len*r*.6;
    const gr=g.createLinearGradient(ox,-6,cx,cy);gr.addColorStop(0,"rgba(255,248,220,"+.04*a+")");gr.addColorStop(1,"rgba(255,248,220,"+.12*a+")");
    g.fillStyle=gr;g.beginPath();g.moveTo(ox-nx*3,-6-ny*3);g.lineTo(ox+nx*3,-6+ny*3);g.lineTo(ex+nx*half,ey+ny*half);g.lineTo(ex-nx*half,ey-ny*half);g.closePath();g.fill();
    g.fillStyle="rgba(255,250,230,"+.9*a+")";g.fillRect(ox<0?0:w-8,0,8,4); // the light rigs
  }
  g.fillStyle="rgba(255,248,225,"+.08*a+")";g.beginPath();g.ellipse(fx,fy,r*.9,r*.28,0,0,TAU);g.fill();
  g.restore();
}

// Same look as cineLights, for two people: the left beam lights spots[0], the right beam spots[1] (or both on spots[0] if there is only one).
// spots: [{cx,cy,r,fx,fy}] in screen px, same meaning as cineLights.
function cineLightsMulti(g,dark,spots){
  if(dark<=.001||!spots.length)return;const cv=g.canvas,w=cv.width,h=cv.height,a=dark/.72;
  if(!_cineLight)_cineLight=document.createElement("canvas");if(_cineLight.width!==w||_cineLight.height!==h){_cineLight.width=w;_cineLight.height=h}
  const L=_cineLight.getContext("2d");L.globalCompositeOperation="source-over";L.clearRect(0,0,w,h);
  L.fillStyle="rgba(6,3,18,"+dark+")";L.fillRect(0,0,w,h);
  L.globalCompositeOperation="destination-out";
  for(const S of spots)for(const [k,al] of [[1.3,.3],[1.1,.55],[.9,1]]){L.fillStyle="rgba(0,0,0,"+al+")";
    L.beginPath();L.ellipse(S.cx,S.cy,S.r*k,S.r*1.15*k,0,0,TAU);L.fill();
    L.beginPath();L.ellipse(S.fx,S.fy,S.r*.95*k,S.r*.3*k,0,0,TAU);L.fill()}
  g.drawImage(_cineLight,0,0);
  g.save();g.globalCompositeOperation="lighter";
  [-6,w+6].forEach((ox,i)=>{
    const S=spots[Math.min(i,spots.length-1)],cx=S.cx,cy=S.cy,r=S.r;
    const dx=cx-ox,dy=cy+6,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len,half=r*1.05,ex=cx+dx/len*r*.6,ey=cy+dy/len*r*.6;
    const gr=g.createLinearGradient(ox,-6,cx,cy);gr.addColorStop(0,"rgba(255,248,220,"+.04*a+")");gr.addColorStop(1,"rgba(255,248,220,"+.12*a+")");
    g.fillStyle=gr;g.beginPath();g.moveTo(ox-nx*3,-6-ny*3);g.lineTo(ox+nx*3,-6+ny*3);g.lineTo(ex+nx*half,ey+ny*half);g.lineTo(ex-nx*half,ey-ny*half);g.closePath();g.fill();
    g.fillStyle="rgba(255,250,230,"+.9*a+")";g.fillRect(ox<0?0:w-8,0,8,4);
  });
  for(const S of spots){g.fillStyle="rgba(255,248,225,"+.08*a+")";g.beginPath();g.ellipse(S.fx,S.fy,S.r*.9,S.r*.28,0,0,TAU);g.fill()}
  g.restore();
}

/* dunks */
const DUNK_D=2.5,AIR0=.225; // takeoff crouch is only ~60 ms so the jump reads as instant
const DUNKS={
  glide:{name:"Sky Glide",blurb:"Takes off from the free-throw line, legs split, ball held way out front, then cocks it back and hammers it home.",reach:150,arc:62},
  windmill:{name:"Windmill",blurb:"Full arm circle with the ball on the way up, then a one-hand slam.",reach:105,arc:40},
  spin:{name:"360 Spin",blurb:"Rotates through all 8 facings in the air, two hands over the head.",reach:105,arc:44},
  layup:{name:"Layup",blurb:"Level 1: a low one-hand finish off the glass side of the rim.",reach:60,arc:20},
  reverse:{name:"Reverse Jam",blurb:"Level 2: a half turn in the air, then a one-hand reverse slam.",reach:90,arc:34},
  twohand:{name:"Two-Hand Jam",blurb:"Level 2: ball cocked back, then a straight two-hand hammer.",reach:90,arc:34},
  tomahawk:{name:"Tomahawk",blurb:"New: ball cocked way back behind the head in one hand, trail leg kicked back, then whipped down.",reach:110,arc:44},
  cradle:{name:"Cradle",blurb:"New: ball rocked low at the hips with knees tucked, then swung over the head and slammed.",reach:105,arc:46},
  kneeup:{name:"Knee-Up Pump",blurb:"New: one knee driven high, ball at the chest, pumped down then up for a two-hand jam.",reach:100,arc:42},
  betweenlegs:{name:"Between the Legs",blurb:"New: ball in the left hand, legs split, handed under the front leg to the right hand, then slammed.",reach:110,arc:46},
  flip:{name:"Flip Jam",blurb:"The on-fire special: a tucked front somersault trailing flames, then a two-hand finish.",reach:120,arc:72},
};
const AIRLEGS={lR:[[0,LIMB(.2,.15,-.8)],[.3,LIMB(1.3,1.8,-.5)],[1,LIMB(.9,1.2,-.6)]],lL:[[0,LIMB(-.1,.2,-.9)],[.3,LIMB(-.3,1.2,-.7)],[1,LIMB(.1,.9,-.6)]]};
// long-range flight before the Shatter Special: Superman lean, ball held high in both hands, legs bicycling. u = 0..1 loop
const SOAR_PERIOD=.5;
function soarPose(u,dir){
  const P=P0(),a=u*TAU;P.yaw=dir;P.lean=.75;
  P.lR=LIMB(.75+.55*Math.sin(a),1.3-.6*Math.cos(a),-.6);P.lL=LIMB(.75-.55*Math.sin(a),1.3+.6*Math.cos(a),-.6);
  P.aR=ARM(2.55,.55,.3);P.aL=ARM(2.55,.55,.3);P.ball="B";return P;
}
function airPose(type,s,dir,P=P0()){
  P.yaw=dir;P.lR=kf(s,AIRLEGS.lR);P.lL=kf(s,AIRLEGS.lL);
  if(type==="glide"){
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.25,LIMB(1.25,1.5,-.6)],[.8,LIMB(1.2,1.4,-.6)],[1,LIMB(.8,1.1,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.25,LIMB(-.75,.8,-.8)],[.8,LIMB(-.7,.9,-.8)],[1,LIMB(-.2,.7,-.6)]]);
    P.aR=kf(s,[[0,ARM(.9,1.2,.25)],[.3,ARM(1.65,.15,.15)],[.72,ARM(1.75,.15,.15)],[.86,ARM(3.6,1.6,.1)],[1,ARM(2.15,.2,.1)]]);
    P.aL=kf(s,[[0,ARM(.9,1.2,.25)],[.3,ARM(-.5,.4,.65)],[.8,ARM(-.4,.4,.7)],[1,ARM(1.2,.5,.8)]]);
    P.lean=kn(s,[[0,.3],[.3,.45],[.8,.4],[.9,-.1],[1,.35]]);P.ball="R";
  }else if(type==="layup"){ // tier 1: a low, one-handed finish, right knee driving up, ball rolled off the fingertips
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.3,LIMB(1.5,1.9,-.5)],[1,LIMB(1.1,1.5,-.5)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.3,LIMB(-.4,.5,-.7)],[1,LIMB(-.3,.6,-.6)]]);
    P.aR=kf(s,[[0,ARM(.9,1.2,.25)],[.45,ARM(2.2,.5,.25)],[.8,ARM(2.9,.1,.2)],[1,ARM(2.6,.1,.2)]]);
    P.aL=kf(s,[[0,ARM(.9,1.2,.25)],[.5,ARM(.2,.6,.9)],[1,ARM(.1,.5,1)]]);
    P.lean=kn(s,[[0,.2],[.5,.15],[1,.05]]);P.ball="R";
  }else if(type==="reverse"){ // tier 2: half-turn in the air, back to the rim, one hand reaching behind to flip it in
    P.yaw=dir+Math.PI*ease(s/.7);
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.35,LIMB(1.2,1.7,-.5)],[1,LIMB(.7,1.1,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.35,LIMB(-.2,1.1,-.7)],[1,LIMB(0,.8,-.6)]]);
    P.aR=kf(s,[[0,ARM(.9,1.2,.25)],[.4,ARM(1.6,1.0,.3)],[.75,ARM(2.9,.2,.2)],[1,ARM(2.3,.1,.2)]]);
    P.aL=kf(s,[[0,ARM(.9,1.2,.25)],[.6,ARM(1.0,.5,1)],[1,ARM(.6,.4,1.1)]]);
    P.lean=kn(s,[[0,.25],[.6,.0],[1,.2]]);P.ball="R";
  }else if(type==="twohand"){ // tier 2: ball cocked back behind the head in both hands, then a two-hand hammer
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.3,LIMB(1.4,1.8,-.5)],[.85,LIMB(1.2,1.6,-.5)],[1,LIMB(.6,.9,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.3,LIMB(.5,1.4,-.7)],[.85,LIMB(.4,1.3,-.7)],[1,LIMB(.1,.8,-.6)]]);
    const ar=[[0,ARM(.9,1.2,.25)],[.35,ARM(2.5,1.2,.3)],[.7,ARM(3.3,1.4,.25)],[.88,ARM(3.0,.2,.25)],[1,ARM(2.1,.1,.25)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);P.lean=kn(s,[[0,.25],[.5,.3],[.75,.1],[.9,-.1],[1,.25]]);P.ball="B";
  }else if(type==="tomahawk"){ // new: ball cocked way behind the head in one hand, trail leg kicked back, then a whip forward
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.3,LIMB(1.4,1.9,-.5)],[.8,LIMB(1.3,1.8,-.5)],[1,LIMB(.8,1.1,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.3,LIMB(-.7,1.5,-.7)],[.8,LIMB(-.8,1.6,-.7)],[1,LIMB(-.2,.8,-.6)]]);
    P.aR=kf(s,[[0,ARM(.9,1.2,.25)],[.3,ARM(2.8,1.4,.2)],[.75,ARM(3.9,1.7,.15)],[.9,ARM(2.9,.2,.15)],[1,ARM(2.2,.1,.15)]]);
    P.aL=kf(s,[[0,ARM(.9,1.2,.25)],[.4,ARM(1.7,.3,.5)],[1,ARM(1.0,.4,.8)]]);
    P.lean=kn(s,[[0,.25],[.5,-.15],[.75,-.2],[.9,.35],[1,.3]]);P.ball="R";
  }else if(type==="cradle"){ // new: ball rocked low at the hips with the knees tucked, swung up over the head at the last moment
    const lg=[[0,LIMB(.2,.15,-.8)],[.25,LIMB(1.6,2.2,-.5)],[.75,LIMB(1.6,2.2,-.5)],[1,LIMB(.6,.9,-.6)]];
    P.lR=kf(s,lg);P.lL=kf(s,lg.map(([t,v])=>[t,LIMB(v.s-.2,v.k-.1,v.f)]));
    const ar=[[0,ARM(.9,1.2,.25)],[.25,ARM(.35,.7,.35)],[.5,ARM(.6,.6,.35)],[.7,ARM(.3,.7,.35)],[.88,ARM(3.1,.3,.3)],[1,ARM(2.2,.1,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);P.lean=kn(s,[[0,.25],[.3,.35],[.7,.35],[.88,-.05],[1,.3]]);P.ball="B";
  }else if(type==="kneeup"){ // new: one knee driven up high, ball at the chest, pumped down then up for a two-hand finish
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.25,LIMB(1.9,2.5,-.5)],[.8,LIMB(1.9,2.4,-.5)],[1,LIMB(.8,1.1,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.25,LIMB(-.15,.35,-.8)],[1,LIMB(0,.6,-.6)]]);
    const ar=[[0,ARM(.9,1.2,.25)],[.25,ARM(1.3,1.9,.3)],[.5,ARM(1.4,1.9,.3)],[.62,ARM(.7,1.2,.35)],[.85,ARM(3.1,.3,.3)],[1,ARM(2.2,.1,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);P.lean=kn(s,[[0,.2],[.5,.1],[.85,-.1],[1,.3]]);P.ball="B";
  }else if(type==="betweenlegs"){ // new: ball in the left hand, right leg kicks up and forward, ball handed under it to the right hand, then slammed
    P.lR=kf(s,[[0,LIMB(.2,.15,-.8)],[.28,LIMB(1.55,.55,-.5)],[.6,LIMB(1.45,.65,-.5)],[.8,LIMB(1.0,1.2,-.5)],[1,LIMB(.8,1.1,-.6)]]);
    P.lL=kf(s,[[0,LIMB(-.1,.2,-.9)],[.28,LIMB(-.65,1.0,-.7)],[.6,LIMB(-.6,1.0,-.7)],[1,LIMB(0,.8,-.6)]]);
    P.aL=kf(s,[[0,ARM(.9,1.2,.25)],[.22,ARM(1.5,.6,.35)],[.42,ARM(.3,.25,.1)],[.52,ARM(.25,.3,.1)],[.65,ARM(.6,.5,.6)],[1,ARM(1.0,.5,.9)]]);
    P.aR=kf(s,[[0,ARM(.9,1.2,.25)],[.25,ARM(1.0,.6,.45)],[.45,ARM(.3,.3,.05)],[.55,ARM(.3,.35,.05)],[.82,ARM(3.1,.4,.2)],[.92,ARM(3.0,.2,.2)],[1,ARM(2.2,.1,.2)]]);
    P.lean=kn(s,[[0,.25],[.45,.45],[.6,.3],[.82,-.05],[1,.3]]);P.ball=s<.5?"L":"R";
  }else if(type==="back540"){ // special: caught in the air, 540 (a turn and a half) and slammed with his back to the rim
    P.yaw=dir+TAU*1.5*ease(s/.85);
    const ar=[[0,ARM(3.0,.2,.3)],[.3,ARM(2.7,.5,.4)],[.82,ARM(3.0,.2,.35)],[.9,ARM(3.3,.3,.3)],[1,ARM(2.2,.1,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);
    const lg=[[0,LIMB(.4,.9,-.5)],[.3,LIMB(1.0,1.9,-.6)],[.85,LIMB(1.0,1.9,-.6)],[1,LIMB(.6,1.0,-.6)]];
    P.lR=kf(s,lg);P.lL=kf(s,lg.map(([t,v])=>[t,LIMB(v.s-.3,v.k-.2,v.f)]));
    P.lean=kn(s,[[0,.15],[.7,.1],[.9,-.3],[1,-.25]]);P.ball="B";
  }else if(type==="windmill"){
    P.aR=ARM(.5-ease(s)*4.63,.12,.22);
    P.aL=kf(s,[[0,ARM(.6,.6,.3)],[.5,ARM(1.2,.4,1.1)],[1,ARM(.6,.3,1.25)]]);
    P.lean=kn(s,[[0,.2],[.5,-.05],[1,.32]]);P.ball="R";
  }else if(type==="spin"){
    P.yaw=dir+TAU*ease(s/.85);
    const ar=[[0,ARM(1,1.4,.25)],[.35,ARM(2.9,1.3,.35)],[.85,ARM(3.05,1.1,.35)],[1,ARM(2.2,.25,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);
    const lg=[[0,LIMB(.2,.15,-.8)],[.3,LIMB(1.0,1.9,-.6)],[.85,LIMB(1.0,1.9,-.6)],[1,LIMB(.6,1.0,-.6)]];
    P.lR=kf(s,lg);P.lL=kf(s,lg.map(([t,v])=>[t,LIMB(v.s-.3,v.k-.2,v.f)]));
    P.lean=.15;P.ball="B";
  }else if(type==="special"){ // 360 spin and front flip at the same time (corkscrew), then a two-hand hammer
    const e=ease((s-.06)/.78);P.pitch=TAU*e;P.yaw=dir+TAU*e;
    const lg=[[0,LIMB(.2,.15,-.8)],[.18,LIMB(1.9,2.4,-.5)],[.8,LIMB(1.9,2.4,-.5)],[1,LIMB(.5,.8,-.6)]];
    P.lR=kf(s,lg);P.lL=kf(s,lg.map(([t,v])=>[t,LIMB(v.s-.15,v.k,v.f)]));
    const ar=[[0,ARM(1,1.4,.25)],[.18,ARM(1.2,1.7,.25)],[.8,ARM(1.5,1.5,.3)],[.9,ARM(3.1,.3,.3)],[1,ARM(2.1,.1,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);P.lean=kn(s,[[0,.3],[.18,.5],[.8,.4],[.9,-.1],[1,.3]]);P.ball="B";
  }else if(type==="flip"){
    P.pitch=TAU*ease((s-.08)/.76);
    const lg=[[0,LIMB(.2,.15,-.8)],[.2,LIMB(1.9,2.4,-.5)],[.8,LIMB(1.9,2.4,-.5)],[1,LIMB(.7,1.0,-.6)]];
    P.lR=kf(s,lg);P.lL=kf(s,lg.map(([t,v])=>[t,LIMB(v.s-.15,v.k,v.f)]));
    const ar=[[0,ARM(1,1.4,.25)],[.2,ARM(1.2,1.7,.25)],[.8,ARM(1.5,1.5,.3)],[1,ARM(2.3,.25,.3)]];
    P.aR=kf(s,ar);P.aL=kf(s,ar);P.lean=kn(s,[[0,.3],[.2,.5],[.8,.4],[1,.25]]);P.ball="B";
  }
  P.air=0;return P;
}
function hangPose(dir,s,P=P0()){
  P.yaw=dir;P.lean=-.05;P.aR=ARM(3.0,.05,.22);P.aL=ARM(3.0,.05,.22);
  const w=Math.sin(s*TAU*1.2)*Math.exp(-s*2);
  P.lR=LIMB(.35+.4*w,.6,-.6);P.lL=LIMB(.05+.4*w,.5,-.6);P.air=0;return P;
}
// Shatter Special only: after the slam he hangs on and swings his legs forward and up, back a little, then settles. Pivots about the hands.
const HANG_SWING_D=.5;
function hangSwingPose(dir,s,P=P0()){
  hangPose(dir,s*.4,P);P.pivotHands=true;
  P.pitch=kn(s,[[0,0],[.38,-1.05],[.68,.28],[.86,-.14],[1,0]]);
  const up=Math.max(0,-P.pitch);P.lR=LIMB(.3+.55*up,.4+.2*up,-.5);P.lL=LIMB(.15+.55*up,.35+.2*up,-.5);P.lean=-.05-.15*up;return P;
}

/* =====================================================================
   Public API: cached, baked sprites per player
   ===================================================================== */
let BAKE=null, CURRENT=null, NEXT_ID=1;
const QUANT={hangswing:14,soar:8,run:8,turbo:8,idle:8,shoot:18,block:12,jump:12,pass:10,shove:12,steal:10,dunk:16,hang:6,land:6};
const RUN_PERIOD=.6, TURBO_PERIOD=.44, IDLE_PERIOD=.55;

/** Shot timeline, in animation phase u (0..1). */
export const SHOT_KEYS={gather:.14,liftoff:.2,set:.32,release:.44,land:.64,done:.86};
/** Phase for a shot started by a button press: first frame is already the gather pose, feet leave the floor ~45 ms later. */
export function shotPhaseFromPress(seconds){return seconds<.045?.14+seconds/.045*.06:Math.min(1,.2+(seconds-.045)/SHOT_D)}
/** Seconds after the press when the ball leaves the hand / the feet land, using shotPhaseFromPress. */
export const SHOT_TIMES={release:.045+(SHOT_KEYS.release-.2)*SHOT_D,land:.045+(SHOT_KEYS.land-.2)*SHOT_D,done:.045+(SHOT_KEYS.done-.2)*SHOT_D};
/** Block / rebound jump last JUMP_SECONDS; phase = secondsSincePress / JUMP_SECONDS. Feet leave the floor at phase 0.06 (~55 ms). */
export const JUMP_SECONDS=JUMP_D;
/** pass / shove / steal: phase = secondsSincePress / ACTION_SECONDS[kind]. Ball leaves on a pass at ACTION_KEYS.pass.release; shove and steal hit at .contact. */
export const ACTION_SECONDS=ACT_D, ACTION_KEYS=ACT_KEYS;
/** How long the Shatter Special's spin + flip takes in the air (game seconds). Shorter flights just play it faster. */
/** Shatter Special only: play "hangswing" (phase 0..1) for this many game seconds after the slam, in place of "hang". Same anchor as "hang": the hands stay on the rim. */
export const HANG_SWING_SECONDS=HANG_SWING_D;
export const SPECIAL_AIR_SECONDS=(.62-AIR0)*DUNK_D;
/**
 * Shatter Special from anywhere on the court. since = game seconds since takeoff, flight = total seconds in the air
 * (your sim picks it from the distance). Long flights soar first, then do the spin + flip over the last SPECIAL_AIR_SECONDS.
 * Returns the anim and t to draw, plus cineU to pass to shatterCine (it holds the slow motion back until the spin starts).
 */
export function specialFlight(since,flight){
  const A=SPECIAL_AIR_SECONDS,soar=Math.max(0,flight-A),airT=Math.min(A,flight);
  if(since<soar)return {anim:"soar",t:since,cineU:AIR0};
  const s=clamp((since-soar)/airT,0,1);return {anim:"dunk:special",t:s,cineU:AIR0+s*(.62-AIR0)};
}
export const DUNK_TYPES=["back540","layup","reverse","twohand","tomahawk","cradle","kneeup","betweenlegs","glide","windmill","spin","flip","special"];
export const DUNK_NAMES={back540:"Backboard 540",tomahawk:"Tomahawk",cradle:"Cradle",kneeup:"Knee-Up Pump",betweenlegs:"Between the Legs",layup:"Layup",reverse:"Reverse Jam",twohand:"Two-Hand Jam",glide:"Sky Glide",windmill:"Windmill",spin:"360 Spin",flip:"Flip Jam",special:"Shatter Special"};
/** Backboard shatter effect for the Shatter Special: call every frame after the slam with t = seconds since impact.
 *  corners = the backboard's 4 screen corners [TL,TR,BR,BL]; opts.floorY = screen y where shards land; opts.scale. */

/** Slam moment for every dunk = phase 1 (end of dunk:*). Shatter Special: start drawShatter there, shake the screen ~0.4 s, and draw the backboard frame without glass until it is replaced. */
/** Ball radius in sprite pixels at scale 1 (multiply by scale). Draw the loose/flying ball at this size so it matches the ball in players' hands. */
export const BALL_RADIUS=BALL_R;
export const SKIN_PRESETS=["#f0c39b","#d39467","#a7683f","#6c3f26"];

/** Screen-space facing angle (radians) from a velocity on the court: x right, z toward the camera. */
export function facingFromVelocity(vx,vz){return Math.atan2(vz,vx)}
/** Snap any angle to the nearest of 8 directions (0 = E, then clockwise on screen: SE, S, SW, W, NW, N, NE). */
export function snap8(a){return ((Math.round(a/(TAU/8))%8)+8)%8}

/** Build a 24x24-head photo source from an <img>/<canvas> front photo (centre-cropped). */
export function photoFromImage(img){
  const N=64,c=document.createElement("canvas");c.width=c.height=N;const x=c.getContext("2d");
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height,s=Math.min(w,h)*.8;
  x.drawImage(img,(w-s)/2,(h-s)/2.6,s,s,0,0,N,N);
  const d=x.getImageData(0,0,N,N).data;
  const avg=(x0,y0,x1,y1)=>{let r=0,g=0,b=0,n=0;for(let y=y0;y<y1;y++)for(let xx=x0;xx<x1;xx++){const i=(y*N+xx)*4;r+=d[i];g+=d[i+1];b+=d[i+2];n++}return "#"+[r,g,b].map(v=>Math.round(v/n).toString(16).padStart(2,"0")).join("")};
  return {id:NEXT_ID++,w:N,h:N,d,hair:avg(24,1,40,5),skin:avg(26,30,38,40)};
}

/* ---------- special-dunk poses (scripted sequences in sim/specials.ts). Legs: LIMB(swing fwd, knee bend); arms: ARM(swing, elbow, out). 0 = hanging down, ~1.57 = forward, ~3 = overhead ---------- */
function spPose(name,u){
  const P=P0();
  switch(name){
  case "stomp": // feet-first onto a head: tuck, then reach down
    P.lR=kf(u,[[0,LIMB(.2,.15,-.8)],[.4,LIMB(1.2,1.7,-.5)],[1,LIMB(.45,.15,-.2)]]);P.lL=kf(u,[[0,LIMB(-.1,.2,-.9)],[.4,LIMB(.9,1.5,-.5)],[1,LIMB(.3,.1,-.2)]]);
    P.aR=kf(u,[[0,ARM(.9,1.2,.25)],[.5,ARM(2.6,.5,.8)],[1,ARM(1.9,.3,.9)]]);P.aL=P.aR;P.lean=kn(u,[[0,.25],[.5,.15],[1,.05]]);P.ball="B";break;
  case "crouch": // coiled on the squashed head
    P.lR=kf(u,[[0,LIMB(.45,.15)],[1,LIMB(1.2,2.3)]]);P.lL=kf(u,[[0,LIMB(.3,.15)],[1,LIMB(1.05,2.2)]]);
    P.aR=kf(u,[[0,ARM(1.9,.3,.9)],[1,ARM(-.5,.4,.3)]]);P.aL=P.aR;P.lean=kn(u,[[0,.05],[1,.6]]);P.ball="B";break;
  case "taunt": // arms spread, daring them
    P.lL=LIMB(.18,.3);P.lR=LIMB(-.06,.3);P.aR=kf(u,[[0,ARM(.5,.4,.3)],[1,ARM(1.3,.15,1.35)]]);P.aL=P.aR;P.lean=.02;break;
  case "throw": // wind up, whip the ball (the ball leaves the hand at u=.58)
    P.lR=kf(u,[[0,LIMB(.3,.5)],[.6,LIMB(.7,.5)],[1,LIMB(.45,.3)]]);P.lL=kf(u,[[0,LIMB(-.1,.4)],[.6,LIMB(-.4,.3)],[1,LIMB(-.1,.3)]]);
    P.aR=kf(u,[[0,ARM(1.3,1.5,.3)],[.35,ARM(2.7,1.9,.3)],[.58,ARM(1.6,.1,.12)],[1,ARM(1.0,.2,.15)]]);P.aL=kf(u,[[0,ARM(1.1,1.2,.3)],[.5,ARM(1.2,.5,.6)],[1,ARM(.6,.4,.6)]]);
    P.lean=kn(u,[[0,.2],[.35,-.15],[.6,.4],[1,.25]]);P.ball="R";break;
  case "reach": // jumping up to meet the ball: arms stretched overhead, legs trailing
    P.lR=kf(u,[[0,LIMB(.2,.15,-.8)],[.4,LIMB(.9,1.5,-.5)],[1,LIMB(.5,1.0,-.5)]]);P.lL=kf(u,[[0,LIMB(-.1,.2,-.9)],[.4,LIMB(.2,1.1,-.6)],[1,LIMB(.1,.8,-.6)]]);
    P.aR=kf(u,[[0,ARM(.9,1.2,.25)],[.5,ARM(2.8,.2,.25)],[1,ARM(3.1,.1,.2)]]);P.aL=P.aR;P.lean=kn(u,[[0,.3],[1,.1]]);P.air=0;break;
  default: throw new Error("unknown special pose "+name);
  }
  P.root=[0,0,0];return P;
}

function poseFor(anim,facing,u){
  let P;const dunk=anim.startsWith("dunk:");
  if(anim==="run"||anim==="turbo"){P=runPose(u,anim==="turbo")}
  else if(anim==="idle"){P=idlePose(u*IDLE_PERIOD)}
  else if(anim==="soar"){P=soarPose(u,facing)}
  else if(anim==="shoot"){P=shotPose(u);if(P.air!=null)P.air=0}
  else if(anim==="block"||anim==="jump"){P=jumpPose(u,anim);if(P.air!=null)P.air=0}
  else if(anim==="pass"||anim==="shove"||anim==="steal"){P=actionPose(u,anim)}
  else if(dunk){P=airPose(anim.slice(5),u,facing)}
  else if(anim.startsWith("sp:")){P=spPose(anim.slice(3),u)}
  else if(anim==="hang"){P=hangPose(0,u)}
  else if(anim==="hangswing"){P=hangSwingPose(0,u)}
  else if(anim==="land"){P=P0();
    P.lR=kf(u,[[0,LIMB(.3,.5)],[.3,LIMB(.62,1.25)],[1,LIMB(.1,.2)]]);P.lL=kf(u,[[0,LIMB(.1,.4)],[.3,LIMB(.5,1.1)],[1,LIMB(-.04,.18)]]);
    P.aR=kf(u,[[0,ARM(1.1,.5,.35)],[1,ARM(.15,.35,.16)]]);P.aL=P.aR;P.lean=kn(u,[[0,.1],[.3,.42],[1,.1]]);P.ball="B"}
  else throw new Error("unknown anim "+anim);
  if(!dunk&&anim!=="soar")P.yaw=facing+(P.yaw||0); // dunk poses already carry the facing (spin adds its own turn)
  P.root=[0,0,0];return P;
}

export class PlayerSprites{
  /**
   * look: {skin, jersey, shorts, trim, shoe, build:"guard"|"wing"|"big",
   *        head:{style:"short"|"afro"|"flattop"|"bald", hair, band?, beard?, photo?}}
   * opts.scale: 1 = about 95 px tall (Hangtime-like); 0.65 ≈ the current prototype court.
   */
  constructor(look,opts={}){this.id=NEXT_ID++;this.scale=opts.scale||1;this.cache=new Map();this.setLook(look)}
  /** Change the render scale on the fly: drops every baked frame so they rebake at the new size. */
  setScale(k){this.scale=k;this.setLook(this.look)}
  _drop(){const S=globalThis.__spr;if(S)for(const v of this.cache.values()){S.sprites--;S.px-=v.canvas.width*v.canvas.height}this.cache.clear()}
  setLook(look){
    this.look=look;this.B=resolveBuild(look.build);this._drop();if(CURRENT===this)CURRENT=null; // so new colours reach the shared material table
    const h=look.head||HEAD_PRESETS[0];
    this.headSpec={hat:h.hat||null,face:h.face||null,k:this.scale,hd:!!h.hd,eye:h.eye||null,dog:h.dog||null,hs:h.scale||1,key:"p"+this.id+"_"+(NEXT_ID++),style:h.style||"short",band:h.band||null,beard:!!h.beard,mustache:!!h.mustache,glasses:h.glasses||null,beardc:h.beardColor||null,
      hair:(h.photo&&h.photo.hair)||h.hair||"#1d130d",skin:(h.photo&&h.photo.skin)||look.skin,photo:h.photo||null};
  }
  _apply(){
    if(CURRENT===this)return;CURRENT=this;const L=this.look;
    setMat("skin",L.skin);setMat("jersey",L.jersey);setMat("shorts",L.shorts||L.jersey);setMat("trim",L.trim||"#f4f1f6");setMat("shoe",L.shoe||"#f2f2f2");if(L.armbandL)setMat("armbandL",L.armbandL);if(L.armbandR)setMat("armbandR",L.armbandR);if(L.kit)setMat("ink",L.kit.ink||L.trim||"#f4f1f6");if(L.outfit&&L.outfit.colors)for(const n in L.outfit.colors)setMat(n,L.outfit.colors[n]);
  }
  /** Normalise (anim, t) to a cache key + phase. t: seconds for run/turbo/idle (looping); phase 0..1 for shoot, dunk:*, hang, land. */
  _key(anim,facing,t,ball){
    let u,q;
    if(anim==="run"||anim==="turbo"){const per=anim==="run"?RUN_PERIOD:TURBO_PERIOD;q=QUANT.run;u=Math.floor(((t/per)%1+1)%1*q)/q}
    else if(anim==="idle"){q=QUANT.idle;u=Math.floor(((t/IDLE_PERIOD)%1+1)%1*q)/q}
    else if(anim==="soar"){q=QUANT.soar;u=Math.floor(((t/SOAR_PERIOD)%1+1)%1*q)/q}
    else{const base=anim.startsWith("dunk:")||anim.startsWith("sp:")?"dunk":anim;q=QUANT[base];u=Math.round(clamp(t,0,1)*q)/q}
    const f=snap8(facing);
    return {key:anim+"|"+f+"|"+u+"|"+(ball?1:0),u,yaw:f*TAU/8};
  }
  /** Returns {canvas, ax, ay}: draw canvas at (screenX-ax, screenY-ay), where screenY is the player's ground point (minus jump height). */
  frame(anim,facing,t,opts={}){
    const ball=opts.ball!==false,{key,u,yaw}=this._key(anim,facing,t,ball);
    let sp=this.cache.get(key);if(sp)return sp;
    const t0=performance.now();sp=this._bake(poseFor(anim,yaw,u),ball);this.cache.set(key,sp);
    const D=performance.now()-t0,S=(globalThis.__spr??={bakes:0,bakeMs:0,bakeMax:0,sprites:0,px:0});S.bakes++;S.bakeMs+=D;if(D>S.bakeMax)S.bakeMax=D;S.sprites++;S.px+=sp.canvas.width*sp.canvas.height;return sp;
  }
  draw(g,anim,facing,t,x,y,opts){const s=this.frame(anim,facing,t,opts);g.drawImage(s.canvas,Math.round(x-s.ax),Math.round(y-s.ay));return s}
  _bake(P,ball){
    this._apply();const k=this.scale;
    if(!BAKE||BAKE.k!==k){BAKE=new Scene(document.createElement("canvas"),Math.ceil(300*k),Math.ceil(340*k),Math.round(150*k),Math.round(290*k));BAKE.k=k}
    const sc=BAKE;sc.headSpec=this.headSpec;sc.kit=this.look.kit||null;sc.armband={L:!!this.look.armbandL,R:!!this.look.armbandR};sc.col.fill(0);sc.dep.fill(-1e9);sc.pid.fill(0);
    if(!ball)P.ball=null;
    BALLSPIN=0;const J=build(P,this.B);if(this.look.outfit){drawPlayerPlus(sc,J,this.B,1,this.look.outfit);sc.outline();plusPost(sc,this.look.outfit)}else{drawPlayer(sc,J,this.B,1);sc.outline()}
    let x0=sc.w,y0=sc.h,x1=-1,y1=-1;
    for(let y=0;y<sc.h;y++)for(let x=0;x<sc.w;x++)if(sc.col[y*sc.w+x]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}
    if(x1<0){x0=y0=0;x1=y1=0}
    const cw=x1-x0+1,ch=y1-y0+1,cv=document.createElement("canvas");cv.width=cw;cv.height=ch;
    const cx=cv.getContext("2d"),img=cx.createImageData(cw,ch),buf=new Uint32Array(img.data.buffer);
    for(let y=0;y<ch;y++)buf.set(sc.col.subarray((y+y0)*sc.w+x0,(y+y0)*sc.w+x0+cw),y*cw);
    cx.putImageData(img,0,0);
    return {canvas:cv,ax:sc.ox-x0,ay:sc.oy-y0};
  }
  /** Bake ahead of time in small slices (default 4 ms per animation frame) so play never hitches. Resolves when done. */
  prebake(anims=["idle","run","turbo","shoot","block","jump","pass","shove","steal"],sliceMs=4,onProgress,ballless=true){
    const jobs=[];
    for(const a of anims){const base=a.startsWith("dunk:")?"dunk":a,q=QUANT[base];
      for(let f=0;f<8;f++)for(let i=0;i<(base==="run"||base==="turbo"||base==="idle"||base==="soar"?q:q+1);i++){
        const per=a==="run"?RUN_PERIOD:a==="turbo"?TURBO_PERIOD:a==="idle"?IDLE_PERIOD:a==="soar"?SOAR_PERIOD:1;
        jobs.push([a,f*TAU/8,(base==="run"||base==="turbo"||base==="idle"||base==="soar")?(i+.5)/q*per:i/q]);
        if(ballless&&base!=="run"&&base!=="turbo"&&base!=="idle"&&base!=="soar"&&base!=="shoot")jobs.push([a,f*TAU/8,i/q,{ball:false}]);
      }}
    let n=0;const total=jobs.length;
    return new Promise(res=>{const step=()=>{const t0=performance.now();
      while(n<total&&performance.now()-t0<sliceMs){const [a,f,t,o]=jobs[n++];this.frame(a,f,t,o)}
      onProgress&&onProgress(n/total);n<total?requestAnimationFrame(step):res()};step()});
  }
  get size(){return this.cache.size}
}

export {drawShatter, shatterCine, cineZoom, cineLights, cineLightsMulti};
export {drawPlayerPlus,renderHeadHD,renderDogHead};
/* =====================================================================
   Skeleton+ : outfit layer for per-player models (models/ prototype only)
   ===================================================================== */
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function drawPlayerPlus(sc,J,B,id0,O){
  const k=B.k;
  const ha=norm(sub(J.hipR,J.hipL)),s=J.sp,fw=norm(mul(cross(ha,s),-1));
  for(const [side,o] of [["R",0],["L",6]]){
    const id=id0+o, g=n=>J[n+side], la=B.legK, aa=B.armK;
    const ank=g("ank"),knee=g("knee"),hip=g("hip"),toe=g("toe");
    if(O.paws){ // bare dog feet: a round paw with toe creases (toe creases come from the outline pass between capsules)
      const fd=norm(sub(toe,ank)),pc=add(ank,mul(fd,1.6));
      sc.cap(add(ank,[0,-1,0]),add(pc,add(mul(fd,1.4),[0,-1,0])),2.7*k,2.9*k,M("paw"),id+1);
      sc.cap(ank,mix3(ank,knee,.22),2.25*k*la,2.2*k*la,M("paw"),id+2);
    }else if(O.boots){
      const down=[0,-1.3,0];
      sc.cap(add(ank,down),add(toe,add(down,mul(norm(sub(toe,ank)),1.2))),2.9*k,2.7*k,M("sole"),id+1);
      sc.cap(ank,add(toe,mul(norm(sub(toe,ank)),.8)),3.0*k,2.75*k,M("boot"),id+1);
      sc.cap(ank,mix3(ank,knee,.36),2.95*k*la,2.85*k*la,M("boot"),id+1);
      sc.cap(mix3(ank,knee,.33),mix3(ank,knee,.4),3.05*k*la,3.0*k*la,M("bootcol"),id+1);
    }else{
      sc.cap(ank,toe,2.4*k,2.1*k,M("shoe"),id+1);
      sc.cap(ank,mix3(ank,knee,.3),2.2*k,2.3*k,M("sock"),id+2);
    }
    sc.cap(knee,ank,2.6*k*la,2.0*k*la,M("skin"),id+2);
    sc.cap(mix3(knee,ank,.12),mix3(knee,ank,.5),2.95*k*la,2.5*k*la,M("skin"),id+2); // calf
    sc.cap(hip,knee,3.5*k*la,2.7*k*la,M("skin"),id+3);
    sc.cap(hip,mix3(hip,knee,.62),4.5*k*la,4.25*k*la,M("shorts"),id+4);
    sc.cap(mix3(hip,knee,.59),mix3(hip,knee,.62),4.5*k*la,4.4*k*la,M("hem"),id+4);
    // arm: bicep bulge, short sleeve with trim, forearm, hand
    sc.cap(g("sh"),g("el"),2.5*k*aa,2.1*k*aa,M("skin"),id+5);
    sc.cap(mix3(g("sh"),g("el"),.3),mix3(g("sh"),g("el"),.7),2.85*k*aa,2.4*k*aa,M("skin"),id+5);
    if(O.sleeves){
      sc.cap(g("sh"),mix3(g("sh"),g("el"),.4),3.25*k*aa,3.0*k*aa,M("jersey"),id+5);
      sc.cap(mix3(g("sh"),g("el"),.36),mix3(g("sh"),g("el"),.42),3.05*k*aa,3.0*k*aa,M("vtrim"),id+5);
    }
    if(B.delt)sc.cap(g("sh"),mix3(g("sh"),g("el"),.3),B.delt*(O.sleeves?1.1:1),B.delt*.8,M(O.sleeves?"jersey":"skin"),id+5);
    sc.cap(g("el"),g("hand"),2.2*k*aa,1.75*k*aa,M("skin"),id+6);
    sc.cap(g("hand"),g("hand"),(O.paws?2.7:2.35)*k,(O.paws?2.7:2.35)*k,M(O.paws?"paw":"skin"),id+6);
  }
  const t=id0+13;
  if(O.tail){ // tail: out the back of the shorts, swishes with the stride
    const sway=clamp((J.kneeR[0]-J.kneeL[0])*.06,-.6,.6),back=mul(fw,-1);
    const b0=add(add(J.pel,mul(s,1.5)),mul(back,B.tR*.85)),dir=norm(add(add(mul(back,.62),mul(s,.72)),mul(ha,sway)));
    const b1=add(b0,mul(dir,8)),b2=add(b1,mul(norm(add(dir,mul(s,.6))),6));
    sc.cap(b0,b1,2.1*k,1.6*k,M("skin"),id0+20);sc.cap(b1,b2,1.6*k,1.0*k,M("skin"),id0+20);
    sc.cap(mix3(b1,b2,.55),b2,1.25*k,1.0*k,M("paw"),id0+20);
  }
  const KT=sc.kit; // with a team kit the jersey is cut to a tank top, same as the standard players
  const torsoCaps=[[add(J.hipL,mul(s,3)),J.shL,B.tR*.72,B.tR*.8],[add(J.hipR,mul(s,3)),J.shR,B.tR*.72,B.tR*.8],[add(J.pel,mul(s,2)),sub(J.chest,mul(s,1)),B.tR,B.tR2]];
  if(KT){const fn=kitTorso(KT,B,J);for(const [a,b,ra,rb] of torsoCaps)sc.capFn(a,b,ra,rb,t,fn);for(const [a,b,ra,rb] of torsoCaps)sc.cap(a,b,ra*.93,rb*.93,M("skin"),t)}
  else for(const [a,b,ra,rb] of torsoCaps)sc.cap(a,b,ra,rb,M("jersey"),t);
  sc.cap(J.hipL,J.hipR,4.6*k,4.6*k,M("shorts"),id0+14);
  sc.cap(J.pel,add(J.pel,mul(s,3)),B.tR*1.05,B.tR*1.05,M("shorts"),id0+14);
  if(O.belt){
    sc.cap(add(J.pel,mul(s,3.1)),add(J.pel,mul(s,4.6)),B.tR*1.1,B.tR*1.1,M("belt"),id0+14);
    sc.cap(add(add(J.pel,mul(s,3.85)),mul(fw,B.tR*1.05)),add(add(J.pel,mul(s,3.85)),mul(fw,B.tR*1.05)),1.5,1.5,M("buckle"),id0+14);
    if(O.pouch){const pc=add(add(J.pel,mul(s,2.2)),add(mul(ha,B.tR*.95),mul(fw,B.tR*.25)));
      sc.cap(add(pc,mul(s,2.2)),sub(pc,mul(s,2.6)),2.7,2.4,M("pouch"),id0+19);}
  }
  // V-neck: a skin wedge with a coloured trim, pressed into the chest front
  const top=sub(J.chest,mul(s,.6)),vp=add(sub(J.chest,mul(s,6.2)),mul(fw,B.tR2*.78));
  const nl=add(add(top,mul(ha,3.4)),mul(fw,B.tR2*.55)),nr=add(add(top,mul(ha,-3.4)),mul(fw,B.tR2*.55));
  if(O.vneck){
    sc.cap(vp,mix3(nl,nr,.5),1.0,2.8,M("skin"),t);
    sc.cap(vp,nl,.85,.85,M("vtrim"),t);sc.cap(vp,nr,.85,.85,M("vtrim"),t);
  }else if(!KT)sc.cap(sub(J.chest,mul(s,1.2)),add(J.chest,mul(s,.4)),2.9*k,3.1*k,M("trim"),t);
  sc.cap(J.chest,add(J.neck,mul(s,2)),2.7*k,2.6*k,M("skin"),id0+15);
  const hc=add(J.neck,mul(s,9.5*(sc.headSpec.hs||1)+(B.neckUp||0)));
  const a=sc.P(J.neck),b=sc.P(add(J.neck,J.sp)),ang=Math.atan2(b[0]-a[0],-(b[1]-a[1]));
  const rot=Math.abs(J.pitch)>.01?ang:ang*.35;
  const C=sc.P(hc);
  sc.head(getHead(sc.headSpec,J.yaw),C[0],C[1],C[2]+(B.headZ||0)*sc.k,rot,id0+16);
  if(J.ball)sc.ball(J.ball,BALL_R,BALLSPIN,id0+17);
}
// Post passes on the baked buffer: leg hair specks and the art's purple rim light on the left edge.
function plusPost(sc,O){
  const {w,h,col,pid,mat}=sc,sk=M("skin");
  const legs=new Set([3,4,9,10]);
  if(O.fur){ // brindle: dark broken streaks across the coat (arms, legs, neck, tail)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;if(pid[i]<=0||mat[i]!==sk||pid[i]===17)continue;
      const st=((x*2+y*3)%9+9)%9;if(st<2&&hash2(x,y)<.7)col[i]=MAT[sk][Math.max(0,(col[i]===MAT[sk][3]?2:1))];}}
  if(O.hairyLegs)for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;
    if(mat[i]===sk&&legs.has(pid[i])&&((x*5+y*3)%7===0)&&(y&1))col[i]=MAT[sk][0];}
  if(O.rim){const rc=hexRGB(O.rim);
    for(let y=0;y<h;y++)for(let x=1;x<w-1;x++){const i=y*w+x;
      if(pid[i]>0&&pid[i-1]<=0&&pid[i]!==18)col[i]=U(mixc(toRGB(col[i]),rc,.5));}}
}

/* ---------- big-head face (heads at 2x and up have room for real features) ---------- */
function hash2(x,y){let h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return ((h^(h>>>16))>>>0)/4294967296}
function renderHeadHD(spec,yaw){
  const hs=spec.hs,W=Math.round(24*hs),H=W,S=9.4*hs,CX=W/2,CY=13.4*hs,R=[.82,1,.9];
  const tilt=.24,ct=Math.cos(tilt),st=Math.sin(tilt),d=[0,-st,-ct];
  const f=fvec(yaw),r=[-Math.sin(yaw),0,Math.cos(yaw)];
  const L=v=>[v[0]*r[0]+v[2]*r[2],v[1],v[0]*f[0]+v[2]*f[2]];
  const dl=L(d),ll=L(LW);
  const sk=tonesRGB(hexRGB(spec.skin)).map(U),bd=spec.band?tonesRGB(hexRGB(spec.band)).map(U):null;
  const hc=hexRGB(spec.hair),hr=[mixc(hc,[0,0,0],.35),hc,mixc(hc,[70,64,80],.35),mixc(hc,[120,116,138],.45)].map(U);
  const bc=hexRGB(spec.beardc||spec.hair);
  const INK=U([22,12,18]),WHITE=U([244,240,234]),TEETH=U([250,248,240]),MOUTH=U([92,26,30]);
  const iris=U(mixc(hexRGB(spec.eye||"#4a2c1c"),[0,0,0],.1));
  const px=new Uint32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const u=(x+.5-CX)/S,v=-(y+.5-CY)/S;
    const o=L([u,v*ct+6*st,-v*st+6*ct]);
    let best=1e9,hit=null,c=null,RR=null;
    const tryE=(cc,rr,kind)=>{const s=rayEll(o,dl,cc,rr);if(s<best){best=s;hit=kind;c=cc;RR=rr}};
    tryE([0,0,0],R,"face");tryE([0,-.1,.86],[.14,.17,.18],"nose");
    tryE([.8,-.02,-.06],[.13,.22,.2],"ear");tryE([-.8,-.02,-.06],[.13,.22,.2],"ear");
    { const cc=[0,.12,-.08],rr=[.86,.98,.96],s=rayEll(o,dl,cc,rr); // hair volume on top and back
      if(s<best){const p=add(o,mul(dl,s));if(p[1]>.42||(p[2]<-.2&&p[1]>-.3)){best=s;hit="hair";c=cc;RR=rr}} }
    if(!hit)continue;
    const p=add(o,mul(dl,best));
    const n=norm([(p[0]-c[0])/(RR[0]*RR[0]),(p[1]-c[1])/(RR[1]*RR[1]),(p[2]-c[2])/(RR[2]*RR[2])]);
    const lt=dot(n,ll),k=lt>.62?3:lt>.2?2:lt>-.25?1:0;
    const i=y*W+x;
    if(hit==="hair"){px[i]=hr[k];continue}
    let col=sk[k];
    if(hit==="face"){
      const q=[p[0]/R[0],p[1]/R[1],p[2]/R[2]],ax=Math.abs(q[0]),fr=q[2]>.35;
      const hair=q[1]>.5-.5*Math.max(0,-q[2])||(ax>.8&&q[1]>-.05&&q[2]>-.45);
      if(hair){px[i]=hr[Math.min(k,2)];continue}
      const ex=(ax-.33)/.165,ey=(q[1]-.04)/.085,eyeIn=fr&&ex*ex+ey*ey<1;
      const browY=.2+.12*(ax-.17);
      const brow=fr&&ax>.14&&ax<.52&&q[1]>browY&&q[1]<browY+.085;
      const smile=-.44+.42*ax*ax,mouthIn=q[2]>.55&&ax<.36&&q[1]<smile&&q[1]>smile-.16*(1-(ax/.36)**2);
      const stub=(q[2]>.05&&(q[1]<-.2||(ax>.62&&q[1]<.16)))&&!mouthIn;
      if(brow)col=INK;
      else if(eyeIn){const ix=(ax-.31)/.072,iy=(q[1]-.035)/.075;
        col=ix*ix+iy*iy<1?(ix*ix+iy*iy<.3?INK:iris):WHITE; if(ey>.55)col=INK;}
      else if(mouthIn){const mt=(smile-q[1])/(.16*(1-(ax/.36)**2)+1e-6);col=mt<.55?TEETH:MOUTH;if(mt>.86)col=INK}
      else if(fr&&ax<.38&&Math.abs(q[1]-smile)<.022&&!mouthIn&&ax>.33)col=INK; // smile corners
      else if(stub){const sh=hash2(x,y);col=sh<.26?U(mixc(bc,toRGB(sk[k]),.4)):sh<.5?sk[Math.max(0,k-1)]:sk[k]}
    }else if(hit==="nose"&&n[1]<-.45)col=sk[Math.max(0,k-1)];
    px[i]=col;
  }
  // ink line along the bottom of the hairline and the jaw, so the face reads at a glance
  const out=px.slice();
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(!px[i])continue;
    const isH=hr.includes(px[i]);if(isH)continue;if(hr.includes(px[i-W]))out[i]=U(mixc(toRGB(px[i]),[22,12,18],.55))}
  return {w:W,h:H,px:out};
}

/* ---------- dog head (Rocky): skull, long muzzle, black nose, half-up floppy ears ---------- */
function renderDogHead(spec,yaw){
  const hs=spec.hs||1,W=Math.round(30*hs),H=W,S=9.4*hs,CX=W/2,CY=H*.56;
  const tilt=.24,ct=Math.cos(tilt),st=Math.sin(tilt),d=[0,-st,-ct];
  const f=fvec(yaw),r=[-Math.sin(yaw),0,Math.cos(yaw)];
  const L=v=>[v[0]*r[0]+v[2]*r[2],v[1],v[0]*f[0]+v[2]*f[2]];
  const dl=L(d),ll=L(LW),D=spec.dog||{};
  const T=hex=>tonesRGB(hexRGB(hex)).map(U);
  const coat=T(spec.skin),dark=T(D.dark||"#3e3028"),tan=T(D.tan||"#b98a5e"),cream=T(D.cream||"#e3d2b8"),white=T(D.white||"#f1ece2"),nose=T(D.nose||"#1b1517");
  const INK=U([20,12,16]),SHINE=U([250,246,240]),EYE=U([88,52,30]);
  const parts=[
    ["skull",[0,.12,-.04],[.8,.82,.84]],["muzzle",[0,-.3,.6],[.4,.33,.56]],["nose",[0,-.2,1.12],[.18,.13,.12]],
    ["jaw",[0,-.52,.46],[.32,.19,.4]],["earR",[.86,.6,-.04],[.46,.15,.3]],["earL",[-.86,.6,-.04],[.46,.15,.3]],
  ];
  const px=new Uint32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const u=(x+.5-CX)/S,v=-(y+.5-CY)/S;
    const o=L([u,v*ct+6*st,-v*st+6*ct]);
    let best=1e9,hit=null,c=null,RR=null;
    for(const [k,cc,rr] of parts){const s=rayEll(o,dl,cc,rr);if(s<best){best=s;hit=k;c=cc;RR=rr}}
    if(!hit)continue;
    const p=add(o,mul(dl,best));
    const n=norm([(p[0]-c[0])/(RR[0]*RR[0]),(p[1]-c[1])/(RR[1]*RR[1]),(p[2]-c[2])/(RR[2]*RR[2])]);
    const lt=dot(n,ll),k=lt>.62?3:lt>.2?2:lt>-.25?1:0,i=y*W+x;
    let col;
    if(hit==="nose")col=n[1]>.55&&n[2]>.2?nose[3]:nose[Math.min(k,1)];
    else if(hit==="earR"||hit==="earL"){const tip=Math.abs(p[0])>1.05;col=n[1]<-.3?dark[Math.min(k,2)]:(tip?tan[k]:dark[k])}
    else if(hit==="jaw"){col=white[k];if(n[1]>.35&&Math.abs(p[0])<.2)col=INK} // mouth line along the top of the chin
    else if(hit==="muzzle"){const top=n[1]>.55&&Math.abs(p[0])<.17;col=top?coat[k]:cream[k];
      if(p[1]<-.5&&p[2]>.6&&Math.abs(p[0])<.34&&Math.abs(p[1]+.53)<.035)col=INK; // lip line
      if(p[2]>.85&&Math.abs(p[0])<.05&&p[1]<-.3)col=cream[Math.max(0,k-1)];}
    else{ // skull: dark mask round the eyes, tan brow spots, brindle streaks on top
      const q=[p[0]/.8,(p[1]-.12)/.82,(p[2]+.04)/.84],ax=Math.abs(q[0]);
      const ex=(ax-.36)/.15,ey=(q[1]+.06)/.13,eye=q[2]>.45&&ex*ex+ey*ey<1;
      const brow=q[2]>.4&&((ax-.33)/.12)**2+((q[1]-.22)/.08)**2<1;
      const mask=q[2]>.25&&((ax-.36)/.3)**2+((q[1]+.05)/.3)**2<1;
      const cheek=q[2]>.2&&q[1]<-.3&&ax>.3;
      col=coat[k];
      if(((Math.round(p[0]*9+p[1]*14))%3===0)&&hash2(x,y)<.55)col=coat[Math.max(0,k-1)];
      if(mask)col=dark[k];if(cheek)col=cream[k];if(brow)col=tan[Math.min(3,k+1)];
      if(q[2]>.55&&ax<.07&&q[1]>-.1)col=dark[k]; // dark line down the forehead
      if(eye){const ix=(ax-.35)/.08,iy=(q[1]+.07)/.08;col=ix*ix+iy*iy<1?EYE:INK;if(ix*ix+iy*iy<.5)col=INK;if(((ax-.33)/.04)**2+((q[1]+.03)/.04)**2<1)col=SHINE}
    }
    px[i]=col;
  }
  return {w:W,h:H,px};
}



/* =====================================================================
   Face layer: in-game heads built from each player's select-screen headshot.
   head.face = {mode:"photo"|"drawn"|"hybrid", style, beard, eye, brow, faceW, photo, tint}
   Rendered at the final pixel size (scale x sprite scale), so nothing is resampled.
   ===================================================================== */
function faceHash(x,y){let h=(x*374761393+y*668265263)|0;h=(h^(h>>>13))*1274126177|0;return ((h^(h>>>16))>>>0)/4294967296}
// Hair shapes. hl: front hairline height on the face; cap: how low the scalp cap reaches at the sides;
// capR: cap thickness; part: x of a side part (the hairline notches up there); lobes: extra volume.
const bumps=(n,y0,y1,r,seed,lift=.06,spread=.88)=>{const o=[];for(let i=0;i<n;i++){const a=i*2.39996+seed,y=y0+(y1-y0)*(((i*7+seed*3)%n)/n),rr=Math.sqrt(Math.max(0,1-y*y))*spread;o.push([[Math.cos(a)*rr,y+lift,Math.sin(a)*rr-.03],[r,r*.92,r]])}return o};
// a spike is three shrinking balls along a line (rays only hit axis-aligned ellipsoids)
function spikes(){const o=[],add=(b,d,len,r)=>{for(let j=0;j<3;j++){const t=j/2;o.push([[b[0]+d[0]*len*t,b[1]+d[1]*len*t,b[2]+d[2]*len*t],[r*(1-.45*t),r*(1-.45*t),r*(1-.45*t)]])}};
  for(let i=0;i<13;i++){const a=(i/13)*TAU,rr=.42+.16*(i%2),b=[Math.sin(a)*rr*.85,.8-.06*(i%3),Math.cos(a)*rr*.75+.12],d=[b[0]*.45,.62,.42+b[2]*.3];const n=Math.hypot(...d);add(b,d.map(v=>v/n),.32,.2)}
  [[-.4,.6,.74],[-.12,.64,.84],[.18,.62,.84],[.44,.56,.72]].forEach((b,i)=>add(b,[.12*(i-1.5),-.62,.5],.24,.16));
  o.push([[0,.74,.3],[.68,.3,.56]]);return o}
const HAIR_STYLES={
  swept:{hl:.54,lobes:[[[0,.64,.3],[.62,.36,.52]]]},
  sidepart:{hl:.48,lobes:[[[-.12,.6,.32],[.6,.3,.48]]]},
  spiky:{hl:.5,lobes:(()=>{const o=[];for(let i=0;i<9;i++){const a=i/9*TAU,rr=i%3?.62:.3;o.push([[Math.cos(a)*rr*.8,.86-.12*(i%2),Math.sin(a)*rr*.8+.08],[.22,.3,.22]])}o.push([[0,.7,.45],[.5,.3,.3]]);return o})()},
  curly:{hl:.46,lobes:bumps(14,.35,.9,.26,0)},
  crop:{hl:.5,lobes:[]},
  receding:{hl:.66,cap:.56,temples:.1,lobes:[]},
  // round 10: short men's styles
  "part-left":{hl:.46,part:-.34,lobes:[[[.18,.68,.3],[.56,.3,.5]]]},
  "part-right":{hl:.46,part:.34,lobes:[[[-.18,.68,.3],[.56,.3,.5]]]},
  "deep-part":{hl:.42,part:-.52,lobes:[[[.18,.72,.34],[.5,.3,.48]],[[.42,.62,.44],[.36,.3,.34]]]},
  crew:{hl:.54,capR:.97,lobes:[[[0,.8,0],[.66,.2,.62]]]},
  buzz:{hl:.56,cap:.36,capR:.95,lobes:[]},
  quiff:{hl:.5,lobes:[[[0,.88,.48],[.44,.3,.32]],[[0,.72,.2],[.66,.36,.52]]]},
  fringe:{hl:.28,lobes:[[[0,.5,.56],[.7,.22,.42]],[[0,.64,.1],[.8,.4,.7]]]},
  messy:{hl:.46,lobes:[...bumps(9,.5,.95,.27,1.3,.14),[[.2,.66,.52],[.3,.2,.26]],[[-.24,.7,.48],[.28,.2,.26]]]},
  "tight-curls":{hl:.48,capR:.99,lobes:bumps(26,.4,.96,.19,.7,.06)},
  // Chad's reference sheet (2026-10-05): Side Part, Front Spikes, Messy Curls
  "ref-sidepart":{hl:.44,part:-.42,cap:.4,lobes:[[[.12,.74,.22],[.74,.34,.62]],[[.3,.6,.56],[.5,.24,.32]],[[.52,.5,.36],[.32,.26,.36]],[[-.5,.56,.18],[.3,.26,.4]]]},
  "front-spikes":{hl:.5,cap:.4,capR:.98,lobes:spikes()},
  "messy-curls":{hl:.4,cap:.3,capR:1.02,lobes:[...bumps(30,.18,.98,.25,.4,.06,.84),[[.3,.42,.78],[.2,.2,.18]],[[-.15,.44,.8],[.18,.19,.17]],[[.55,.36,.62],[.2,.2,.2]],[[-.55,.3,.58],[.2,.22,.2]]]},
  "curly-top":{hl:.48,cap:.5,capR:.96,lobes:bumps(16,.55,.97,.25,2.1,.1)},
};
const HAIR_NAMES={"ref-sidepart":"Side Part","front-spikes":"Front Spikes","messy-curls":"Messy Curls","part-left":"Side part (left)","part-right":"Side part (right)","deep-part":"Deep side part",crew:"Crew cut",buzz:"Buzz cut",quiff:"Quiff",fringe:"Short fringe",messy:"Messy top","tight-curls":"Tight curls","curly-top":"Curly top, short sides"};
const hairDef=style=>HAIR_STYLES[style]||HAIR_STYLES.crop;
export function renderHeadFace(spec,yaw){
  const F=spec.face,hs=(spec.hs||1)*(spec.k||1),H=Math.round(26*hs),W=spec.hat?Math.round(H*1.6):H,S=9.4*hs,CX=W/2,CY=H*.54,R=[F.faceW||.82,1,.9];
  const tilt=.24,ct=Math.cos(tilt),st=Math.sin(tilt),d=[0,-st,-ct];
  const f=fvec(yaw),r=[-Math.sin(yaw),0,Math.cos(yaw)];
  const L=v=>[v[0]*r[0]+v[2]*r[2],v[1],v[0]*f[0]+v[2]*f[2]];
  const dl=L(d),ll=L(LW),mode=F.mode,style=spec.hat?"buzz":(F.style||"crop"),ph=F.photo,tint=F.tint||[1,1,1]; // a hat shows buzzed hair; the chosen style is untouched
  const sk=tonesRGB(hexRGB(spec.skin)).map(U),bd=spec.band&&!spec.hat?tonesRGB(hexRGB(spec.band)).map(U):null,ht=spec.hat?tonesRGB(hexRGB(spec.hat)).map(U):null;
  const hc=hexRGB(spec.hair),hr=[mixc(hc,[0,0,0],.45),mixc(hc,[0,0,0],.15),hc,mixc(hc,[255,240,220],.22)].map(U);
  const bc=hexRGB(spec.beardc||spec.hair),INK=U([22,12,18]),WHITE=U([240,236,230]),iris=U(hexRGB(F.eye||"#4a2c1c")),lip=U(mixc(hexRGB(spec.skin),[140,50,50],.35));
  const HD=hairDef(style),lobes=mode==="photo"?[]:HD.lobes,hl=HD.hl;
  const SH=[.72,.87,1,1.07];
  const photoAt=(q,k)=>{ // project the headshot straight onto the front of the head
    if(!ph)return 0;const ix=ph.cx+q[0]*ph.halfW,iy=ph.eyeY+(.06-q[1])*(ph.chinY-ph.eyeY)/1.0;
    const tx=Math.floor((ix-ph.X0)/ph.sx),ty=Math.floor((iy-ph.Y0)/ph.sy);if(tx<0||ty<0||tx>=ph.tw||ty>=ph.th)return 0;
    const i=(ty*ph.tw+tx)*4;if(ph.px[i+3]<128)return 0;const m=SH[k];
    return U([0,1,2].map(j=>clamp(Math.round(ph.px[i+j]*m*tint[j]),0,255)))};
  const px=new Uint32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const u=(x+.5-CX)/S,v=-(y+.5-CY)/S,o=L([u,v*ct+6*st,-v*st+6*ct]);
    let best=1e9,hit=null,c=null,RR=null;
    const tryE=(cc,rr,kind)=>{const s=rayEll(o,dl,cc,rr);if(s<best){best=s;hit=kind;c=cc;RR=rr}};
    tryE([0,0,0],R,"face");tryE([0,-.1,.86],[.14,.17,.18],"nose");
    tryE([R[0]-.02,-.02,-.06],[.13,.22,.2],"ear");tryE([-R[0]+.02,-.02,-.06],[.13,.22,.2],"ear");
    { const cl=HD.cap??.42,cr=HD.capR||1,cc=[0,.1,-.07],rr=[(R[0]+.05)*cr,.99*cr,.97*cr],s=rayEll(o,dl,cc,rr);
      if(s<best){const p=add(o,mul(dl,s)),inPart=HD.part!=null&&p[2]>.15&&Math.abs(p[0]-HD.part)<.06&&p[1]<.9;if(!inPart&&(p[1]>cl||(p[2]<-.2&&p[1]>-.3))){best=s;hit="hair";c=cc;RR=rr}} }
    for(const [cc,rr] of lobes)tryE(cc,rr,"hair");
    if(ht){ // backwards cap: a dome over the crown (above the brow line), brim sticking out behind
      const hc2=[0,.1,-.06],hr2=[R[0]+.09,1.07,1.03],hs=rayEll(o,dl,hc2,hr2);
      if(hs<best&&add(o,mul(dl,hs))[1]>.3){best=hs;hit="hat";c=hc2;RR=hr2}
      tryE([0,.27,-.975],[.85,.08,.775],"brim");
    }
    if(!hit)continue;
    const p=add(o,mul(dl,best));
    const n=norm([(p[0]-c[0])/(RR[0]*RR[0]),(p[1]-c[1])/(RR[1]*RR[1]),(p[2]-c[2])/(RR[2]*RR[2])]);
    const lt=dot(n,ll),k=lt>.62?3:lt>.2?2:lt>-.25?1:0,i=y*W+x;
    const q=hit==="face"?[p[0]/R[0],p[1]/R[1],p[2]/R[2]]:p,ax=Math.abs(q[0]);
    if(hit==="hat"||hit==="brim"){px[i]=hit==="hat"&&p[2]>.5&&p[1]<.4?ht[Math.max(0,k-1)]:ht[k];continue}
    if(bd&&hit!=="nose"&&hit!=="ear"&&p[1]>.3&&p[1]<.46){px[i]=bd[k];continue} // headband: a stripe all the way round, over hair and forehead
    if(mode==="photo"&&q[2]>.15&&hit!=="ear"){const pc=photoAt(q,k);if(pc){px[i]=pc;continue}}
    if(hit==="hair"){px[i]=hairTex(style,p,k,x,y,hr);continue}
    if(hit==="face"){
      let front=hl;if(HD.temples&&ax>.28)front=hl+HD.temples;if(HD.part!=null)front+=.12*Math.exp(-(((q[0]-HD.part)/.07)**2));
      const inPart=HD.part!=null&&q[2]>.15&&Math.abs(q[0]-HD.part)<.065&&q[1]<.92,hairOn=!inPart&&q[1]>front-.5*Math.max(0,-q[2])||(ax>.8&&q[1]>-.05&&q[2]>-.45);
      if(hairOn){px[i]=hairTex(style,p,k,x,y,hr);continue}
      if(mode==="hybrid"&&q[2]>.15){const pc=photoAt(q,k);if(pc){px[i]=pc;continue}}
      let col=sk[k];
      if(mode!=="photo"||q[2]<=.15){
        const fr=q[2]>.35,ex=(ax-.33)/.155,ey=(q[1]-.04)/.075,eyeIn=fr&&ex*ex+ey*ey<1,bw=.08*(F.brow||1);
        const browY=.19+.06*(ax-.17),brow=fr&&ax>.13&&ax<.52&&q[1]>browY&&q[1]<browY+bw;
        const mouthY=-.47+.12*ax*ax,mouth=q[2]>.6&&ax<.24&&Math.abs(q[1]-mouthY)<.028,lower=q[2]>.6&&ax<.16&&q[1]<mouthY-.028&&q[1]>mouthY-.075;
        const beard=F.beard||"none",jaw=q[2]>.05&&(q[1]<-.2||(ax>.6&&q[1]<.14));
        const stache=q[2]>.5&&ax<.3&&q[1]>mouthY+.03&&q[1]<mouthY+.13;
        const stache2=q[2]>.5&&ax<.3&&q[1]>mouthY+.07&&q[1]<mouthY+.17;
        if(brow)col=hr[1];
        else if(eyeIn){const ix=(ax-.315)/.07,iy=(q[1]-.035)/.07,dd=ix*ix+iy*iy;col=dd<1?(dd<.3?INK:iris):WHITE;if(ey>.5)col=INK}
        else if(mouth)col=INK;
        else if(beard==="full"&&(jaw||stache)&&!lower){const sh=faceHash(x,y);col=U(mixc(bc,toRGB(sk[k]),sh<.15?.35:0));if(k===0)col=U(mixc(bc,[0,0,0],.3))}
        else if((beard==="mustache"||beard==="mustache-stubble"||beard==="mustache-light")&&stache2&&!lower){const sh=faceHash(x,y);col=U(mixc(bc,toRGB(sk[k]),sh<.15?.35:0));if(k===0)col=U(mixc(bc,[0,0,0],.3))}
        else if(lower)col=lip;
        else if((beard==="stubble"||beard==="light"||beard==="mustache-stubble"||beard==="mustache-light")&&(jaw||(beard==="light"&&stache))){const lt=beard==="light"||beard==="mustache-light",sh=faceHash(x,y),dens=lt?.42:.1;col=sh<dens?U(mixc(bc,toRGB(sk[k]),.35)):sh<dens+(lt?.2:.08)?sk[Math.max(0,k-1)]:sk[k]}
      }
      px[i]=col;continue;
    }
    px[i]=hit==="nose"&&n[1]<-.45?sk[Math.max(0,k-1)]:sk[k];
  }
  return {w:W,h:H,px,native:true};
}
function hairTex(style,p,k,x,y,hr){ // solid toon-shaded hair, no streaks or rows
  return hr[Math.min(k,3)];
}
