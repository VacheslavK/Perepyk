/* Perepyk offline WebGL phone inspection module */
(()=>{"use strict";
const viewers=new Set();let activeWebglContexts=0;const MAX_WEBGL_CONTEXTS=3;
function bindPointerGestures(canvas,onRotate,onZoom){const active=new Map();let previousDistance=0;const distance=()=>{const p=[...active.values()];return p.length<2?0:Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y)};canvas.style.touchAction="none";canvas.addEventListener("contextmenu",e=>e.preventDefault());canvas.addEventListener("pointerdown",e=>{if(e.pointerType==="mouse"&&e.button!==0)return;active.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId)}catch(_){}previousDistance=distance();e.preventDefault()});canvas.addEventListener("pointermove",e=>{const old=active.get(e.pointerId);if(!old)return;const dx=e.clientX-old.x,dy=e.clientY-old.y;active.set(e.pointerId,{x:e.clientX,y:e.clientY});if(active.size===1)onRotate(dx,dy);else{const next=distance();if(previousDistance&&next)onZoom(previousDistance-next);previousDistance=next}e.preventDefault()});const end=e=>{active.delete(e.pointerId);previousDistance=distance()};["pointerup","pointercancel","lostpointercapture"].forEach(type=>canvas.addEventListener(type,end));canvas.addEventListener("wheel",e=>{e.preventDefault();onZoom(-e.deltaY*.8)},{passive:false})}

