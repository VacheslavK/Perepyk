/* Perepyk offline WebGL phone inspection module */
(()=>{"use strict";
const viewers=new Set();
const VS="attribute vec3 aPos;attribute vec3 aColor;uniform mat4 uMVP;varying vec3 vColor;void main(){gl_Position=uMVP*vec4(aPos,1.0);vColor=aColor;}";
const FS="precision mediump float;varying vec3 vColor;void main(){gl_FragColor=vec4(vColor,1.0);}";
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o}
function proj(f,a,n,z){const t=1/Math.tan(f/2),o=new Float32Array(16);o[0]=t/a;o[5]=t;o[10]=(z+n)/(n-z);o[11]=-1;o[14]=2*z*n/(n-z);return o}
function rot(x,y){const sx=Math.sin(x),cx=Math.cos(x),sy=Math.sin(y),cy=Math.cos(y);return new Float32Array([cy,sx*sy,-cx*sy,0,0,cx,sx,0,sy,-sx*cy,cx*cy,0,0,0,0,1])}
function trans(z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,z,1])}
function box(v,cx,cy,cz,sx,sy,sz,col,angle){const x=sx/2,y=sy/2,z=sz/2,pts=[[-x,-y,z],[x,-y,z],[x,y,z],[-x,y,z],[-x,-y,-z],[x,-y,-z],[x,y,-z],[-x,y,-z]],faces=[[0,1,2,0,2,3],[5,4,7,5,7,6],[4,0,3,4,3,7],[1,5,6,1,6,2],[3,2,6,3,6,7],[4,5,1,4,1,0]],c=Math.cos(angle||0),s=Math.sin(angle||0);for(const face of faces)for(const k of face){const p=pts[k],xx=p[0]*c-p[1]*s,yy=p[0]*s+p[1]*c;v.push(cx+xx,cy+yy,cz+p[2],col[0],col[1],col[2])}}
function disc(v,x,y,z,r,col){const seg=20;for(let i=0;i<seg;i++){const a=i/seg*Math.PI*2,b=(i+1)/seg*Math.PI*2;v.push(x,y,z,col[0],col[1],col[2],x+Math.cos(b)*r,y+Math.sin(b)*r,z,col[0],col[1],col[2],x+Math.cos(a)*r,y+Math.sin(a)*r,z,col[0],col[1],col[2])}}
function build(id,wear){const v=[],isPixel=id.indexOf("pixel")>=0,isApple=id.indexOf("iphone")>=0,frame=isApple?[.48,.49,.53]:isPixel?[.38,.42,.46]:[.32,.36,.43],screen=isPixel?[.10,.16,.24]:isApple?[.07,.09,.13]:[.06,.11,.19];
box(v,0,0,0,.94,1.9,.11,frame);box(v,0,0,.058,.89,1.85,.012,[.018,.023,.034]);box(v,0,0,.066,.84,1.75,.008,screen);
box(v,0,.845,.074,isApple?.19:.14,.025,.009,[.008,.012,.019]);box(v,0,-.83,.074,.16,.018,.008,[.012,.016,.024]);
box(v,-.478,.34,0,.018,.31,.045,[.58,.61,.66]);box(v,-.478,.04,0,.018,.24,.045,[.58,.61,.66]);box(v,.478,.28,0,.018,.38,.045,[.58,.61,.66]);box(v,.478,-.28,0,.018,.2,.045,[.58,.61,.66]);
box(v,0,-.955,0,.24,.012,.045,[.58,.61,.66]);box(v,-.18,-.955,0,.035,.012,.045,[.58,.61,.66]);box(v,.18,-.955,0,.035,.012,.045,[.58,.61,.66]);
box(v,0,0,-.058,.89,1.85,.012,[.10,.12,.15]);
if(isPixel){box(v,0,.67,-.071,.76,.29,.025,[.17,.20,.24]);for(const x of [-.24,0,.24]){disc(v,x,.68,-.088,.095,[.025,.04,.06]);disc(v,x,.68,-.092,.062,[.015,.08,.13])}}
else if(isApple){box(v,-.27,.66,-.071,.39,.43,.025,[.16,.18,.22]);disc(v,-.36,.78,-.09,.095,[.035,.045,.06]);disc(v,-.36,.78,-.095,.062,[.012,.04,.08]);disc(v,-.18,.55,-.09,.095,[.035,.045,.06]);disc(v,-.18,.55,-.095,.062,[.012,.04,.08]);disc(v,-.18,.78,-.09,.035,[.8,.78,.62])}
else{box(v,-.30,.61,-.071,.22,.70,.025,[.15,.17,.21]);for(const y of [.85,.61,.37]){disc(v,-.30,y,-.09,.09,[.035,.045,.06]);disc(v,-.30,y,-.095,.058,[.012,.04,.08])}disc(v,-.30,.13,-.09,.035,[.8,.78,.62])}
if(wear){const scratch=[.48,.49,.52];box(v,.12,.18,-.071,.30,.012,.008,scratch,-.32);box(v,.18,.15,-.071,.22,.009,.008,scratch,.28);box(v,-.22,-.25,.075,.34,.009,.008,[.72,.76,.8],-.4);box(v,-.16,-.20,.078,.18,.008,.008,[.88,.9,.94],.65);box(v,-.05,-.27,.078,.15,.007,.008,[.88,.9,.94],-.7)}
return new Float32Array(v)}
function mount(canvas,id){if(!canvas||canvas.dataset.viewerReady)return;canvas.dataset.viewerReady="1";let gl;try{gl=canvas.getContext("webgl",{antialias:true,alpha:false})}catch(e){}if(!gl){canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">На устройстве недоступен WebGL для 3D-осмотра.</p>');return}
const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));return s};
try{const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,VS));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,FS));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));gl.useProgram(p);const buf=gl.createBuffer(),pos=gl.getAttribLocation(p,"aPos"),color=gl.getAttribLocation(p,"aColor"),uni=gl.getUniformLocation(p,"uMVP");gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(color);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(color,3,gl.FLOAT,false,24,12);
let rx=-.16,ry=.48,zoom=2.85,wear=false,drag=false,lx=0,ly=0,data,frame=0;
function upload(){data=build(id,wear);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)}
function draw(){if(!canvas.isConnected){cancelAnimationFrame(frame);return}const w=Math.max(1,canvas.clientWidth),h=Math.max(1,canvas.clientHeight),d=Math.min(window.devicePixelRatio||1,2);if(canvas.width!==Math.floor(w*d)||canvas.height!==Math.floor(h*d)){canvas.width=Math.floor(w*d);canvas.height=Math.floor(h*d)}gl.viewport(0,0,canvas.width,canvas.height);gl.enable(gl.DEPTH_TEST);gl.clearColor(.035,.055,.085,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const m=mul(proj(.72,w/h,.1,20),mul(trans(-zoom),rot(rx,ry)));gl.uniformMatrix4fv(uni,false,m);gl.drawArrays(gl.TRIANGLES,0,data.length/6);frame=requestAnimationFrame(draw)}
upload();canvas.addEventListener("pointerdown",e=>{drag=true;lx=e.clientX;ly=e.clientY;canvas.setPointerCapture(e.pointerId)});canvas.addEventListener("pointermove",e=>{if(!drag)return;ry+=(e.clientX-lx)*.009;rx=Math.max(-1.42,Math.min(1.42,rx+(e.clientY-ly)*.009));lx=e.clientX;ly=e.clientY});["pointerup","pointercancel","lostpointercapture"].forEach(t=>canvas.addEventListener(t,()=>drag=false));canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=Math.max(2.05,Math.min(4.8,zoom+e.deltaY*.003))},{passive:false});
let pinch=0;canvas.addEventListener("touchstart",e=>{if(e.touches.length===2)pinch=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY)},{passive:true});canvas.addEventListener("touchmove",e=>{if(e.touches.length===2&&pinch){const n=Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);zoom=Math.max(2.05,Math.min(4.8,zoom+(pinch-n)*.008));pinch=n}},{passive:true});canvas.addEventListener("touchend",()=>pinch=0,{passive:true});
const api={id,reset(){rx=-.16;ry=.48;zoom=2.85;wear=false;upload()},view(v){if(v==="front"){rx=0;ry=0}else if(v==="back"){rx=0;ry=Math.PI}else if(v==="side"){rx=0;ry=Math.PI/2}},toggleWear(){wear=!wear;upload();return wear}};viewers.add(api);draw();return api
}catch(err){canvas.dataset.viewerReady="";canvas.insertAdjacentHTML("afterend",'<p class="biz-muted">Не удалось запустить 3D-осмотр: '+String(err.message||err)+'</p>')}}
function each(id,fn){for(const v of viewers)if(v.id===id)fn(v)}
function reset(id){each(id,v=>v.reset())}
function setView(id,view){each(id,v=>v.view(view))}
function toggleWear(id){let result=false;each(id,v=>{result=v.toggleWear()});return result}
window.Perepyk3D={mount,reset,setView,toggleWear};
})();