const VS="attribute vec3 aPos;attribute vec3 aColor;attribute vec3 aNormal;uniform mat4 uMVP;varying vec3 vColor;varying vec3 vNormal;varying vec3 vPosition;void main(){gl_Position=uMVP*vec4(aPos,1.0);vColor=aColor;vNormal=aNormal;vPosition=aPos;}";
const FS="precision mediump float;varying vec3 vColor;varying vec3 vNormal;varying vec3 vPosition;void main(){vec3 n=normalize(vNormal);vec3 l=normalize(vec3(-0.45,0.72,0.9));float diffuse=max(dot(n,l),0.0);float rim=pow(1.0-max(dot(n,normalize(vec3(0.0,0.0,1.0))),0.0),2.0)*0.12;float light=0.34+diffuse*0.72+rim;vec3 base=vColor*light;float spec=pow(max(dot(reflect(-l,n),normalize(vec3(0.0,0.0,1.0))),0.0),24.0)*0.20;gl_FragColor=vec4(min(base+spec,vec3(1.0)),1.0);}";
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o}
function proj(f,a,n,z){const t=1/Math.tan(f/2),o=new Float32Array(16);o[0]=t/a;o[5]=t;o[10]=(z+n)/(n-z);o[11]=-1;o[14]=2*z*n/(n-z);return o}
function rot(x,y){const sx=Math.sin(x),cx=Math.cos(x),sy=Math.sin(y),cy=Math.cos(y);return new Float32Array([cy,sx*sy,-cx*sy,0,0,cx,sx,0,sy,-sx*cy,cx*cy,0,0,0,0,1])}
function trans(z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,z,1])}
function box(v,cx,cy,cz,sx,sy,sz,col,angle){const x=sx/2,y=sy/2,z=sz/2,pts=[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z],[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z]],faces=[[0,1,2,0,2,3],[5,4,7,5,7,6],[4,0,3,4,3,7],[1,5,6,1,6,2],[3,2,6,3,6,7],[4,5,1,4,1,0]],c=Math.cos(angle||0),s=Math.sin(angle||0);for(const face of faces)for(const k of face){const p=pts[k],xx=p[0]*c-p[1]*s,yy=p[0]*s+p[1]*c;v.push(cx+xx,cy+yy,cz+p[2],col[0],col[1],col[2])}}
function roundedBox(v,cx,cy,cz,sx,sy,sz,r,col){const h=[sx/2,sy/2,sz/2],rad=Math.min(r,h[0]*.9,h[1]*.9,h[2]*.9),faces=[(u,w)=>[u*h[0],w*h[1],h[2]],(u,w)=>[u*h[0],w*h[1],-h[2]],(u,w)=>[-h[0],u*h[1],w*h[2]],(u,w)=>[h[0],u*h[1],w*h[2]],(u,w)=>[u*h[0],h[1],w*h[2]],(u,w)=>[u*h[0],-h[1],w*h[2]]],steps=7,point=(p)=>{const q=p.map((n,i)=>Math.max(-h[i]+rad,Math.min(h[i]-rad,n))),d=[p[0]-q[0],p[1]-q[1],p[2]-q[2]],len=Math.hypot(...d)||1;return q.map((n,i)=>n+d[i]*rad/len)};for(const face of faces)for(let y=0;y<steps;y++)for(let x=0;x<steps;x++){const u0=x/steps*2-1,u1=(x+1)/steps*2-1,w0=y/steps*2-1,w1=(y+1)/steps*2-1,pts=[point(face(u0,w0)),point(face(u1,w0)),point(face(u1,w1)),point(face(u0,w1))];for(const k of [0,1,2,0,2,3]){const p=pts[k];v.push(cx+p[0],cy+p[1],cz+p[2],col[0],col[1],col[2])}}}
function disc(v,x,y,z,r,col){const seg=20;for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;v.push(x,y,z,col[0],col[1],col[2],x+Math.cos(b)*r,y+Math.sin(b)*r,z,col[0],col[1],col[2],x+Math.cos(a)*r,y+Math.sin(a)*r,z,col[0],col[1],col[2])}}
function scaleGeometry(v,factor){for(let i=0;i<v.length;i+=6){v[i]*=factor;v[i+1]*=factor;v[i+2]*=factor}return new Float32Array(v)}
const MODEL_PROFILES=[
 {match:/iphone[\s_-]*duo/,width:164.6,height:117.8,thickness:5.2,cameraScale:1.0,cameraLayout:"iphone-duo",closedWidth:84.1,closedHeight:117.8,closedThickness:11.3,innerDisplay:7.6,outerDisplay:5.4},
 {match:/iphone 17 pro max/,width:78.0,height:163.4,thickness:8.75,cameraScale:1.10},
 {match:/iphone 17 pro/,width:71.9,height:150.0,thickness:8.75,cameraScale:1.06},
 {match:/iphone 17 air/,width:74.7,height:156.2,thickness:5.6,cameraScale:.96},
 {match:/iphone 17/,width:71.5,height:149.6,thickness:7.95,cameraScale:.98},
 {match:/iphone 16 pro max/,width:77.6,height:163.0,thickness:8.25,cameraScale:1.10},
 {match:/iphone 16 pro/,width:71.5,height:149.6,thickness:8.25,cameraScale:1.04},
 {match:/iphone 16/,width:71.6,height:147.6,thickness:7.8,cameraScale:.96},
 {match:/iphone 15 pro max/,width:76.7,height:159.9,thickness:8.25,cameraScale:1.08},
 {match:/iphone 15/,width:71.6,height:147.6,thickness:7.8,cameraScale:.96},
 {match:/iphone 14 pro max/,width:77.6,height:160.7,thickness:7.85,cameraScale:1.08},
 {match:/iphone 14/,width:71.5,height:146.7,thickness:7.8,cameraScale:.96},
 {match:/iphone 13/,width:71.5,height:146.7,thickness:7.65,cameraScale:.95},
 {match:/iphone 12/,width:71.5,height:146.7,thickness:7.4,cameraScale:.94},
 {match:/iphone se/,width:67.3,height:138.4,thickness:7.3,cameraScale:.72},
 {match:/galaxy s26 ultra/,width:78.1,height:163.6,thickness:7.9,cameraScale:1.12},
 {match:/galaxy s26\+/,width:75.8,height:158.4,thickness:7.3,cameraScale:1.05},
 {match:/galaxy s26/,width:71.7,height:149.6,thickness:7.2,cameraScale:.98},
 {match:/galaxy s25 ultra/,width:77.6,height:162.8,thickness:8.2,cameraScale:1.12},
 {match:/galaxy s25/,width:70.5,height:146.9,thickness:7.2,cameraScale:.96},
 {match:/galaxy s24 ultra/,width:79.0,height:162.3,thickness:8.6,cameraScale:1.12},
 {match:/galaxy s24/,width:70.6,height:147.0,thickness:7.6,cameraScale:.96},
 {match:/galaxy z fold/,width:132.6,height:158.4,thickness:5.6,cameraScale:1.04},
 {match:/galaxy z flip/,width:71.9,height:165.1,thickness:6.9,cameraScale:.88},
 {match:/pixel 10 pro xl/,width:76.6,height:162.8,thickness:8.5,cameraScale:1.12},
 {match:/pixel 10 pro/,width:72.0,height:152.8,thickness:8.6,cameraScale:1.02},
 {match:/pixel 10/,width:72.0,height:152.8,thickness:8.6,cameraScale:1.0},
 {match:/pixel 9/,width:72.0,height:152.8,thickness:8.5,cameraScale:.98},
 {match:/pixel 8/,width:70.8,height:150.5,thickness:8.9,cameraScale:.96},
 {match:/xiaomi 17 ultra/,width:77.6,height:162.9,thickness:8.3,cameraScale:1.22},
 {match:/xiaomi 17/,width:71.8,height:151.1,thickness:8.1,cameraScale:1.0},
 {match:/oneplus 15/,width:76.7,height:161.4,thickness:8.1,cameraScale:1.08},
 {match:/nothing phone \(3\)/,width:75.6,height:160.0,thickness:8.99,cameraScale:1.0},
 {match:/sony xperia 1 vii/,width:74.0,height:162.0,thickness:8.2,cameraScale:.88},
 {match:/iphone 17 pro max/,width:78.0,height:163.4,thickness:8.75,cameraScale:1.10,cameraLayout:"iphone17pro"},
 {match:/iphone 17 pro/,width:71.9,height:150.0,thickness:8.75,cameraScale:1.06,cameraLayout:"iphone17pro"},
 {match:/galaxy s26 ultra/,width:78.1,height:163.6,thickness:7.9,cameraScale:1.12,cameraLayout:"samsung-ultra"},
 {match:/xiaomi 17 ultra/,width:77.6,height:162.9,thickness:8.29,cameraScale:1.22,cameraLayout:"xiaomi-ultra"},
 {match:/xiaomi 17/,width:71.8,height:151.1,thickness:8.06,cameraScale:1.0,cameraLayout:"xiaomi-compact"},
 {match:/oneplus 15/,width:76.67,height:161.42,thickness:8.2,cameraScale:1.08,cameraLayout:"oneplus-circle"},
 {match:/nothing phone \(3\)/,width:75.59,height:160.6,thickness:8.99,cameraScale:1.0,cameraLayout:"nothing-3"},
 {match:/pixel 10 pro xl/,width:76.6,height:162.8,thickness:8.5,cameraScale:1.12,cameraLayout:"pixel-bar"},
 {match:/pixel 10 pro/,width:72.0,height:152.8,thickness:8.6,cameraScale:1.02,cameraLayout:"pixel-bar"},
 {match:/pixel 10/,width:72.0,height:152.8,thickness:8.6,cameraScale:1.0,cameraLayout:"pixel-bar"},
 {match:/^iphone xr$/,height:150.9,width:75.7,thickness:8.3,cameraScale:1,cameraCount:1,cameraLayout:"iphone-square-single-or-dual" ,screenLayout:"notch",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 11$/,height:150.9,width:75.7,thickness:8.3,cameraScale:1,cameraCount:2,cameraLayout:"iphone-square-single-or-dual" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 12$/,height:146.7,width:71.5,thickness:7.4,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 13$/,height:146.7,width:71.5,thickness:7.7,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^samsung galaxy a05$/,height:168.8,width:78.2,thickness:8.8,cameraScale:1,cameraCount:1},
 {match:/^samsung galaxy a14$/,height:167.7,width:78,thickness:9.1,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy a54$/,height:158.2,width:76.7,thickness:8.2,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy s21$/,height:151.7,width:71.2,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s23$/,height:146.3,width:70.9,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi 9a$/,height:164.9,width:77.1,thickness:9,cameraScale:1,cameraCount:1,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 12$/,height:165.9,width:76.2,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco x5 pro$/,height:162.9,width:76,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^google pixel 7$/,height:155.6,width:73.2,thickness:8.7,cameraScale:1,cameraCount:2,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^sony xperia 5 iii$/,height:157,width:68,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"sony-vertical-triple",screenLayout:"sony-bezel",cornerRadius:0.045,cameraBumpScale:0.9,frameMaterial:"aluminum"},
 {match:/^iphone 12 pro$/,height:146.7,width:71.5,thickness:7.4,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 12 pro max$/,height:160.8,width:78.1,thickness:7.4,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 13 mini$/,height:131.5,width:64.2,thickness:7.7,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual",screenLayout:"dynamic-island",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 13 pro$/,height:146.7,width:71.5,thickness:7.7,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 13 pro max$/,height:160.8,width:78.1,thickness:7.7,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 14$/,height:146.7,width:71.5,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 14 pro$/,height:147.5,width:71.5,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 14 pro max$/,height:160.7,width:77.6,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 15$/,height:147.6,width:71.6,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 15 pro$/,height:146.6,width:70.6,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^iphone 15 pro max$/,height:159.9,width:76.7,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^iphone 16$/,height:147.6,width:71.6,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 16 pro$/,height:149.6,width:71.5,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^iphone 16 pro max$/,height:163,width:77.6,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^samsung galaxy a32$/,height:158.9,width:73.6,thickness:8.4,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy a55$/,height:161.1,width:77.4,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy a56$/,height:162.2,width:77.5,thickness:7.4,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy s23 fe$/,height:158,width:76.5,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s24$/,height:147,width:70.6,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s24 ultra$/,height:162.3,width:79,thickness:8.6,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
 {match:/^samsung galaxy s25$/,height:146.9,width:70.5,thickness:7.2,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 13$/,height:161.1,width:75,thickness:7.6,cameraScale:1,cameraCount:2},
 {match:/^poco x6 pro$/,height:160.5,width:74.3,thickness:8.3,cameraScale:1,cameraCount:3},
 {match:/^poco x7 pro$/,height:160.8,width:75.2,thickness:8.3,cameraScale:1,cameraCount:2,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 11 pro$/,height:144,width:71.4,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 11 pro max$/,height:158,width:77.8,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"iphone-pro-triple" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 12 mini$/,height:131.5,width:64.2,thickness:7.4,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual",screenLayout:"dynamic-island",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 14 plus$/,height:160.8,width:78.1,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"steel"},
 {match:/^iphone 15 plus$/,height:160.9,width:77.8,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual",screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 16 plus$/,height:160.9,width:77.8,thickness:7.8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual",screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 16e$/,height:146.7,width:71.5,thickness:7.8,cameraScale:1,cameraCount:1,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 17$/,height:149.6,width:71.5,thickness:8,cameraScale:1,cameraCount:2,cameraLayout:"iphone-diagonal-dual" ,screenLayout:"dynamic-island",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 17 pro$/,height:150,width:71.9,thickness:8.8,cameraScale:1,cameraCount:3,cameraLayout:"iphone-17-pro-plateau" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^samsung galaxy s20 fe$/,height:159.8,width:74.5,thickness:8.4,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s23\+$/,height:157.8,width:76.2,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s23 ultra$/,height:163.4,width:78.1,thickness:8.9,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
 {match:/^samsung galaxy s24\+$/,height:158.5,width:75.9,thickness:7.7,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s24 fe$/,height:162,width:77.3,thickness:8,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy s25\+$/,height:158.4,width:75.8,thickness:7.3,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy z fold5$/,height:154.9,width:129.9,thickness:6.1,cameraScale:1,cameraCount:3,cameraLayout:"samsung-fold-triple",screenLayout:"fold-inner",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f6$/,height:160.5,width:74.5,thickness:8,cameraScale:1,cameraCount:2,cameraLayout:"poco-wide-island",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f7$/,height:163.1,width:77.9,thickness:8.2,cameraScale:1,cameraCount:2},
 {match:/^poco x6$/,height:161.2,width:74.3,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco m6 pro$/,height:168.6,width:76.3,thickness:8.2,cameraScale:1,cameraCount:1,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^google pixel 8$/,height:150.5,width:70.8,thickness:8.9,cameraScale:1,cameraCount:3},
 {match:/^google pixel 8 pro$/,height:162.6,width:76.5,thickness:8.8,cameraScale:1,cameraCount:3,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^google pixel 8a$/,height:152.1,width:72.7,thickness:8.9,cameraScale:1,cameraCount:3},
 {match:/^google pixel 9$/,height:152.8,width:72,thickness:8.5,cameraScale:1,cameraCount:2,cameraLayout:"pixel-9-10-pill",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^google pixel 9 pro$/,height:152.8,width:72,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"pixel-9-10-pill",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^motorola edge 50 pro$/,height:161.2,width:72.4,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"motorola-corner-island",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^motorola razr 50$/,height:171.3,width:74,thickness:7.3,cameraScale:1,cameraCount:2,cameraLayout:"motorola-razr-cover",screenLayout:"fold-cover",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oppo reno12 5g$/,height:161.4,width:74.1,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"oppo-reno-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^nokia 105$/,height:107,width:44.8,thickness:14.3,cameraScale:1,cameraCount:1},
 {match:/^nokia 3310$/,height:113,width:48,thickness:22,cameraScale:1,cameraCount:1,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.16,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^iphone 8$/,height:138.4,width:67.3,thickness:7.3,cameraScale:1,cameraCount:1,cameraLayout:"iphone-home-single" ,screenLayout:"home-button",cornerRadius:0.1,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone x$/,height:143.6,width:70.9,thickness:7.7,cameraScale:1,cameraCount:2,cameraLayout:"iphone-xs-dual" ,screenLayout:"notch",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone xs$/,height:143.6,width:70.9,thickness:7.7,cameraScale:1,cameraCount:2,cameraLayout:"iphone-xs-dual" ,screenLayout:"notch",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone xs max$/,height:157.5,width:77.4,thickness:7.7,cameraScale:1,cameraCount:2,cameraLayout:"iphone-xs-dual" ,screenLayout:"notch",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone  xr 128 гб$/,height:150.9,width:75.7,thickness:8.3,cameraScale:1,cameraCount:1,cameraLayout:"generic-vertical",screenLayout:"hole-center",cornerRadius:0.065,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 17 pro max$/,height:163.4,width:78,thickness:8.8,cameraScale:1,cameraCount:3,cameraLayout:"iphone-17-pro-plateau" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^samsung galaxy s10$/,height:149.9,width:70.4,thickness:7.8,cameraScale:1,cameraCount:3,cameraLayout:"samsung-s10-horizontal",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s10\+$/,height:157.6,width:74.1,thickness:7.8,cameraScale:1,cameraCount:3,cameraLayout:"samsung-s10-horizontal",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s20$/,height:151.7,width:69.1,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s20 ultra$/,height:166.9,width:76,thickness:8.8,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi 10$/,height:162,width:75.5,thickness:8.9,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi 12$/,height:168.6,width:76.3,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi 13c$/,height:168,width:78,thickness:8.1,cameraScale:1,cameraCount:2,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 10 pro$/,height:164,width:76.5,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 11$/,height:159.9,width:73.9,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 11 pro$/,height:164.2,width:76.1,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 12 pro$/,height:163,width:76,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 13 pro$/,height:161.2,width:74.2,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f5$/,height:161.1,width:75,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"poco-wide-island",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f5 pro$/,height:162.8,width:75.4,thickness:8.6,cameraScale:1,cameraCount:3,cameraLayout:"poco-wide-island",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco x5$/,height:165.9,width:76.2,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^google pixel 6$/,height:158.6,width:74.8,thickness:8.9,cameraScale:1,cameraCount:2,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^google pixel 6 pro$/,height:163.9,width:75.9,thickness:8.9,cameraScale:1,cameraCount:3,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^google pixel 7a$/,height:152,width:72.9,thickness:9,cameraScale:1,cameraCount:2,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^google pixel fold$/,height:139.7,width:158.7,thickness:5.8,cameraScale:1,cameraCount:3,cameraLayout:"pixel-fold-camera-bar",screenLayout:"fold-inner",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^oppo find x5 pro$/,height:163.7,width:73.9,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"oppo-find-ceramic",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^vivo v29$/,height:164.2,width:74.4,thickness:7.5,cameraScale:1,cameraCount:2,cameraLayout:"vivo-v-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^vivo x90 pro$/,height:164.1,width:74.5,thickness:9.3,cameraScale:1,cameraCount:3,cameraLayout:"vivo-x-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^sony xperia 1 iv$/,height:165,width:71,thickness:8.2,cameraScale:1,cameraCount:4,cameraLayout:"sony-vertical-triple",screenLayout:"sony-bezel",cornerRadius:0.045,cameraBumpScale:0.9,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s25 ultra$/,height:162.8,width:77.6,thickness:8.2,cameraScale:1,cameraCount:4},
 {match:/^samsung galaxy s26$/,height:149.6,width:71.7,thickness:7.2,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s26\+$/,height:158.4,width:75.8,thickness:7.3,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s26 ultra$/,height:163.6,width:78.1,thickness:7.9,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
 {match:/^google pixel 10$/,height:152.8,width:72,thickness:8.6,cameraScale:1,cameraCount:3,cameraLayout:"pixel-9-10-pill",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^google pixel 10 pro$/,height:152.8,width:72,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"pixel-9-10-pill",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^google pixel 10 pro xl$/,height:162.8,width:76.6,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"pixel-9-10-pill",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^redmi note 15 pro\+$/,height:163.3,width:78.3,thickness:8.2,cameraScale:1,cameraCount:2},
 {match:/^poco f8 ultra$/,height:163.3,width:77.8,thickness:7.9,cameraScale:1,cameraCount:3},
 {match:/^motorola edge 70$/,height:159.9,width:74,thickness:6,cameraScale:1,cameraCount:2,cameraLayout:"motorola-corner-island",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^sony xperia 1 vii$/,height:162,width:74,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"sony-vertical-triple",screenLayout:"sony-bezel",cornerRadius:0.045,cameraBumpScale:0.9,frameMaterial:"aluminum"},
 {match:/^oppo find x9 pro$/,height:161.3,width:76.5,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"oppo-find-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^vivo x300 pro$/,height:161.2,width:75.5,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"vivo-x-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy note 10$/,height:151,width:71.8,thickness:7.9,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy note 20$/,height:161.6,width:75.2,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"samsung-note20-rectangle",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy note 20 ultra$/,height:164.8,width:77.2,thickness:8.1,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy z flip 4$/,height:165.2,width:71.9,thickness:6.9,cameraScale:1,cameraCount:2,cameraLayout:"samsung-flip-dual",screenLayout:"fold-cover",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy z flip 5$/,height:165.1,width:71.9,thickness:6.9,cameraScale:1,cameraCount:2,cameraLayout:"samsung-flip-dual",screenLayout:"fold-cover",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy z flip 6$/,height:165.1,width:71.9,thickness:6.9,cameraScale:1,cameraCount:2,cameraLayout:"samsung-flip-dual",screenLayout:"fold-cover",cornerRadius:0.085,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy z fold 4$/,height:155.1,width:130.1,thickness:6.3,cameraScale:1,cameraCount:3,cameraLayout:"samsung-fold-triple",screenLayout:"fold-inner",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy z fold 6$/,height:153.5,width:132.6,thickness:5.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-fold-triple",screenLayout:"fold-inner",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 12$/,height:152.7,width:69.9,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-flagship-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 12t pro$/,height:163.1,width:75.9,thickness:8.6,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-flagship-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 13$/,height:152.8,width:71.5,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-flagship-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 13t pro$/,height:162.2,width:75.7,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-flagship-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 14$/,height:152.8,width:71.5,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-flagship-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 14t$/,height:160.5,width:75.1,thickness:7.8,cameraScale:1,cameraCount:3,cameraLayout:"generic-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 14t pro$/,height:160.4,width:75.1,thickness:8.4,cameraScale:1,cameraCount:3,cameraLayout:"generic-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 14 ultra$/,height:161.4,width:75.3,thickness:9.2,cameraScale:1,cameraCount:4,cameraLayout:"xiaomi-ultra-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1.18,frameMaterial:"aluminum"},
 {match:/^oneplus 10 pro$/,height:163,width:73.9,thickness:8.6,cameraScale:1,cameraCount:3,cameraLayout:"oneplus-hasselblad-circle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oneplus 11$/,height:163.1,width:74.1,thickness:8.5,cameraScale:1,cameraCount:3,cameraLayout:"oneplus-hasselblad-circle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oneplus 12$/,height:164.3,width:75.8,thickness:9.2,cameraScale:1,cameraCount:3,cameraLayout:"oneplus-hasselblad-circle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oneplus 15$/,height:161.4,width:76.7,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"oneplus-hasselblad-circle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oneplus nord 3$/,height:162,width:75.1,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"oneplus-hasselblad-circle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s22$/,height:146,width:70.6,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s22 ultra$/,height:163.3,width:77.9,thickness:8.9,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
 {match:/^samsung galaxy z fold 5$/,height:154.9,width:129.9,thickness:6.1,cameraScale:1,cameraCount:3},
 {match:/^samsung galaxy s21 ultra$/,height:165.1,width:75.6,thickness:8.9,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s22\+$/,height:157.4,width:75.8,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy a52s$/,height:159.9,width:75.1,thickness:8.4,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy s24 fe$/,height:162,width:77.3,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy s25 ultra$/,height:162.8,width:77.6,thickness:8.2,cameraScale:1,cameraCount:4,cameraLayout:"samsung-ultra-floating",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
 {match:/^xiaomi redmi note 14$/,height:162.4,width:75.7,thickness:8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 14 pro$/,height:162.3,width:74.4,thickness:8.4,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 14 pro\+$/,height:162.5,width:74.7,thickness:8.8,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^redmi note 15 pro\+$/,height:163.3,width:78.3,thickness:8.2,cameraScale:1,cameraCount:2,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f8 ultra$/,height:163.3,width:77.8,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"poco-wide-island",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco f7$/,height:163.1,width:77.9,thickness:8.2,cameraScale:1,cameraCount:2,cameraLayout:"poco-wide-island",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^poco x6 pro$/,height:160.5,width:74.3,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^realme c55$/,height:165.6,width:75.9,thickness:7.89,cameraScale:1,cameraCount:2,cameraLayout:"realme-c-series-dual",screenLayout:"hole-center",cornerRadius:0.09,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^honor x8$/,height:163.4,width:74.7,thickness:7.45,cameraScale:1,cameraCount:4,cameraLayout:"honor-x-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^honor 90$/,height:161.9,width:74.1,thickness:7.8,cameraScale:1,cameraCount:3,cameraLayout:"honor-x-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^honor x9b$/,height:163.6,width:75.5,thickness:7.98,cameraScale:1,cameraCount:3,cameraLayout:"honor-x-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^honor magic5 pro$/,height:162.9,width:76.7,thickness:8.77,cameraScale:1,cameraCount:3,cameraLayout:"honor-magic-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^honor magic6 pro$/,height:162.5,width:75.8,thickness:8.9,cameraScale:1,cameraCount:3,cameraLayout:"honor-magic-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^honor magic8 pro$/,height:161.15,width:75,thickness:8.32,cameraScale:1,cameraCount:3,cameraLayout:"honor-magic-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^huawei p30 pro$/,height:158,width:73.4,thickness:8.4,cameraScale:1,cameraCount:4,cameraLayout:"huawei-p30-vertical",screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^huawei p40 pro$/,height:158.2,width:72.6,thickness:9,cameraScale:1,cameraCount:4,cameraLayout:"huawei-p40-pill",screenLayout:"hole-left",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^huawei mate 40 pro$/,height:162.9,width:75.5,thickness:9.1,cameraScale:1,cameraCount:4,cameraLayout:"huawei-mate-ring",screenLayout:"notch",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^huawei pura 80 pro$/,height:163,width:76.1,thickness:8.3,cameraScale:1,cameraCount:4,cameraLayout:"huawei-pura-triangle",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^tecno spark 10$/,height:163.89,width:75.39,thickness:8.4,cameraScale:1,cameraCount:1},
 {match:/^samsung galaxy s21 fe$/,height:155.7,width:74.5,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"samsung-floating-rings",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^nothing phone \(2a\)$/,height:161.74,width:76.32,thickness:8.55,cameraScale:1,cameraCount:2,cameraLayout:"nothing-glyph-rings",screenLayout:"hole-center",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^nothing phone \(3a\)$/,height:163.52,width:77.5,thickness:8.35,cameraScale:1,cameraCount:3,cameraLayout:"nothing-glyph-rings",screenLayout:"hole-center",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^nothing phone \(2\)$/,height:162.1,width:76.4,thickness:8.6,cameraScale:1,cameraCount:2,cameraLayout:"nothing-glyph-rings",screenLayout:"hole-center",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^nothing phone \(3\)$/,height:160,width:75.6,thickness:9,cameraScale:1,cameraCount:3,cameraLayout:"nothing-glyph-rings",screenLayout:"hole-center",cornerRadius:0.07,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^oppo reno 10$/,height:162.43,width:74.19,thickness:7.99,cameraScale:1,cameraCount:3,cameraLayout:"oppo-reno-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^asus rog phone 6$/,height:173,width:77,thickness:10.3,cameraScale:1,cameraCount:3,cameraLayout:"asus-rog-horizontal",screenLayout:"hole-center",cornerRadius:0.05,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^asus zenfone 10$/,height:146.5,width:68.1,thickness:9.4,cameraScale:1,cameraCount:2,cameraLayout:"asus-zenfone-corner",screenLayout:"hole-center",cornerRadius:0.09,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^asus rog phone 9 pro$/,height:163.8,width:77,thickness:8.9,cameraScale:1,cameraCount:3,cameraLayout:"asus-rog-horizontal",screenLayout:"hole-center",cornerRadius:0.05,cameraBumpScale:1.08,frameMaterial:"aluminum"},
 {match:/^samsung galaxy a05$/,height:168.8,width:78.2,thickness:8.8,cameraScale:1,cameraCount:1},
 {match:/^samsung galaxy a14$/,height:167.7,width:78,thickness:9.1,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy a54$/,height:158.2,width:76.7,thickness:8.2,cameraScale:1,cameraCount:3,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^huawei nova y61$/,height:164.28,width:75.8,thickness:8.94,cameraScale:1,cameraCount:3,cameraLayout:"generic-vertical",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung e1200$/,height:108,width:45,thickness:13.5,cameraScale:1,cameraCount:0,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.13,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^bq-2432 tank$/,height:133.2,width:59.9,thickness:17.2,cameraScale:1,cameraCount:0,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.17,cameraBumpScale:1,frameMaterial:"rugged-rubber"},
 {match:/^vertex d514$/,height:122.7,width:51.8,thickness:12.9,cameraScale:1,cameraCount:1,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.13,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^philips xenium e181$/,height:120.5,width:52,thickness:16.5,cameraScale:1,cameraCount:1,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.13,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^iphone se \(2020\)$/,height:138.4,width:67.3,thickness:7.3,cameraScale:1,cameraCount:1,cameraLayout:"iphone-home-single" ,screenLayout:"home-button",cornerRadius:0.1,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone duo$/,height:117.8,width:164.6,thickness:5.2,cameraScale:1,cameraCount:2,cameraLayout:"iphone-duo",screenLayout:"fold",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^iphone se \(2022\)$/,height:138.4,width:67.3,thickness:7.3,cameraScale:1,cameraCount:1,cameraLayout:"iphone-home-single" ,screenLayout:"home-button",cornerRadius:0.1,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^iphone 17 air$/,height:156.2,width:74.7,thickness:5.6,cameraScale:1,cameraCount:1,cameraLayout:"iphone-air-single" ,screenLayout:"dynamic-island",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"titanium"},
 {match:/^xiaomi 17$/,height:151.1,width:71.8,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-17-square",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^xiaomi 17 ultra$/,height:162.9,width:77.6,thickness:8.3,cameraScale:1,cameraCount:3,cameraLayout:"xiaomi-ultra-round",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1.18,frameMaterial:"aluminum"},
 {match:/^samsung galaxy a05$/,height:168.8,width:78.2,thickness:8.8,cameraScale:1,cameraCount:2,cameraLayout:"samsung-a-vertical-rings",screenLayout:"hole-center",cornerRadius:0.095,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^google pixel 8$/,height:150.5,width:70.8,thickness:8.9,cameraScale:1,cameraCount:2,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^google pixel 8a$/,height:152.1,width:72.7,thickness:8.9,cameraScale:1,cameraCount:2,cameraLayout:"pixel-6-8-visor",screenLayout:"hole-center",cornerRadius:0.085,cameraBumpScale:0.96,frameMaterial:"aluminum"},
 {match:/^xiaomi redmi note 13$/,height:161.1,width:75,thickness:7.6,cameraScale:1,cameraCount:3,cameraLayout:"redmi-poco-rect",screenLayout:"hole-center",cornerRadius:0.075,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^tecno spark 10$/,height:163.89,width:75.39,thickness:8.4,cameraScale:1,cameraCount:2,cameraLayout:"tecno-spark-rect",screenLayout:"hole-center",cornerRadius:0.09,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^nokia 105$/,height:107,width:44.8,thickness:14.3,cameraScale:1,cameraCount:0,cameraLayout:"keypad-classic",screenLayout:"keypad",cornerRadius:0.13,cameraBumpScale:1,frameMaterial:"plastic"},
 {match:/^samsung galaxy note 10$/,height:151,width:71.8,thickness:7.9,cameraScale:1,cameraCount:3,cameraLayout:"samsung-note10-vertical",screenLayout:"hole-center",cornerRadius:0.06,cameraBumpScale:1,frameMaterial:"aluminum"},
 {match:/^samsung galaxy note 20 ultra$/,height:164.8,width:77.2,thickness:8.1,cameraScale:1,cameraCount:3,cameraLayout:"samsung-note20-ultra-island",screenLayout:"hole-center",cornerRadius:0.045,cameraBumpScale:1.12,frameMaterial:"titanium"},
];
function modelProfile(name){const raw=String(name||"").toLowerCase(),simple=raw.replace(/[_-]+/g," "),key=simple.replace(/([a-z])(\d)/g,"$1 $2");return MODEL_PROFILES.slice().reverse().find(p=>p.match.test(key)||p.match.test(simple))||null}
function litGeometry(src){const out=new Float32Array(src.length/6*9);let w=0;for(let i=0;i<src.length;i+=18){const ax=src[i],ay=src[i+1],az=src[i+2],bx=src[i+6],by=src[i+7],bz=src[i+8],cx=src[i+12],cy=src[i+13],cz=src[i+14],ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az,nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,len=Math.hypot(nx,ny,nz)||1;for(let j=0;j<3;j++){const k=i+j*6;out[w++]=src[k];out[w++]=src[k+1];out[w++]=src[k+2];out[w++]=src[k+3];out[w++]=src[k+4];out[w++]=src[k+5];out[w++]=nx/len;out[w++]=ny/len;out[w++]=nz/len}}return out}

function buildKeypadPhone(name,wear,defects,profile){
 const v=[],n=name.toLowerCase(),classic=profile?.cameraLayout==="keypad-classic"||/3310|nokia.?3310/.test(n),samsung=/e1200/.test(n),nokia105=/nokia.?105/.test(n),tank=/bq.?2432|tank/.test(n),vertex=/vertex.?d514/.test(n),philips=/xenium.?e181|philips/.test(n),rugged=tank||/d514|e181|xenium/.test(n);
 const h=profile?1.80:classic?1.55:1.72,w=profile?1.80*profile.width/profile.height:classic?.82:rugged?.92:.78,t=profile?Math.max(.13,1.80*profile.thickness/profile.height):classic?.19:rugged?.25:.16;
 const width=w,height=h,thick=t,body=classic?[.10,.28,.62]:tank?[.16,.19,.22]:samsung?[.20,.22,.25]:philips?[.18,.21,.23]:vertex?[.34,.36,.39]:[.22,.25,.29],edge=classic?[.16,.36,.72]:tank?[.31,.34,.36]:vertex?[.63,.65,.68]:[.36,.39,.42],screen=classic?[.18,.27,.20]:[.035,.07,.10];
 roundedBox(v,0,0,0,width,height,thick,profile?.cornerRadius|| (tank?.18:.12),body);
 if(tank){for(const x of [-width*.47,width*.47])for(const y of [-height*.43,height*.43])roundedBox(v,x,y,0,width*.10,height*.12,thick*1.04,.045,[.28,.31,.33]);}
 const screenH=samsung?.24:(classic?.47:philips||vertex||tank?.48:nokia105?.40:.45),screenW=samsung?.58:(classic?.72:.78),screenY=height*.24;
 roundedBox(v,0,screenY,thick*.54,width*.86,height*.54,.035,.035,edge);
 roundedBox(v,0,screenY,thick*.72,width*screenW,screenH,.012,.018,screen);
 roundedBox(v,0,screenY,thick*.78,width*screenW*.88,screenH*.78,.006,.008,classic?[.28,.39,.27]:samsung?[.13,.16,.13]:[.035,.08,.12]);
 if(samsung){roundedBox(v,0,screenY,thick*.80,width*.48,screenH*.60,.004,.006,[.17,.20,.17]);}
 const navY=-height*.14,navW=width*(samsung?.50:.43);
 roundedBox(v,0,navY,thick*.68,navW,.105,.035,.04,classic?[.72,.75,.79]:[.12,.15,.18]);
 for(const x of [-width*.17,width*.17])disc(v,x,navY,thick*.79,.035,[.72,.76,.80]);
 const rows=samsung?4:4,cols=3,keyW=width*.19,keyH=height*.052,startY=-height*.27;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const x=(c-1)*width*.245,y=startY-r*height*.105;
  roundedBox(v,x,y,thick*.70,keyW,keyH,.035,.018,classic?[.82,.84,.87]:tank?[.12,.14,.16]:vertex?[.57,.59,.62]:[.42,.45,.48]);
  if(!classic)disc(v,x,y,thick*.79,.009,[.82,.84,.86]);
 }
 if(samsung){roundedBox(v,0,-height*.42,thick*.67,width*.56,.07,.025,.02,[.16,.18,.20]);}
 if(tank){for(const x of [-width*.39,width*.39])for(const y of [-.2,.1,.38])box(v,x,y,0,.035,.16,.09,[.38,.40,.42]);}
 roundedBox(v,0,-height*.49,0,width*.18,.018,thick*.55,.008,[.55,.57,.60]);
 const cameraCount=profile?.cameraCount||0;
 if(cameraCount>0){
  disc(v,-width*.30,height*.34,-thick*.58,.09,[.035,.045,.055]);
  disc(v,-width*.30,height*.34,-thick*.64,.055,[.12,.18,.25]);
  if(cameraCount>1)disc(v,-width*.12,height*.34,-thick*.64,.035,[.78,.80,.72]);
 }
 if(tank){for(const x of [-width*.18,width*.18])disc(v,x,height*.49,0,.045,[.92,.88,.68]);}
 if(wear)box(v,-width*.20,height*.30,thick*.79,width*.30,.012,.008,[.78,.80,.82],-.2);
 if(defects.includes("display"))box(v,.08,screenY,thick*.81,width*.30,.012,.008,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,width*.50,-.05,0,.035,.20,.08,[.9,.18,.12]);
 if(defects.includes("battery"))roundedBox(v,0,-height*.10,-thick*.60,width*.52,height*.35,.018,.02,[.9,.18,.12]);
 if(defects.includes("charging"))box(v,0,-height*.51,0,.14,.035,.035,[.9,.18,.12]);
 if(defects.includes("audio"))disc(v,width*.28,-height*.48,thick*.56,.025,[.9,.18,.12]);
 if(defects.includes("wireless"))disc(v,-width*.34,height*.42,thick*.56,.025,[.9,.18,.12]);
 return new Float32Array(v)
}
function buildFoldablePhone(name,wear,defects,profile){
 const v=[],n=name.toLowerCase(),duo=profile?.cameraLayout==="iphone-duo"||/iphone[\s_-]*duo/.test(n),flip=profile?.cameraLayout==="samsung-flip-dual"||profile?.cameraLayout==="motorola-razr-cover"||/z[\s_-]*flip|razr/.test(n),w=profile?1.93*profile.width/profile.height:(flip?.92:1.62),h=1.93,t=profile?Math.max(.075,1.93*profile.thickness/profile.height):.15,half=flip?h/2-.012:w/2-.012;
 const body=duo?[.48,.50,.54]:[.30,.33,.38],frame=duo?[.68,.70,.74]:[.58,.61,.66],glass=[.025,.035,.05],rear=duo?[.24,.26,.29]:[.16,.19,.23];
 if(flip){
  for(const sign of [-1,1])roundedBox(v,0,sign*h*.25,sign*t*.05,w,h/2-.012,t,.065,body);
  roundedBox(v,0,0,0,w*.96,.045,t*.92,.018,[.18,.20,.23]);
  roundedBox(v,0,h*.25,t*.57,w*.88,h*.34,.012,.045,glass);
  roundedBox(v,0,h*.25,-t*.58,w*.88,h*.34,.012,.045,rear);
  const razr=profile?.cameraLayout==="motorola-razr-cover"||/razr/.test(n),newFlip=/flip[ _-]*[56]/.test(n),coverW=razr?.88:newFlip?.76:.43,coverH=razr?.48:newFlip?.43:.22;
  roundedBox(v,0,h*.25,-t*.65,w*coverW,h*coverH,.012,.045,[.015,.025,.04]);
  const lensX=razr?w*.25:w*.29;
  for(const y of [h*.25+.10,h*.25-.08]){disc(v,lensX,y,-t*.67,.055,[.035,.045,.06]);disc(v,lensX,y,-t*.69,.032,[.14,.20,.29]);}
  box(v,0,0,0,w*.72,.055,t*1.12,frame);
  roundedBox(v,0,-h*.25,t*.57,w*.88,h*.42,.012,.045,glass);
  roundedBox(v,0,-h*.25,-t*.58,w*.88,h*.42,.012,.045,rear);
  roundedBox(v,0,-h*.25,t*.64,w*.84,h*.38,.009,.035,[.035,.06,.09]);
 }else{
  for(const sign of [-1,1])roundedBox(v,sign*w*.25,0,0,w/2-.014,h,t,.055,body);
  roundedBox(v,0,0,0,.055,h*.94,t*1.12,.025,frame);
  roundedBox(v,0,0,t*.57,w*.94,h*.94,.012,.045,glass);
  roundedBox(v,0,0,t*.64,w*.91,h*.91,.008,.035,[.025,.04,.06]);
  roundedBox(v,0,0,-t*.57,w*.94,h*.94,.012,.045,rear);
  if(duo){
   roundedBox(v,-w*.29,h*.34,-t*.65,.48,.28,.045,.07,[.30,.32,.35]);
   for(const x of [-w*.37,-w*.21]){disc(v,x,h*.34,-t*.70,.075,[.025,.035,.05]);disc(v,x,h*.34,-t*.72,.048,[.12,.18,.26]);}
   disc(v,-w*.10,h*.34,-t*.72,.025,[.82,.83,.76]);
   roundedBox(v,w*.24,0,-t*.65,w*.43,h*.88,.012,.045,[.025,.04,.06]);
  }else{
  for(const sign of [-1,1])roundedBox(v,sign*w*.25,0,0,w/2-.014,h,t,.055,body);
  roundedBox(v,0,0,0,.055,h*.94,t*1.12,.025,frame);
  roundedBox(v,0,0,t*.57,w*.94,h*.94,.012,.045,glass);
  roundedBox(v,0,0,t*.64,w*.91,h*.91,.008,.035,[.025,.04,.06]);
  roundedBox(v,0,0,-t*.57,w*.94,h*.94,.012,.045,rear);
  if(duo){
   roundedBox(v,-w*.29,h*.34,-t*.65,.48,.28,.045,.07,[.30,.32,.35]);
   for(const x of [-w*.37,-w*.21]){disc(v,x,h*.34,-t*.70,.075,[.025,.035,.05]);disc(v,x,h*.34,-t*.72,.048,[.12,.18,.26]);}
   disc(v,-w*.10,h*.34,-t*.72,.025,[.82,.83,.76]);
   roundedBox(v,w*.24,0,-t*.65,w*.43,h*.88,.012,.045,[.025,.04,.06]);
  }else if(profile?.cameraLayout==="pixel-fold-camera-bar"||/pixel fold/.test(n)){
   roundedBox(v,0,h*.36,-t*.65,w*.70,.30,.045,.11,[.20,.23,.27]);
   for(let i=0;i<3;i++){disc(v,-w*.22+i*w*.22,h*.36,-t*.70,.065,[.025,.035,.05]);disc(v,-w*.22+i*w*.22,h*.36,-t*.72,.042,[.12,.18,.26]);}
   roundedBox(v,-w*.25,0,-t*.65,w*.43,h*.88,.012,.045,[.025,.04,.06]);
  }else if(profile?.cameraLayout==="samsung-fold-triple"||/z[ _-]*fold/.test(n)){
   for(const y of [h*.45,h*.31,h*.17]){disc(v,-w*.31,y,-t*.70,.075,[.025,.035,.05]);disc(v,-w*.31,y,-t*.72,.048,[.12,.18,.26]);}
   roundedBox(v,-w*.25,0,-t*.65,w*.43,h*.88,.012,.045,[.025,.04,.06]);
  }
 }
 for(const x of [-w*.5,w*.5])box(v,x,0,0,.018,h*.88,t*.72,frame);
 if(wear)box(v,.12,.18,t*.72,.30,.012,.008,[.76,.78,.81],-.25);
 if(defects.includes("display"))box(v,.08,.04,t*.73,.42,.012,.008,[.9,.18,.12]);
 if(defects.includes("camera"))disc(v,-w*.31,h*.34,-t*.74,.09,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,w*.5,.10,0,.035,.22,.07,[.9,.18,.12]);
 if(defects.includes("battery"))box(v,0,-.12,-t*.72,.42,.60,.02,[.9,.18,.12]);
 if(defects.includes("charging"))box(v,0,-h*.5,t*.05,.17,.03,.025,[.9,.18,.12]);
 return new Float32Array(v)
}

function build(id,wear,defects){const nonPhone=String(id||"").toLowerCase(),v=[],profile=modelProfile(nonPhone),isPixel=nonPhone.indexOf("pixel")>=0,isApple=nonPhone.indexOf("iphone")>=0,frame=isApple?[.48,.49,.53]:isPixel?[.38,.42,.46]:[.32,.36,.43],screen=isPixel?[.10,.16,.24]:isApple?[.07,.09,.13]:[.06,.11,.19];
const isFoldable=/z[\s_-]*fold|z[\s_-]*flip|razr|pixel[\s_-]*fold|iphone[\s_-]*duo/.test(nonPhone);
if(/nokia|e1200|bq.?2432|vertex.?d514|philips.?xenium/.test(nonPhone))return buildKeypadPhone(nonPhone,wear,defects,profile);
if(isFoldable)return buildFoldablePhone(nonPhone,wear,defects,profile);
if(/airpods|wh1000|headphone/.test(nonPhone)){
 const apple=nonPhone.includes("airpods");
 if(apple){roundedBox(v,0,-.50,-.02,.82,.38,.30,.15,[.86,.88,.92]);roundedBox(v,0,-.31,.13,.78,.035,.025,.015,[.68,.72,.79]);for(const x of [-.25,.25]){roundedBox(v,x,.08,0,.19,.24,.17,.085,[.91,.93,.96]);roundedBox(v,x,-.10,.015,.075,.28,.075,.035,[.84,.87,.91]);disc(v,x,.12,.09,.055,[.20,.24,.30]);disc(v,x,.12,.105,.025,[.55,.61,.69])}disc(v,0,-.48,.14,.025,[.18,.22,.28])}
 else{for(const x of [-.34,.34]){disc(v,x,-.12,0,.20,[.13,.16,.21]);disc(v,x,-.12,.08,.13,[.23,.27,.33]);box(v,x,.08,0,.11,.42,.12,[.16,.19,.24])}box(v,0,.34,0,.72,.12,.13,[.18,.21,.27])}
 if(wear)box(v,0,-.48,.17,.38,.018,.012,[.65,.66,.68]);
 if(defects.includes("audio"))disc(v,.34,-.12,.22,.09,[.9,.12,.1]);
 if(defects.includes("battery"))box(v,0,-.39,.16,.20,.05,.018,[.9,.18,.1]);
 if(defects.includes("charging"))box(v,0,-.47,.16,.12,.025,.025,[.9,.18,.1]);
 if(defects.includes("wireless"))disc(v,0,.35,.09,.08,[.9,.18,.1]);
 return new Float32Array(v)
}
if(/ipad|galaxy_tab|macbook/.test(nonPhone)){
 const laptop=nonPhone.includes("macbook"),w=laptop?1.45:1.05,h=laptop?.92:1.55;
 roundedBox(v,0,0,0,w,h,.075,.045,[.35,.39,.45]);roundedBox(v,0,0,.041,w-.07,h-.07,.012,.035,[.045,.07,.11]);
 if(laptop){box(v,0,-.53,-.015,1.62,.12,.06,[.55,.58,.63]);box(v,0,-.49,.025,.52,.035,.009,[.18,.21,.26])}
 if(wear)box(v,-.18,.12,.05,.46,.012,.008,[.82,.84,.88],-.4);
 if(defects.includes("display"))box(v,.05,.08,.05,.56,.012,.01,[.92,.18,.12],-.5);
 if(defects.includes("battery"))box(v,0,-.18,-.05,.35,.35,.018,[.85,.18,.12]);
 if(defects.includes("audio"))disc(v,.40,-.58,.05,.06,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,.56,-.48,.04,.18,.035,.025,[.9,.18,.12]);
 if(defects.includes("wireless"))disc(v,-.42,.58,.05,.06,[.9,.18,.12]);if(defects.includes("charging"))box(v,.48,-.46,.02,.14,.045,.025,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,-.42,.42,.05,.055,[.9,.18,.12]);
 return new Float32Array(v)
}
if(/sony_a7|camera/.test(nonPhone)){
 roundedBox(v,0,0,0,1.05,.72,.48,.10,[.22,.25,.30]);roundedBox(v,0,0,.25,.42,.42,.24,.08,[.28,.31,.36]);
 disc(v,0,0,.39,.28,[.08,.11,.16]);disc(v,0,0,.405,.19,[.025,.06,.10]);disc(v,0,0,.42,.08,[.12,.18,.25]);
 box(v,-.35,.39,0,.38,.12,.30,[.30,.33,.38]);
 if(wear)box(v,-.4,-.3,.25,.28,.015,.01,[.8,.82,.85]);
 if(defects.includes("camera"))disc(v,0,0,.44,.12,[.9,.12,.1]);
 if(defects.includes("display"))box(v,-.42,0,-.25,.42,.28,.025,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,.43,.25,0,.12,.12,.12,[.9,.18,.12]);
 if(defects.includes("battery"))box(v,.40,-.24,0,.12,.24,.20,[.9,.18,.12]);if(defects.includes("audio"))disc(v,.42,-.10,.26,.055,[.9,.18,.12]);if(defects.includes("charging"))box(v,-.40,-.30,.18,.16,.05,.04,[.9,.18,.12]);if(defects.includes("wireless"))disc(v,.40,.28,.25,.055,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,-.40,.28,.25,.055,[.9,.18,.12]);
 return new Float32Array(v)
}
if(/watch/.test(nonPhone)){
 roundedBox(v,0,0,0,.72,.78,.18,.09,[.22,.25,.30]);roundedBox(v,0,0,.10,.63,.68,.025,.07,[.04,.07,.11]);
 box(v,0,.58,0,.28,.42,.12,[.25,.28,.33]);box(v,0,-.58,0,.28,.42,.12,[.25,.28,.33]);
 if(wear)box(v,-.18,.1,.12,.22,.012,.008,[.8,.82,.85]);
 if(defects.includes("display"))box(v,0,0,.12,.35,.012,.01,[.9,.18,.12]);
 if(defects.includes("battery"))box(v,0,-.2,-.11,.25,.24,.02,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,.39,.18,0,.06,.18,.12,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,0,.05,.13,.075,[.9,.18,.12]);if(defects.includes("wireless"))disc(v,.30,-.24,.13,.055,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.40,.10,.18,.05,.035,[.9,.18,.12]);
 return new Float32Array(v)
}
if(/switch2|console/.test(nonPhone)){
 roundedBox(v,0,0,0,1.25,.82,.09,.07,[.15,.18,.23]);roundedBox(v,0,0,.05,.94,.68,.012,.05,[.035,.07,.12]);
 box(v,-.70,0,0,.20,.92,.13,[.1,.48,.85]);box(v,.70,0,0,.20,.92,.13,[.88,.25,.32]);
 if(wear)box(v,.12,.15,.06,.34,.012,.008,[.8,.82,.85]);
 if(defects.includes("display"))box(v,0,0,.06,.44,.012,.01,[.9,.18,.12]);
 if(defects.includes("buttons")){disc(v,-.70,.15,.08,.07,[.9,.18,.12]);disc(v,.70,.15,.08,.07,[.9,.18,.12])}
 if(defects.includes("battery"))box(v,0,-.2,-.05,.35,.25,.02,[.9,.18,.12]);
 if(defects.includes("wireless"))disc(v,.4,-.25,.06,.06,[.9,.18,.12]);if(defects.includes("audio"))box(v,-.40,-.31,.055,.12,.045,.025,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.40,.06,.18,.05,.035,[.9,.18,.12]);
 return new Float32Array(v)
}

if(/kindle|ebook/.test(nonPhone)){
 roundedBox(v,0,0,0,1.02,1.55,.10,.07,[.18,.20,.22]);roundedBox(v,0,0,.055,.91,1.43,.012,.055,[.16,.17,.16]);
 if(wear)box(v,-.22,.18,.065,.48,.018,.008,[.48,.48,.44]);
 if(defects.includes("display"))box(v,.08,.02,.065,.62,.012,.008,[.9,.18,.12]);
 if(defects.includes("battery"))box(v,0,-.3,-.055,.28,.28,.018,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,.52,-.45,0,.025,.18,.05,[.9,.18,.12]);if(defects.includes("wireless"))disc(v,.36,.60,.07,.05,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.76,.04,.16,.05,.03,[.9,.18,.12]);
 return new Float32Array(v)
}
if(/xbox_controller|controller/.test(nonPhone)){
 disc(v,-.38,0,0,.32,[.18,.20,.23]);disc(v,.38,0,0,.32,[.18,.20,.23]);box(v,0,-.12,0,.72,.48,.30,[.16,.18,.21]);
 disc(v,-.32,.08,.17,.09,[.07,.09,.12]);disc(v,.32,.08,.17,.09,[.07,.09,.12]);
 if(defects.includes("buttons")){disc(v,.3,.12,.18,.09,[.9,.18,.12]);disc(v,-.3,.12,.18,.09,[.9,.18,.12])}
 if(defects.includes("wireless"))disc(v,0,.2,.17,.08,[.9,.18,.12]);
 if(defects.includes("battery"))box(v,0,-.22,-.16,.3,.18,.04,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.35,.14,.16,.05,.04,[.9,.18,.12]);
 return new Float32Array(v)
}
if(/powerbank|t7|ssd/.test(nonPhone)){
 const slim=nonPhone.includes("t7");
 roundedBox(v,0,0,0,slim?1.15:.82,slim?.68:1.34,slim?.13:.24,slim?.07:.11,slim?[.25,.28,.32]:[.19,.23,.29]);
 if(!slim){roundedBox(v,0,.28,.125,.40,.22,.018,.045,[.035,.07,.10]);box(v,-.10,.28,.138,.12,.012,.008,[.38,.83,.88]);box(v,.10,.28,.138,.12,.012,.008,[.38,.83,.88]);for(let k=0;k<4;k++)disc(v,-.12+k*.08,-.10,.125,.018,[.20,.82,.62]);roundedBox(v,0,-.63,.02,.34,.075,.10,.025,[.055,.07,.09]);roundedBox(v,.28,-.63,.02,.14,.075,.10,.025,[.055,.07,.09])}else{roundedBox(v,0,-.27,.075,.42,.20,.025,.055,[.035,.07,.10]);for(let k=0;k<3;k++)disc(v,-.10+k*.10,.0,.10,.016,[.42,.82,.68])}
 if(wear)box(v,-.12,.18,.12,.32,.018,.008,[.62,.64,.67]);
 if(defects.includes("battery"))box(v,0,-.18,.12,.32,.24,.018,[.9,.18,.12]);
 if(defects.includes("charging"))box(v,0,slim?-.27:-.64,.12,.16,.035,.025,[.9,.18,.12]);
 if(defects.includes("buttons"))box(v,.34,.38,.12,.08,.12,.025,[.9,.18,.12]);if(defects.includes("wireless"))disc(v,-.34,.38,.12,.055,[.9,.18,.12]);
 return new Float32Array(v)
}

if(/anker_45w|charger|usb_c_cable|cable|iphone_case|case|nano_sim|sim|smart_plug|smart_bulb|replacement_display|replacement_battery/.test(nonPhone)){
 if(/charger/.test(nonPhone)){box(v,0,0,0,.62,.72,.42,[.78,.80,.84]);box(v,-.12,-.40,0,.08,.22,.08,[.72,.74,.78]);box(v,.12,-.40,0,.08,.22,.08,[.72,.74,.78]);if(defects.includes("charging"))box(v,0,.02,.22,.24,.12,.025,[.9,.18,.12]);if(defects.includes("buttons"))disc(v,.22,.22,.22,.045,[.9,.18,.12])}
 else if(/cable/.test(nonPhone)){for(let i=0;i<7;i++)box(v,(i-3)*.13,Math.sin(i*.9)*.18,0,.17,.055,.055,[.18,.20,.24],Math.sin(i*.9)*.35);box(v,-.52,0,0,.18,.16,.12,[.28,.31,.36]);box(v,.52,0,0,.18,.16,.12,[.28,.31,.36]);if(defects.includes("charging"))box(v,0,0,.08,.34,.035,.025,[.9,.18,.12])}
 else if(/case/.test(nonPhone)){box(v,0,0,0,1.02,1.92,.18,[.25,.28,.33]);box(v,0,0,.10,.88,1.76,.035,[.08,.10,.14]);box(v,-.28,.68,.12,.38,.40,.035,[.18,.21,.25]);if(wear)box(v,.12,-.2,.11,.34,.018,.012,[.82,.84,.87]);if(defects.includes("display"))box(v,0,0,.13,.56,.014,.012,[.9,.18,.12]);if(defects.includes("buttons"))box(v,.52,.2,0,.04,.25,.12,[.9,.18,.12])}
 else if(/sim/.test(nonPhone)){box(v,0,0,0,.72,.48,.035,[.82,.80,.70]);box(v,0,0,.022,.40,.30,.012,[.76,.60,.28]);if(defects.includes("wireless"))box(v,0,0,.035,.24,.18,.012,[.9,.18,.12])}
 else if(/smart_plug/.test(nonPhone)){roundedBox(v,0,0,0,.78,1.0,.55,.12,[.88,.89,.91]);disc(v,0,.10,.29,.14,[.12,.14,.17]);box(v,-.16,-.43,-.08,.08,.20,.08,[.72,.74,.78]);box(v,.16,-.43,-.08,.08,.20,.08,[.72,.74,.78]);if(defects.includes("wireless"))disc(v,0,.1,.30,.08,[.9,.18,.12]);if(defects.includes("buttons"))disc(v,0,-.20,.29,.06,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,0,.10,.31,.075,[.9,.18,.12])}
 else if(/smart_bulb/.test(nonPhone)){disc(v,0,.22,0,.38,[.78,.82,.88]);box(v,0,-.24,0,.30,.40,.30,[.70,.72,.76]);for(let y=-.34;y<-.15;y+=.06)box(v,0,y,.16,.34,.025,.025,[.42,.45,.50]);if(defects.includes("wireless"))disc(v,0,.22,.36,.08,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.42,0,.18,.08,.18,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,0,.22,.38,.09,[.9,.18,.12])}
 else if(/replacement_display/.test(nonPhone)){box(v,0,0,0,1.0,1.8,.07,[.22,.25,.30]);box(v,0,0,.04,.90,1.68,.015,[.06,.09,.13]);box(v,0,-.98,0,.22,.18,.06,[.75,.68,.46]);if(defects.includes("display"))box(v,.12,.10,.06,.44,.012,.01,[.9,.18,.12]);if(defects.includes("buttons"))box(v,0,-.98,.04,.12,.08,.025,[.9,.18,.12]);if(defects.includes("battery"))box(v,-.34,-.42,.04,.22,.25,.025,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.98,.075,.18,.035,.02,[.9,.18,.12])}
 else{box(v,0,0,0,.82,1.25,.18,[.24,.27,.31]);box(v,0,0,.10,.58,.94,.025,[.14,.17,.21]);if(defects.includes("battery"))box(v,0,0,.12,.40,.72,.025,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-.68,.08,.18,.06,.04,[.9,.18,.12]);if(defects.includes("display"))box(v,0,.36,.13,.28,.035,.02,[.9,.18,.12]);if(defects.includes("buttons"))disc(v,.34,.42,.13,.055,[.9,.18,.12])}
 return scaleGeometry(v,/nano_sim|sim/.test(nonPhone)?2.35:/cable/.test(nonPhone)?1.9:/charger|smart_plug|smart_bulb/.test(nonPhone)?1.55:/replacement_battery/.test(nonPhone)?1.35:1.0)
}


if(/custom_/.test(nonPhone)){const width=/6p9/.test(nonPhone)?1.00:/6p1/.test(nonPhone)?.86:.93,height=/6p9/.test(nonPhone)?1.98:/6p1/.test(nonPhone)?1.78:1.90,thickness=/max/.test(nonPhone)?.15:/long/.test(nonPhone)?.13:.11,body=/titanium/.test(nonPhone)?[.42,.45,.50]:/aluminum/.test(nonPhone)?[.58,.61,.66]:/glass/.test(nonPhone)?[.18,.22,.28]:[.25,.28,.33],screen=[.025,.035,.052],accent=/silver/.test(nonPhone)?[.76,.79,.83]:/blue/.test(nonPhone)?[.12,.30,.62]:/green/.test(nonPhone)?[.12,.42,.30]:[.10,.12,.16];box(v,0,0,0,width,height,thickness,body);box(v,0,0,thickness*.52,width-.055,height-.055,.012,accent);box(v,0,0,thickness*.60,width-.11,height-.14,.008,screen);box(v,0,height*.44,thickness*.66,.18,.025,.01,[.008,.012,.019]);box(v,-width*.51,.28,0,.018,.28,.045,body);box(v,width*.51,.24,0,.018,.34,.045,body);box(v,0,-height*.50,0,.22,.012,.045,body);const cameraCount=/pro|triple/.test(nonPhone)?3:2;box(v,-width*.29,height*.34,-thickness*.62,.34,.38,.035,body);for(let i=0;i<cameraCount;i++){const cx=-width*.37+(i%2)*.15,cy=height*.43-Math.floor(i/2)*.14;disc(v,cx,cy,-thickness*.66,.052,[.035,.045,.065]);disc(v,cx,cy,-thickness*.69,.025,[.16,.22,.30])}if(defects.includes("display"))box(v,.08,.04,thickness*.67,.42,.018,.012,[.9,.18,.12]);if(defects.includes("battery"))box(v,0,-.12,-thickness*.66,.32,.52,.02,[.9,.18,.12]);if(defects.includes("camera"))disc(v,-width*.29,height*.34,-thickness*.72,.075,[.9,.18,.12]);if(defects.includes("audio"))box(v,width*.30,-height*.48,0,.18,.035,.025,[.9,.18,.12]);if(defects.includes("charging"))box(v,0,-height*.51,0,.18,.05,.05,[.9,.18,.12]);if(defects.includes("buttons"))box(v,width*.51,.10,0,.035,.20,.07,[.9,.18,.12]);if(defects.includes("wireless"))disc(v,width*.28,-height*.34,-thickness*.66,.055,[.9,.18,.12]);if(defects.includes("sensors"))disc(v,0,height*.40,thickness*.67,.045,[.9,.18,.12]);return new Float32Array(v)}

const isFold=/z[\s_-]*fold|z[\s_-]*flip|razr|pixel[\s_-]*fold|iphone[\s_-]*duo/.test(nonPhone),isPro=/pro|ultra/.test(nonPhone),isPixelBrand=isPixel,isAppleBrand=isApple,isSamsung=nonPhone.indexOf("galaxy")>=0,isXiaomi=/xiaomi|redmi|poco/.test(nonPhone),isSony=/sony|xperia/.test(nonPhone),isNothing=nonPhone.indexOf("nothing")>=0,isOnePlus=nonPhone.indexOf("oneplus")>=0,isMotorola=/motorola|moto/.test(nonPhone),isHonor=/honor/.test(nonPhone),isHuawei=/huawei/.test(nonPhone),isOppo=/oppo/.test(nonPhone),isVivo=/vivo/.test(nonPhone),isAsus=/asus|rog phone|zenfone/.test(nonPhone),isRealme=/realme/.test(nonPhone),isTecno=/tecno/.test(nonPhone);
const h=1.93,w=profile?1.93*profile.width/profile.height:isFold?1.18:isSony?.88:isAppleBrand?(isPro?.96:.92):isPixelBrand?.93:.94,t=profile?Math.max(.075,1.93*profile.thickness/profile.height):isFold?.16:.115,corner=profile?.cornerRadius|| (isFold?.085:.075),cameraScale=profile?.cameraScale||1,cameraBumpScale=profile?.cameraBumpScale||1;
const body=isAppleBrand?[.48,.50,.54]:isPixelBrand?[.36,.40,.44]:isSamsung?[.30,.34,.40]:isNothing?[.27,.30,.32]:isXiaomi?[.40,.42,.46]:isSony?[.25,.28,.32]:isMotorola?[.34,.37,.40]:[.34,.38,.44],glass=[.012,.018,.028],back=isAppleBrand?[.18,.20,.23]:isPixelBrand?[.28,.32,.36]:isSamsung?[.13,.16,.20]:isNothing?[.10,.12,.14]:isXiaomi?[.18,.20,.23]:isSony?[.12,.15,.19]:[.16,.19,.23],metal=profile?.frameMaterial==="titanium"?[.72,.74,.78]:profile?.frameMaterial==="steel"?[.57,.60,.65]:profile?.frameMaterial==="plastic"?[.32,.35,.39]:profile?.frameMaterial==="rugged-rubber"?[.18,.21,.24]:[.66,.69,.74];
roundedBox(v,0,0,0,w,h,t,corner,body);
const screenLayout=profile?.screenLayout||"hole-center",classicFront=screenLayout==="home-button",sonyFront=screenLayout==="sony-bezel",screenH=classicFront?h*.76:sonyFront?h*.84:h-.14,screenY=classicFront?.02:sonyFront?-.01:0;
roundedBox(v,0,screenY,t*.53,w-.045,screenH+.095,.014,corner*.82,[.035,.042,.055]);
roundedBox(v,0,screenY,t*.62,w-.085,screenH,.008,corner*.72,glass);
if(classicFront){
 roundedBox(v,0,h*.445,t*.68,.22,.07,.012,.025,[.08,.09,.11]);
 disc(v,0,-h*.425,t*.69,.075,[.12,.14,.17]);disc(v,0,-h*.425,t*.70,.052,[.025,.03,.04]);
}else if(sonyFront){
 roundedBox(v,0,h*.455,t*.68,.23,.025,.01,.012,[.025,.03,.04]);
 disc(v,w*.27,h*.445,t*.69,.018,[.025,.035,.05]);
}else if(isAppleBrand){
 const dynamic=screenLayout==="dynamic-island";
 roundedBox(v,0,h*.445,t*.68,dynamic?.19:.34,dynamic?.055:.085,.012,dynamic?.028:.035,[.002,.004,.008]);
 disc(v,dynamic?.075:.11,h*.445,t*.69,.012,[.035,.08,.14]);
}else{
 const frontX=screenLayout==="hole-left"?-w*.22:0;
 disc(v,frontX,h*.445,t*.68,.026,[.002,.004,.008]);
 disc(v,frontX,h*.445,t*.69,.012,[.035,.08,.14]);
}
roundedBox(v,0,0,-t*.53,w-.045,h-.045,.014,corner*.82,back);
for(const y of [-h*.39,h*.39])box(v,0,y,0,w*.88,.012,t*.82,metal);
const rearZ=-t*.66,lens=(x,y,r)=>{disc(v,x,y,rearZ-.012,r,[.055,.065,.080]);disc(v,x,y,rearZ-.021,r*.72,[.012,.020,.034]);disc(v,x,y,rearZ-.027,r*.42,[.12,.19,.28]);disc(v,x,y,rearZ-.030,r*.18,[.38,.50,.64])};
const cameraCount=Math.max(1,Math.min(5,profile?.cameraCount||(isPro?3:2))),cameraY=h*.34;
if(isAppleBrand){
 const layout=profile?.cameraLayout,bx=-w*.29;
 if(layout==="iphone-17-pro-plateau"){
  roundedBox(v,0,cameraY,rearZ-.005,w*.90,.53,.052,.09,[.29,.31,.35]);
  const pts=[[-.17,.08],[0,-.10],[.17,.08]];
  for(let i=0;i<Math.min(3,cameraCount);i++)lens(pts[i][0],cameraY+pts[i][1],.092*cameraScale);
  disc(v,w*.32,cameraY+.14,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="iphone-air-single"){
  roundedBox(v,0,cameraY,rearZ-.005,w*.58,.30,.045,.12,[.29,.31,.35]);
  lens(0,cameraY,.092*cameraScale);disc(v,w*.19,cameraY,rearZ-.035,.03,[.82,.83,.76]);
 }else if(layout==="iphone-home-single"){
  lens(bx,cameraY,.092*cameraScale);
 }else if(layout==="iphone-xs-dual"){
  roundedBox(v,bx,cameraY,rearZ-.005,.30,.58,.045,.10,[.29,.31,.35]);
  for(let i=0;i<2;i++)lens(bx,cameraY+.14-i*.28,.092*cameraScale);
 }else if(layout==="iphone-pro-triple"){
  roundedBox(v,bx,cameraY,rearZ-.005,.49*cameraBumpScale,.50*cameraBumpScale,.045,.09,[.29,.31,.35]);
  const pts=[[-.09,.09],[.09,.09],[-.09,-.09]];
  for(let i=0;i<Math.min(3,cameraCount);i++)lens(bx+pts[i][0],cameraY+pts[i][1],.092*cameraScale);
  disc(v,bx+.14,cameraY-.10,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="iphone-diagonal-dual"){
  roundedBox(v,bx,cameraY,rearZ-.005,.40*cameraBumpScale,.43*cameraBumpScale,.045,.09,[.29,.31,.35]);
  lens(bx-.075,cameraY+.075,.092*cameraScale);lens(bx+.075,cameraY-.075,.092*cameraScale);
  disc(v,bx+.14,cameraY+.14,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="iphone-square-single-or-dual"){
  const count=Math.min(2,cameraCount);
  roundedBox(v,bx,cameraY,rearZ-.005,(count===1?.28:.43)*cameraBumpScale,(count===1?.32:.45)*cameraBumpScale,.045,.09,[.29,.31,.35]);
  const pts=count===1?[[0,0]]:[[-.08,.08],[.08,-.08]];
  for(const p of pts)lens(bx+p[0],cameraY+p[1],.092*cameraScale);
  disc(v,bx+(count===1?.11:.14),cameraY+(count===1?.12:.14),rearZ-.035,.032,[.82,.83,.76]);
 }else{
  roundedBox(v,bx,cameraY,rearZ-.005,.43,.45,.045,.09,[.29,.31,.35]);
  const pts=cameraCount===1?[[0,0]]:cameraCount===2?[[-.08,.08],[.08,-.08]]:[[-.09,.09],[.09,.09],[-.09,-.09]];
  for(let i=0;i<Math.min(cameraCount,pts.length);i++)lens(bx+pts[i][0],cameraY+pts[i][1],.092*cameraScale);
  disc(v,bx+.14,cameraY+.14,rearZ-.035,.032,[.82,.83,.76]);
 }
}else if(isPixelBrand){
 const layout=profile?.cameraLayout,barW=(layout==="pixel-9-10-pill"?w*.58:layout==="pixel-fold-camera-bar"?w*.70:layout==="pixel-6-8-visor"?w*.84:w*.84)*cameraBumpScale;
 const barH=(layout==="pixel-9-10-pill"?.20:.245)*cameraBumpScale,barY=layout==="pixel-9-10-pill"?cameraY+.04:cameraY;
 roundedBox(v,0,barY,rearZ-.004,barW,barH,.045,.105,[.22,.25,.29]);
 const gap=barW*.62/(Math.max(1,cameraCount-1));
 for(let i=0;i<cameraCount;i++)lens(-gap*(cameraCount-1)/2+i*gap,barY,.079*cameraScale);
 disc(v,barW*.42,barY,rearZ-.035,.032,[.82,.83,.76]);
}else if(isSamsung){
 const layout=profile?.cameraLayout;
 if(layout==="samsung-s10-horizontal"){
  roundedBox(v,-w*.22,cameraY,rearZ-.005,.67*cameraBumpScale,.29*cameraBumpScale,.04,.10,[.20,.23,.27]);
  for(let i=0;i<cameraCount;i++)lens(-w*.43+i*.20,cameraY,.075*cameraScale);
 }else if(layout==="samsung-note10-vertical"||layout==="samsung-note20-rectangle"||layout==="samsung-note20-ultra-island"){
  const wide=layout==="samsung-note20-ultra-island";
  roundedBox(v,-w*.29,cameraY,rearZ-.005,(wide?.42:.31)*cameraBumpScale,(wide?.72:.62)*cameraBumpScale,.045,.10,[.22,.25,.29]);
  for(let i=0;i<cameraCount;i++)lens(-w*.29,cameraY+.23-i*.20,.078*cameraScale);
  disc(v,-w*.12,cameraY+.25,rearZ-.035,.03,[.82,.83,.76]);
 }else if(layout==="samsung-ultra-floating"){
  const pts=[[-.30,.38],[-.30,.12],[-.30,-.14],[-.06,.28],[-.06,-.12]];
  for(let i=0;i<cameraCount;i++)lens(w*pts[i][0],cameraY+h*pts[i][1],.078*cameraScale);
  disc(v,-w*.02,cameraY+h*.39,rearZ-.035,.03,[.82,.83,.76]);
 }else if(layout==="samsung-a-vertical-rings"||layout==="samsung-floating-rings"||layout==="samsung-fold-triple"||layout==="samsung-flip-dual"){
  for(let i=0;i<cameraCount;i++)lens(-w*.30,cameraY+.30-i*.28,.078*cameraScale);
  disc(v,-w*.06,cameraY+.12,rearZ-.035,.032,[.82,.83,.76]);
 }
}else if(isHonor){
 const layout=profile?.cameraLayout,magic=layout==="honor-magic-round",cx=-w*.26,cy=cameraY;
 if(magic){disc(v,cx,cy,rearZ-.008,.275*cameraBumpScale,[.19,.21,.24]);disc(v,cx,cy,rearZ-.018,.235*cameraBumpScale,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,layout==="honor-x-vertical"?.36:.43,layout==="honor-x-vertical"?.68:.58,.045,.10,[.24,.27,.31]);
 const pts=magic?[[0,.12],[.12,0],[-.10,-.10],[.10,-.13]]:[[-.10,.17],[.10,.17],[-.10,-.05],[.10,-.05]];
 for(let i=0;i<cameraCount;i++){const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.074*cameraScale);}
 disc(v,cx+.19,cy+.18,rearZ-.035,.03,[.82,.83,.76]);
}else if(isHuawei){
 const layout=profile?.cameraLayout,cx=-w*.27,cy=cameraY,ring=layout==="huawei-mate-ring"||layout==="huawei-pura-triangle";
 if(ring){disc(v,cx,cy,rearZ-.008,.30*cameraBumpScale,[.18,.20,.23]);disc(v,cx,cy,rearZ-.018,.26*cameraBumpScale,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,layout==="huawei-p40-pill"?.32:.39,layout==="huawei-p30-vertical"?.72:.58,.045,.09,[.22,.25,.29]);
 const pts=layout==="huawei-pura-triangle"?[[0,.13],[.13,-.09],[-.13,-.09]]:ring?[[0,.13],[.13,0],[0,-.13],[-.13,0]]:[[0,.22],[0,.05],[0,-.12],[0,-.27]];
 for(let i=0;i<cameraCount;i++){const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.078*cameraScale);}
 disc(v,cx+.20,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isOppo){
 const layout=profile?.cameraLayout,cx=-w*.27,cy=cameraY,find=layout==="oppo-find-ceramic"||layout==="oppo-find-round";
 if(layout==="oppo-find-round"){disc(v,cx,cy,rearZ-.008,.29*cameraBumpScale,[.18,.20,.23]);disc(v,cx,cy,rearZ-.018,.25*cameraBumpScale,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,find?.55:.39,layout==="oppo-reno-vertical"?.70:find?.62:.54,.05,.11,find?[.20,.22,.25]:[.25,.27,.30]);
 for(let i=0;i<cameraCount;i++){const x=cx+(i%2)*.16-.08,y=cy+.18-Math.floor(i/2)*.20;lens(x,y,.078*cameraScale);}
 disc(v,cx+.17,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isVivo){
 const layout=profile?.cameraLayout,flagship=layout==="vivo-x-round",cx=-w*.27,cy=cameraY;
 if(flagship){disc(v,cx,cy,rearZ-.008,.28*cameraBumpScale,[.18,.20,.23]);disc(v,cx,cy,rearZ-.018,.24*cameraBumpScale,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,.40,layout==="vivo-v-vertical"?.68:.55,.045,.10,[.23,.25,.28]);
 const pts=flagship?[[0,.12],[.12,0],[-.10,-.10],[.10,-.13]]:[[0,.18],[0,0],[0,-.18]];
 for(let i=0;i<cameraCount;i++){const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.078*cameraScale);}
 disc(v,cx+.20,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isAsus){
 const layout=profile?.cameraLayout,rog=layout==="asus-rog-horizontal";
 roundedBox(v,-w*.27,cameraY,rearZ-.005,rog?.66:layout==="asus-zenfone-corner"?.35:.43,rog?.34:layout==="asus-zenfone-corner"?.38:.52,.045,.09,[.20,.22,.25]);
 for(let i=0;i<cameraCount;i++)lens(rog?-w*.43+i*.19:-w*.37+(i%2)*.16,cameraY+(rog?0:.14-Math.floor(i/2)*.18),.078*cameraScale);
 if(rog)roundedBox(v,w*.16,-h*.12,rearZ-.01,.34,.28,.012,.05,[.22,.24,.27]);
}else if(isRealme){
 const realmeLayout=profile?.cameraLayout==="realme-c-series-dual";
 roundedBox(v,-w*.28,cameraY,rearZ-.005,(realmeLayout?.43:.40)*cameraBumpScale,.56*cameraBumpScale,.045,.10,[.22,.24,.27]);
 for(let i=0;i<cameraCount;i++)lens(-w*.37+(i%2)*.17,cameraY+.17-Math.floor(i/2)*.19,.082*cameraScale);
 disc(v,-w*.08,cameraY+.17,rearZ-.035,.03,[.82,.83,.76]);
}else if(isTecno){
 const tecnoLayout=profile?.cameraLayout==="tecno-spark-rect";
 roundedBox(v,-w*.28,cameraY,rearZ-.005,(tecnoLayout?.43:.40)*cameraBumpScale,.50*cameraBumpScale,.045,.10,[.24,.26,.29]);
 for(let i=0;i<cameraCount;i++)lens(-w*.35+(i%2)*.16,cameraY+.12-Math.floor(i/2)*.20,.082*cameraScale);
 disc(v,-w*.08,cameraY+.14,rearZ-.035,.03,[.82,.83,.76]);
}else if(isSony){
 const sonyLayout=profile?.cameraLayout==="sony-vertical-triple";
 roundedBox(v,-w*.30,cameraY,rearZ-.005,sonyLayout?.26:.29,.80,.035,.08,[.20,.23,.27]);
 for(let i=0;i<cameraCount;i++)lens(-w*.30,cameraY+.30-i*.28,.078*cameraScale);
 disc(v,-w*.08,cameraY+.34,rearZ-.035,.03,[.82,.83,.76]);
}else if(isOnePlus){
 const onePlusLayout=profile?.cameraLayout==="oneplus-hasselblad-circle"||profile?.cameraLayout==="oneplus-circle",cx=-w*.28,cy=cameraY;
 disc(v,cx,cy,rearZ-.008,(onePlusLayout?.255:.24)*cameraBumpScale,[.22,.24,.27]);disc(v,cx,cy,rearZ-.018,(onePlusLayout?.22:.20)*cameraBumpScale,[.32,.34,.37]);
 const pts=cameraCount===1?[[0,0]]:cameraCount===2?[[-.08,.08],[.08,-.08]]:cameraCount===3?[[-.09,.09],[.09,.09],[0,-.10]]:[[-.10,.10],[.10,.10],[-.10,-.10],[.10,-.10]];
 for(const p of pts)lens(cx+p[0],cy+p[1],.082*cameraScale);
 disc(v,cx+.20,cy+.18,rearZ-.035,.03,[.82,.83,.76]);
}else if(isMotorola){
 const motoLayout=profile?.cameraLayout==="motorola-corner-island";
 roundedBox(v,-w*.29,cameraY,rearZ-.005,(motoLayout?.42:.40)*cameraBumpScale,.48*cameraBumpScale,.045,.12,[.24,.27,.30]);
 for(let i=0;i<cameraCount;i++)lens(-w*.37+(i%2)*.17,cameraY+.14-Math.floor(i/2)*.19,.085*cameraScale);
 disc(v,-w*.08,cameraY+.18,rearZ-.035,.03,[.82,.83,.76]);
}else{
 roundedBox(v,-w*.30,cameraY,rearZ-.004,.32,.52,.045,.08,[.24,.27,.31]);
 for(let i=0;i<cameraCount;i++)lens(-w*.30,cameraY+.22-i*.15,.085*cameraScale);
 disc(v,-w*.08,cameraY+.22,rearZ-.035,.03,[.82,.83,.76]);
}
const left=-w/2-.008,right=w/2+.008;
if(isAppleBrand){box(v,left,h*.25,0,.022,.28,.055,metal);box(v,left,h*.04,0,.022,.22,.055,metal);box(v,right,h*.20,0,.022,.38,.055,metal)}
else{box(v,left,h*.30,0,.022,.34,.055,metal);box(v,left,h*.06,0,.022,.26,.055,metal);box(v,right,h*.22,0,.022,.34,.055,metal)}
box(v,0,-h/2,t*.02,.25,.018,t*.76,metal);
for(let i=0;i<5;i++){disc(v,-.28+i*.14,-h*.49,t*.42,.012,[.025,.03,.04]);disc(v,.28-i*.14,-h*.49,t*.42,.012,[.025,.03,.04])}
if(isFold){box(v,0,0,-t*.02,.035,h*.92,t*.94,[.49,.52,.57]);box(v,0,0,t*.10,.012,h*.90,.014,[.20,.23,.27]);roundedBox(v,w*.49,0,0,.045,h*.91,t*.82,.018,[.53,.56,.61])}
if(wear){box(v,.12,.18,t*.64,.30,.012,.008,[.72,.74,.78],-.32);box(v,.18,.15,t*.64,.22,.009,.008,[.88,.90,.94],.28);box(v,-.22,-.25,-t*.67,.28,.009,.008,[.70,.72,.76],-.4)}
if(defects.includes("display")){box(v,-.12,.12,t*.68,.48,.009,.007,[.92,.94,.98],-.62);box(v,.03,-.02,t*.68,.34,.008,.007,[.92,.94,.98],.48)}
if(defects.includes("camera"))disc(v,-w*.30,h*.34,rearZ-.045,.11,[.85,.12,.10]);
if(defects.includes("charging"))box(v,0,-h*.50,t*.08,.17,.025,.02,[.85,.16,.12]);
if(defects.includes("audio")){disc(v,-.18,-h*.49,t*.48,.035,[.82,.18,.14]);disc(v,.18,-h*.49,t*.48,.035,[.82,.18,.14])}
if(defects.includes("buttons"))box(v,right,h*.12,0,.03,.20,.06,[.86,.20,.14]);
if(defects.includes("battery"))box(v,0,-.12,-t*.68,.42,.64,.018,[.78,.22,.13]);
if(defects.includes("wireless"))disc(v,.27,-.42,rearZ-.025,.065,[.9,.28,.12]);
if(defects.includes("sensors"))disc(v,.28,.20,rearZ-.025,.055,[.9,.28,.12]);
return new Float32Array(v)}
function mountFallback(canvas,id,key){
 let ctx=null;try{ctx=canvas.getContext("2d")}catch(e){}
 if(!ctx){canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">Графический осмотр недоступен на этом устройстве.</p>');return null}
 let angle=0,wear=false,scale=1;
 canvas.width=Math.max(280,canvas.clientWidth||320)*2;canvas.height=560;
 canvas.style.width="100%";canvas.style.height="280px";canvas.style.display="block";
 const rounded=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()};
 const draw=()=>{
  const w=canvas.width,h=canvas.height,name=String(id).toLowerCase(),back=Math.cos(angle)<-.25,side=Math.abs(Math.sin(angle))>.78;
  ctx.clearRect(0,0,w,h);ctx.fillStyle="#090e18";ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(1.05*scale,1.05*scale);
  if(/airpods|wh1000|headphone/.test(name)){
   if(/airpods/.test(name)){
    for(const x of [-92,92]){ctx.fillStyle="#d9dde4";rounded(x-34,-80,68,132,30);ctx.fillStyle="#aeb6c3";rounded(x-12,20,24,112,12);ctx.fillStyle="#313b4b";ctx.beginPath();ctx.ellipse(x,-75,18,24,0,0,Math.PI*2);ctx.fill()}
    ctx.fillStyle="#dfe4eb";rounded(-105,145,210,65,28);ctx.fillStyle="#9aa7b8";ctx.fillRect(-18,171,36,5);
   }else{
    ctx.strokeStyle="#202a38";ctx.lineWidth=28;ctx.beginPath();ctx.arc(0,-16,116,Math.PI,0);ctx.stroke();
    ctx.strokeStyle="#65758a";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,-16,116,Math.PI,0);ctx.stroke();
    for(const x of [-116,116]){ctx.fillStyle="#273446";rounded(x-42,-28,84,150,34);ctx.fillStyle="#111b2a";rounded(x-31,-16,62,126,28);ctx.fillStyle="#526176";ctx.beginPath();ctx.ellipse(x,43,23,39,0,0,Math.PI*2);ctx.fill()}
   }
  }else if(/powerbank/.test(name)){
   ctx.fillStyle="#29384a";rounded(-126,-190,252,380,34);ctx.strokeStyle="#718096";ctx.lineWidth=5;ctx.strokeRect(-120,-184,240,368);
   ctx.fillStyle="#111b29";rounded(-72,-148,144,42,12);ctx.fillStyle="#a8d7e8";ctx.font="bold 23px Arial";ctx.textAlign="center";ctx.fillText("100%",0,-120);
   for(let x=-42;x<=42;x+=28){ctx.fillStyle="#63c7a2";ctx.beginPath();ctx.arc(x,-70,5,0,Math.PI*2);ctx.fill()}
   ctx.fillStyle="#090e18";rounded(-38,157,76,15,6);ctx.fillStyle="#090e18";rounded(55,157,30,15,5);
   ctx.fillStyle="#8292a8";ctx.font="18px Arial";ctx.fillText("POWER BANK",0,110);
  }else if(/macbook/.test(name)){
   ctx.fillStyle="#7b8797";rounded(-160,-154,320,245,18);ctx.fillStyle="#111b2a";rounded(-146,-140,292,218,10);ctx.fillStyle="#283c54";rounded(-134,-128,268,194,5);
   ctx.fillStyle="#9aa8b8";ctx.beginPath();ctx.moveTo(-182,100);ctx.lineTo(182,100);ctx.lineTo(145,133);ctx.lineTo(-145,133);ctx.closePath();ctx.fill();ctx.fillStyle="#59677a";rounded(-42,105,84,5,3);
  }else if(/ipad|galaxy_tab/.test(name)){
   ctx.fillStyle="#303c4d";rounded(-130,-194,260,388,28);ctx.fillStyle="#080f1b";rounded(-116,-180,232,360,19);ctx.fillStyle="#1d3955";rounded(-105,-168,210,336,12);ctx.fillStyle="#8997a8";ctx.beginPath();ctx.arc(0,177,4,0,Math.PI*2);ctx.fill();
  }else{
   const wide=/watch/.test(name),bw=wide?130:190,bh=wide?150:360;
   ctx.fillStyle="#273446";rounded(-bw/2,-bh/2,bw,bh,wide?34:34);ctx.strokeStyle="#718096";ctx.lineWidth=5;ctx.stroke();
   if(back){ctx.fillStyle="#39485b";rounded(-bw/2+12,-bh/2+12,bw-24,bh-24,24);
    if(/iphone|pixel|galaxy|phone|zfold|custom_/.test(name)){ctx.fillStyle="#101827";rounded(-bw/2+22,-bh/2+22,Math.min(90,bw*.46),Math.min(112,bh*.32),16);for(let n=0;n<3;n++){ctx.fillStyle="#080e18";ctx.beginPath();ctx.arc(-bw/2+42+(n%2)*30,-bh/2+42+Math.floor(n/2)*30,11,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#8292a8";ctx.stroke()}}
   }else if(side){ctx.fillStyle="#a9b5c4";rounded(-bw/2+8,-bh/2+8,Math.max(9,bw*.10),bh-16,6)}
   else{ctx.fillStyle="#080f1b";rounded(-bw/2+9,-bh/2+9,bw-18,bh-18,24);ctx.fillStyle="#1d3955";rounded(-bw/2+17,-bh/2+48,bw-34,bh-96,14);ctx.fillStyle="#a7bed9";ctx.font="bold 18px Arial";ctx.textAlign="center";ctx.fillText("PEREPYK",0,5)}
  }
  if(wear){ctx.strokeStyle="#d5dce5";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-55,25);ctx.lineTo(25,45);ctx.stroke()}
  ctx.restore();ctx.fillStyle="#cbd5e1";ctx.font="20px Arial";ctx.textAlign="center";ctx.fillText("Режим совместимости · "+(side?"боковая грань":back?"задняя сторона":"передняя сторона"),w/2,h-30)
 };
 draw();
 const api={id:key||id,reset(){angle=0;wear=false;draw()},view(v){angle=v==="front"?0:v==="back"?Math.PI:Math.PI/2;draw()},toggleWear(){wear=!wear;draw();return wear}};
 viewers.add(api);bindPointerGestures(canvas,(dx)=>{angle+=dx*.018;draw()},delta=>{scale=Math.max(.72,Math.min(1.55,scale+delta*.002));draw()});return api
}
function mount(canvas,id,initialWear,key,defectList){if(!canvas||canvas.dataset.viewerReady)return;canvas.dataset.viewerReady="1";canvas.style.display="block";canvas.style.width="100%";canvas.style.maxWidth="100%";canvas.style.height="280px";canvas.style.touchAction="none";canvas.style.borderRadius="12px";canvas.style.background="#090e18";if(activeWebglContexts>=MAX_WEBGL_CONTEXTS){mountFallback(canvas,id,key);return}let gl;try{gl=canvas.getContext("webgl",{antialias:true,alpha:false,powerPreference:"high-performance"})}catch(e){}if(!gl){mountFallback(canvas,id,key);return}activeWebglContexts++;
const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
try{const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,VS));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));gl.useProgram(p);const buf=gl.createBuffer(),pos=gl.getAttribLocation(p,"aPos"),color=gl.getAttribLocation(p,"aColor"),normal=gl.getAttribLocation(p,"aNormal"),uni=gl.getUniformLocation(p,"uMVP");gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);gl.enableVertexAttribArray(normal);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,36,0);gl.vertexAttribPointer(color,3,gl.FLOAT,false,36,12);gl.vertexAttribPointer(normal,3,gl.FLOAT,false,36,24);
let rx=-.16,ry=.48,zoom=2.85,wear=!!initialWear,defects=String(defectList||"").split(",").filter(Boolean),drag=false,lx=0,ly=0,data,frame=0,visible=typeof IntersectionObserver==="undefined",pageVisible=!document.hidden,observer=null,mutationObserver=null,resizeObserver=null,api=null,cleaned=false;
function upload(){data=litGeometry(build(id,wear,defects));gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)}
function cleanup(){if(cleaned)return;cleaned=true;if(frame){cancelAnimationFrame(frame);frame=0}if(observer)observer.disconnect();if(mutationObserver)mutationObserver.disconnect();if(resizeObserver)resizeObserver.disconnect();else window.removeEventListener("resize",schedule);document.removeEventListener("visibilitychange",onVisibility);viewers.delete(api);activeWebglContexts=Math.max(0,activeWebglContexts-1);gl.deleteBuffer(buf);gl.deleteProgram(p)}
function schedule(){if(!cleaned&&!frame&&visible&&pageVisible)frame=requestAnimationFrame(draw)}
function onVisibility(){pageVisible=!document.hidden;if(pageVisible)schedule();else if(frame){cancelAnimationFrame(frame);frame=0}}
function draw(){frame=0;if(!canvas.isConnected){cleanup();return}if(!visible||!pageVisible)return;const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),d=Math.min(window.devicePixelRatio||1,2);if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d)}gl.viewport(0,0,canvas.width,canvas.height);gl.enable(gl.DEPTH_TEST);gl.clearColor(.035,.055,.085,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const m=mul(proj(.72,w/h,.1,20),mul(trans(-zoom),rot(rx,ry)));gl.uniformMatrix4fv(uni,false,m);gl.drawArrays(gl.TRIANGLES,0,data.length/9)}
if(typeof IntersectionObserver!=="undefined"){observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.target===canvas){visible=e.isIntersecting;if(visible)schedule();else if(frame){cancelAnimationFrame(frame);frame=0}}});observer.observe(canvas)}
document.addEventListener("visibilitychange",onVisibility);
if(typeof ResizeObserver!=="undefined"){resizeObserver=new ResizeObserver(()=>schedule());resizeObserver.observe(canvas)}else window.addEventListener("resize",schedule);
upload();bindPointerGestures(canvas,(dx,dy)=>{ry+=dx*.009;rx=Math.max(-1.42,Math.min(1.42,rx+dy*.009));schedule()},delta=>{zoom=Math.max(2.05,Math.min(4.8,zoom+delta*.004));schedule()});
api={id:key||id,reset(){rx=-.16;ry=.48;zoom=2.85;wear=false;upload();schedule()},view(v){if(v==="front"){rx=0;ry=0}else if(v==="back"){rx=0;ry=Math.PI}else if(v==="side"){rx=0;ry=Math.PI/2}schedule()},toggleWear(){wear=!wear;upload();schedule();return wear}};viewers.add(api);if(typeof MutationObserver!=="undefined"&&document.documentElement){mutationObserver=new MutationObserver(()=>{if(!canvas.isConnected)cleanup()});mutationObserver.observe(document.documentElement,{childList:true,subtree:true})}schedule();return api
}catch(err){activeWebglContexts=Math.max(0,activeWebglContexts-1);canvas.dataset.viewerReady="";canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">Не удалось запустить 3D-осмотр: '+String(err.message||err)+'</p>')}}
function each(id,fn){for(const v of viewers)if(v.id===id)fn(v)}
function reset(id){each(id,v=>v.reset())}
function setView(id,view){each(id,v=>v.view(view))}
function toggleWear(id){let result=false;each(id,v=>{result=v.toggleWear()});return result}
window.Perepyk3D={mount,reset,setView,toggleWear};
})()}else if(isXiaomi){
 const layout=profile?.cameraLayout,cx=-w*.29,cy=cameraY;
 if(layout==="xiaomi-ultra-round"){
  const radius=.30;
  disc(v,cx,cy,rearZ-.008,radius*cameraBumpScale,[.22,.24,.27]);disc(v,cx,cy,rearZ-.018,radius*.84*cameraBumpScale,[.32,.34,.37]);
  const pts=cameraCount>=4?[[0,.13],[.13,0],[0,-.13],[-.13,0]]:[[-.09,.09],[.09,.09],[0,-.09]];
  for(let i=0;i<Math.min(cameraCount,pts.length);i++)lens(cx+pts[i][0],cy+pts[i][1],.078*cameraScale);
  disc(v,cx+.18,cy+.18,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="xiaomi-17-square"||layout==="xiaomi-flagship-square"){
  roundedBox(v,cx,cy,rearZ-.005,.48*cameraBumpScale,.52*cameraBumpScale,.05,.11,[.22,.24,.28]);
  for(let i=0;i<cameraCount;i++)lens(cx+(i%2)*.17-.085,cy+.16-Math.floor(i/2)*.19,.078*cameraScale);
  disc(v,cx+.18,cy+.18,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="poco-wide-island"){
  roundedBox(v,-w*.13,cy,rearZ-.005,w*.65,.56,.05,.10,[.16,.19,.23]);
  for(let i=0;i<cameraCount;i++)lens(-w*.34+(i%2)*.22,cy+.15-Math.floor(i/2)*.22,.078*cameraScale);
  disc(v,w*.10,cy+.16,rearZ-.035,.032,[.82,.83,.76]);
 }else if(layout==="redmi-poco-rect"){
  roundedBox(v,cx,cy,rearZ-.005,.43,.60,.045,.10,[.23,.25,.29]);
  for(let i=0;i<cameraCount;i++)lens(cx+(i%2)*.16-.08,cy+.20-Math.floor(i/2)*.19,.078*cameraScale);
  disc(v,cx+.17,cy+.20,rearZ-.035,.032,[.82,.83,.76]);
 }else{
  roundedBox(v,cx,cy,rearZ-.005,.45,.50,.045,.10,[.23,.25,.29]);
  for(let i=0;i<cameraCount;i++)lens(cx+(i%2)*.16-.08,cy+.16-Math.floor(i/2)*.19,.078*cameraScale);
  disc(v,cx+.17,cy+.18,rearZ-.035,.032,[.82,.83,.76]);
 }
}else if(isHonor){
 const magic=/magic/.test(nonPhone),cx=-w*.26,cy=cameraY;
 if(magic){disc(v,cx,cy,rearZ-.008,.275,[.19,.21,.24]);disc(v,cx,cy,rearZ-.018,.235,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,.43,.58,.045,.10,[.24,.27,.31]);
 for(let i=0;i<cameraCount;i++){const pts=magic?[[0,.12],[.12,0],[-.10,-.10],[.10,-.13]]:[[-.10,.17],[.10,.17],[-.10,-.05],[.10,-.05]];const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.074*cameraScale);}
 disc(v,cx+.19,cy+.18,rearZ-.035,.03,[.82,.83,.76]);
}else if(isHuawei){
 const ring=/mate 40|pura 80/.test(nonPhone),cx=-w*.27,cy=cameraY;
 if(ring){disc(v,cx,cy,rearZ-.008,.29,[.18,.20,.23]);disc(v,cx,cy,rearZ-.018,.25,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,.39,.66,.045,.09,[.22,.25,.29]);
 for(let i=0;i<cameraCount;i++){const pts=ring?[[0,.13],[.13,0],[0,-.13],[-.13,0]]:[[0,.22],[0,.05],[0,-.12],[0,-.27]];const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.078*cameraScale);}
 disc(v,cx+.20,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isOppo){
 const find=/find x/.test(nonPhone),cx=-w*.27,cy=cameraY;
 roundedBox(v,cx,cy,rearZ-.005,find?.54:.39,find?.63:.54,.05,.11,find?[.20,.22,.25]:[.25,.27,.30]);
 for(let i=0;i<cameraCount;i++){const x=cx+(i%2)*.16-.08,y=cy+.18-Math.floor(i/2)*.20;lens(x,y,.078*cameraScale);}
 disc(v,cx+.17,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isVivo){
 const flagship=/x\d{2,3}/.test(nonPhone),cx=-w*.27,cy=cameraY;
 if(flagship){disc(v,cx,cy,rearZ-.008,.28,[.18,.20,.23]);disc(v,cx,cy,rearZ-.018,.24,[.32,.34,.37]);}
 else roundedBox(v,cx,cy,rearZ-.005,.40,.55,.045,.10,[.23,.25,.28]);
 for(let i=0;i<cameraCount;i++){const pts=flagship?[[0,.12],[.12,0],[-.10,-.10],[.10,-.13]]:[[0,.18],[0,0],[0,-.18]];const p=pts[i%pts.length];lens(cx+p[0],cy+p[1],.078*cameraScale);}
 disc(v,cx+.20,cy+.19,rearZ-.035,.03,[.82,.83,.76]);
}else if(isAsus){
 roundedBox(v,-w*.27,cameraY,rearZ-.005,.58,.40,.045,.09,[.20,.22,.25]);
 for(let i=0;i<cameraCount;i++)lens(-w*.43+i*.17,cameraY,.078*cameraScale);
 roundedBox(v,w*.16,-h*.12,rearZ-.01,.34,.28,.012,.05,[.22,.24,.27]);
}else if(isRealme){
 roundedBox(v,-w*.28,cameraY,rearZ-.005,.43,.56,.045,.10,[.22,.24,.27]);
 for(let i=0;i<cameraCount;i++)lens(-w*.37+(i%2)*.17,cameraY+.17-Math.floor(i/2)*.19,.082*cameraScale);
 disc(v,-w*.08,cameraY+.17,rearZ-.035,.03,[.82,.83,.76]);
}else if(isTecno){
 roundedBox(v,-w*.28,cameraY,rearZ-.005,.43,.50,.045,.10,[.24,.26,.29]);
 for(let i=0;i<cameraCount;i++)lens(-w*.35+(i%2)*.16,cameraY+.12-Math.floor(i/2)*.20,.082*cameraScale);
 disc(v,-w*.08,cameraY+.14,rearZ-.035,.03,[.82,.83,.76]);
}else if(isSony){
 for(let i=0;i<cameraCount;i++)lens(-w*.30,cameraY+.36-i*.25,.078*cameraScale);
 disc(v,-w*.08,cameraY+.36,rearZ-.035,.03,[.82,.83,.76]);
}else if(isNothing){
 const glyph=profile?.cameraLayout==="nothing-glyph-rings",pts=cameraCount===1?[[0,0]]:cameraCount===2?[[-.10,.10],[.10,.10]]:cameraCount===3?[[-.10,.10],[.10,.10],[-.10,-.10]]:[[-.10,.10],[.10,.10],[-.10,-.10],[.10,-.10]];
 for(const p of pts)lens(-w*.29+p[0],cameraY+p[1],.09*cameraScale);
 if(glyph)for(const y of [-h*.30,-h*.05,h*.34])box(v,w*.19,y,rearZ-.025,.018,.27,.012,[.72,.76,.80]);
 if(glyph)for(const x of [.05,.19,.33])box(v,w*x,h*.34,rearZ-.025,.10,.018,.012,[.72,.76,.80]);
 if(glyph)box(v,w*.19,-h*.30,rearZ-.025,.28,.018,.012,[.72,.76,.80]);
}else if(isOnePlus){
 const cx=-w*.28,cy=cameraY;
 disc(v,cx,cy,rearZ-.008,.255,[.22,.24,.27]);disc(v,cx,cy,rearZ-.018,.22,[.32,.34,.37]);
 const pts=cameraCount===1?[[0,0]]:cameraCount===2?[[-.08,.08],[.08,-.08]]:cameraCount===3?[[-.09,.09],[.09,.09],[0,-.10]]:[[-.10,.10],[.10,.10],[-.10,-.10],[.10,-.10]];
 for(const p of pts)lens(cx+p[0],cy+p[1],.082*cameraScale);
 disc(v,cx+.20,cy+.18,rearZ-.035,.03,[.82,.83,.76]);
}else if(isMotorola){
 roundedBox(v,-w*.29,cameraY,rearZ-.005,.40,.48,.045,.12,[.24,.27,.30]);
 for(let i=0;i<cameraCount;i++)lens(-w*.37+(i%2)*.17,cameraY+.14-Math.floor(i/2)*.19,.085*cameraScale);
 disc(v,-w*.08,cameraY+.18,rearZ-.035,.03,[.82,.83,.76]);
}else{
 roundedBox(v,-w*.30,cameraY,rearZ-.004,.32,.52,.045,.08,[.24,.27,.31]);
 for(let i=0;i<cameraCount;i++)lens(-w*.30,cameraY+.22-i*.15,.085*cameraScale);
 disc(v,-w*.08,cameraY+.22,rearZ-.035,.03,[.82,.83,.76]);
}
const left=-w/2-.008,right=w/2+.008;
if(isAppleBrand){box(v,left,h*.25,0,.022,.28,.055,metal);box(v,left,h*.04,0,.022,.22,.055,metal);box(v,right,h*.20,0,.022,.38,.055,metal)}
else{box(v,left,h*.30,0,.022,.34,.055,metal);box(v,left,h*.06,0,.022,.26,.055,metal);box(v,right,h*.22,0,.022,.34,.055,metal)}
box(v,0,-h/2,t*.02,.25,.018,t*.76,metal);
for(let i=0;i<5;i++){disc(v,-.28+i*.14,-h*.49,t*.42,.012,[.025,.03,.04]);disc(v,.28-i*.14,-h*.49,t*.42,.012,[.025,.03,.04])}
if(isFold){box(v,0,0,-t*.02,.035,h*.92,t*.94,[.49,.52,.57]);box(v,0,0,t*.10,.012,h*.90,.014,[.20,.23,.27]);roundedBox(v,w*.49,0,0,.045,h*.91,t*.82,.018,[.53,.56,.61])}
if(wear){box(v,.12,.18,t*.64,.30,.012,.008,[.72,.74,.78],-.32);box(v,.18,.15,t*.64,.22,.009,.008,[.88,.90,.94],.28);box(v,-.22,-.25,-t*.67,.28,.009,.008,[.70,.72,.76],-.4)}
if(defects.includes("display")){box(v,-.12,.12,t*.68,.48,.009,.007,[.92,.94,.98],-.62);box(v,.03,-.02,t*.68,.34,.008,.007,[.92,.94,.98],.48)}
if(defects.includes("camera"))disc(v,-w*.30,h*.34,rearZ-.045,.11,[.85,.12,.10]);
if(defects.includes("charging"))box(v,0,-h*.50,t*.08,.17,.025,.02,[.85,.16,.12]);
if(defects.includes("audio")){disc(v,-.18,-h*.49,t*.48,.035,[.82,.18,.14]);disc(v,.18,-h*.49,t*.48,.035,[.82,.18,.14])}
if(defects.includes("buttons"))box(v,right,h*.12,0,.03,.20,.06,[.86,.20,.14]);
if(defects.includes("battery"))box(v,0,-.12,-t*.68,.42,.64,.018,[.78,.22,.13]);
if(defects.includes("wireless"))disc(v,.27,-.42,rearZ-.025,.065,[.9,.28,.12]);
if(defects.includes("sensors"))disc(v,.28,.20,rearZ-.025,.055,[.9,.28,.12]);
return new Float32Array(v)}
function mountFallback(canvas,id,key){
 let ctx=null;try{ctx=canvas.getContext("2d")}catch(e){}
 if(!ctx){canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">Графический осмотр недоступен на этом устройстве.</p>');return null}
 let angle=0,wear=false,scale=1;
 canvas.width=Math.max(280,canvas.clientWidth||320)*2;canvas.height=560;
 canvas.style.width="100%";canvas.style.height="280px";canvas.style.display="block";
 const rounded=(x,y,w,h,r)=>{ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()};
 const draw=()=>{
  const w=canvas.width,h=canvas.height,name=String(id).toLowerCase(),back=Math.cos(angle)<-.25,side=Math.abs(Math.sin(angle))>.78;
  ctx.clearRect(0,0,w,h);ctx.fillStyle="#090e18";ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(1.05*scale,1.05*scale);
  if(/airpods|wh1000|headphone/.test(name)){
   if(/airpods/.test(name)){
    for(const x of [-92,92]){ctx.fillStyle="#d9dde4";rounded(x-34,-80,68,132,30);ctx.fillStyle="#aeb6c3";rounded(x-12,20,24,112,12);ctx.fillStyle="#313b4b";ctx.beginPath();ctx.ellipse(x,-75,18,24,0,0,Math.PI*2);ctx.fill()}
    ctx.fillStyle="#dfe4eb";rounded(-105,145,210,65,28);ctx.fillStyle="#9aa7b8";ctx.fillRect(-18,171,36,5);
   }else{
    ctx.strokeStyle="#202a38";ctx.lineWidth=28;ctx.beginPath();ctx.arc(0,-16,116,Math.PI,0);ctx.stroke();
    ctx.strokeStyle="#65758a";ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,-16,116,Math.PI,0);ctx.stroke();
    for(const x of [-116,116]){ctx.fillStyle="#273446";rounded(x-42,-28,84,150,34);ctx.fillStyle="#111b2a";rounded(x-31,-16,62,126,28);ctx.fillStyle="#526176";ctx.beginPath();ctx.ellipse(x,43,23,39,0,0,Math.PI*2);ctx.fill()}
   }
  }else if(/powerbank/.test(name)){
   ctx.fillStyle="#29384a";rounded(-126,-190,252,380,34);ctx.strokeStyle="#718096";ctx.lineWidth=5;ctx.strokeRect(-120,-184,240,368);
   ctx.fillStyle="#111b29";rounded(-72,-148,144,42,12);ctx.fillStyle="#a8d7e8";ctx.font="bold 23px Arial";ctx.textAlign="center";ctx.fillText("100%",0,-120);
   for(let x=-42;x<=42;x+=28){ctx.fillStyle="#63c7a2";ctx.beginPath();ctx.arc(x,-70,5,0,Math.PI*2);ctx.fill()}
   ctx.fillStyle="#090e18";rounded(-38,157,76,15,6);ctx.fillStyle="#090e18";rounded(55,157,30,15,5);
   ctx.fillStyle="#8292a8";ctx.font="18px Arial";ctx.fillText("POWER BANK",0,110);
  }else if(/macbook/.test(name)){
   ctx.fillStyle="#7b8797";rounded(-160,-154,320,245,18);ctx.fillStyle="#111b2a";rounded(-146,-140,292,218,10);ctx.fillStyle="#283c54";rounded(-134,-128,268,194,5);
   ctx.fillStyle="#9aa8b8";ctx.beginPath();ctx.moveTo(-182,100);ctx.lineTo(182,100);ctx.lineTo(145,133);ctx.lineTo(-145,133);ctx.closePath();ctx.fill();ctx.fillStyle="#59677a";rounded(-42,105,84,5,3);
  }else if(/ipad|galaxy_tab/.test(name)){
   ctx.fillStyle="#303c4d";rounded(-130,-194,260,388,28);ctx.fillStyle="#080f1b";rounded(-116,-180,232,360,19);ctx.fillStyle="#1d3955";rounded(-105,-168,210,336,12);ctx.fillStyle="#8997a8";ctx.beginPath();ctx.arc(0,177,4,0,Math.PI*2);ctx.fill();
  }else{
   const wide=/watch/.test(name),bw=wide?130:190,bh=wide?150:360;
   ctx.fillStyle="#273446";rounded(-bw/2,-bh/2,bw,bh,wide?34:34);ctx.strokeStyle="#718096";ctx.lineWidth=5;ctx.stroke();
   if(back){ctx.fillStyle="#39485b";rounded(-bw/2+12,-bh/2+12,bw-24,bh-24,24);
    if(/iphone|pixel|galaxy|phone|zfold|custom_/.test(name)){ctx.fillStyle="#101827";rounded(-bw/2+22,-bh/2+22,Math.min(90,bw*.46),Math.min(112,bh*.32),16);for(let n=0;n<3;n++){ctx.fillStyle="#080e18";ctx.beginPath();ctx.arc(-bw/2+42+(n%2)*30,-bh/2+42+Math.floor(n/2)*30,11,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#8292a8";ctx.stroke()}}
   }else if(side){ctx.fillStyle="#a9b5c4";rounded(-bw/2+8,-bh/2+8,Math.max(9,bw*.10),bh-16,6)}
   else{ctx.fillStyle="#080f1b";rounded(-bw/2+9,-bh/2+9,bw-18,bh-18,24);ctx.fillStyle="#1d3955";rounded(-bw/2+17,-bh/2+48,bw-34,bh-96,14);ctx.fillStyle="#a7bed9";ctx.font="bold 18px Arial";ctx.textAlign="center";ctx.fillText("PEREPYK",0,5)}
  }
  if(wear){ctx.strokeStyle="#d5dce5";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-55,25);ctx.lineTo(25,45);ctx.stroke()}
  ctx.restore();ctx.fillStyle="#cbd5e1";ctx.font="20px Arial";ctx.textAlign="center";ctx.fillText("Режим совместимости · "+(side?"боковая грань":back?"задняя сторона":"передняя сторона"),w/2,h-30)
 };
 draw();
 const api={id:key||id,reset(){angle=0;wear=false;draw()},view(v){angle=v==="front"?0:v==="back"?Math.PI:Math.PI/2;draw()},toggleWear(){wear=!wear;draw();return wear}};
 viewers.add(api);bindPointerGestures(canvas,(dx)=>{angle+=dx*.018;draw()},delta=>{scale=Math.max(.72,Math.min(1.55,scale+delta*.002));draw()});return api
}
function mount(canvas,id,initialWear,key,defectList){if(!canvas||canvas.dataset.viewerReady)return;canvas.dataset.viewerReady="1";canvas.style.display="block";canvas.style.width="100%";canvas.style.maxWidth="100%";canvas.style.height="280px";canvas.style.touchAction="none";canvas.style.borderRadius="12px";canvas.style.background="#090e18";if(activeWebglContexts>=MAX_WEBGL_CONTEXTS){mountFallback(canvas,id,key);return}let gl;try{gl=canvas.getContext("webgl",{antialias:true,alpha:false,powerPreference:"high-performance"})}catch(e){}if(!gl){mountFallback(canvas,id,key);return}activeWebglContexts++;
const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
try{const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,VS));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));gl.useProgram(p);const buf=gl.createBuffer(),pos=gl.getAttribLocation(p,"aPos"),color=gl.getAttribLocation(p,"aColor"),normal=gl.getAttribLocation(p,"aNormal"),uni=gl.getUniformLocation(p,"uMVP");gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);gl.enableVertexAttribArray(normal);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,36,0);gl.vertexAttribPointer(color,3,gl.FLOAT,false,36,12);gl.vertexAttribPointer(normal,3,gl.FLOAT,false,36,24);
let rx=-.16,ry=.48,zoom=2.85,wear=!!initialWear,defects=String(defectList||"").split(",").filter(Boolean),drag=false,lx=0,ly=0,data,frame=0,visible=typeof IntersectionObserver==="undefined",pageVisible=!document.hidden,observer=null,mutationObserver=null,resizeObserver=null,api=null,cleaned=false;
function upload(){data=litGeometry(build(id,wear,defects));gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)}
function cleanup(){if(cleaned)return;cleaned=true;if(frame){cancelAnimationFrame(frame);frame=0}if(observer)observer.disconnect();if(mutationObserver)mutationObserver.disconnect();if(resizeObserver)resizeObserver.disconnect();else window.removeEventListener("resize",schedule);document.removeEventListener("visibilitychange",onVisibility);viewers.delete(api);activeWebglContexts=Math.max(0,activeWebglContexts-1);gl.deleteBuffer(buf);gl.deleteProgram(p)}
function schedule(){if(!cleaned&&!frame&&visible&&pageVisible)frame=requestAnimationFrame(draw)}
function onVisibility(){pageVisible=!document.hidden;if(pageVisible)schedule();else if(frame){cancelAnimationFrame(frame);frame=0}}
function draw(){frame=0;if(!canvas.isConnected){cleanup();return}if(!visible||!pageVisible)return;const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),d=Math.min(window.devicePixelRatio||1,2);if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d)}gl.viewport(0,0,canvas.width,canvas.height);gl.enable(gl.DEPTH_TEST);gl.clearColor(.035,.055,.085,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const m=mul(proj(.72,w/h,.1,20),mul(trans(-zoom),rot(rx,ry)));gl.uniformMatrix4fv(uni,false,m);gl.drawArrays(gl.TRIANGLES,0,data.length/9)}
if(typeof IntersectionObserver!=="undefined"){observer=new IntersectionObserver(entries=>{for(const e of entries)if(e.target===canvas){visible=e.isIntersecting;if(visible)schedule();else if(frame){cancelAnimationFrame(frame);frame=0}}});observer.observe(canvas)}
document.addEventListener("visibilitychange",onVisibility);
if(typeof ResizeObserver!=="undefined"){resizeObserver=new ResizeObserver(()=>schedule());resizeObserver.observe(canvas)}else window.addEventListener("resize",schedule);
upload();bindPointerGestures(canvas,(dx,dy)=>{ry+=dx*.009;rx=Math.max(-1.42,Math.min(1.42,rx+dy*.009));schedule()},delta=>{zoom=Math.max(2.05,Math.min(4.8,zoom+delta*.004));schedule()});
api={id:key||id,reset(){rx=-.16;ry=.48;zoom=2.85;wear=false;upload();schedule()},view(v){if(v==="front"){rx=0;ry=0}else if(v==="back"){rx=0;ry=Math.PI}else if(v==="side"){rx=0;ry=Math.PI/2}schedule()},toggleWear(){wear=!wear;upload();schedule();return wear}};viewers.add(api);if(typeof MutationObserver!=="undefined"&&document.documentElement){mutationObserver=new MutationObserver(()=>{if(!canvas.isConnected)cleanup()});mutationObserver.observe(document.documentElement,{childList:true,subtree:true})}schedule();return api
}catch(err){activeWebglContexts=Math.max(0,activeWebglContexts-1);canvas.dataset.viewerReady="";canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">Не удалось запустить 3D-осмотр: '+String(err.message||err)+'</p>')}}
function each(id,fn){for(const v of viewers)if(v.id===id)fn(v)}
function reset(id){each(id,v=>v.reset())}
function setView(id,view){each(id,v=>v.view(view))}
function toggleWear(id){let result=false;each(id,v=>{result=v.toggleWear()});return result}
window.Perepyk3D={mount,reset,setView,toggleWear};
})();