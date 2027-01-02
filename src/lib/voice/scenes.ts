// Dibujos clínicos como SVG. Cada función recibe los hallazgos en orden y
// devuelve el marcado; solo incluye números y textos fijos, y el texto que
// escribe una persona pasa siempre por esc().
import { bodyFacts } from "./body";
import { type Finding, type Surface, SCALES, SCALE_LABELS, signed, title } from "./parser";

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
interface Spot { n: number; x: number; y: number; r: number; k: number }
interface ToothState { f: Partial<Record<Surface, { c: string; p?: boolean }>>; c?: string; p?: boolean; txt: string }
type Mouth = Record<number, ToothState>;
const RED='#e4483f',BLU='#3f9fe0';
/* Boca */
const W=(n: number)=>[0,30,25,28,29,29,40,38,35][n%10],H=(n: number)=>[0,24,22,27,33,33,40,38,34][n%10];
function place(q1: number,q2: number,cx: number,cy: number,rx_: number,ry: number,dir: number): Spot[] { // reparte los dientes sobre media elipse por longitud de arco
  const list=[...[8,7,6,5,4,3,2,1].map(i=>q1*10+i),...[1,2,3,4,5,6,7,8].map(i=>q2*10+i)],P: {x:number;y:number;L:number}[]=[],N=600;let L=0;
  for(let i=0;i<=N;i++){const t=Math.PI*(1-i/N),x=cx+rx_*Math.cos(t),y=cy-dir*ry*Math.sin(t);if(i)L+=Math.hypot(x-P[i-1].x,y-P[i-1].y);P.push({x,y,L})}
  const tot=list.reduce((a,n)=>a+W(n),0),k=L/tot;let acc=0;
  return list.map(n=>{const mid=(acc+W(n)/2)*k;acc+=W(n);const i=Math.max(1,P.findIndex(p=>p.L>=mid)),a=P[Math.max(0,i-4)],b=P[Math.min(N,i+4)];return{n,x:P[i].x,y:P[i].y,r:Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI,k}});
}
const UP=place(1,2,300,262,196,196,1),LO=place(4,3,300,392,186,186,-1);
function tooth(p: Spot,dir: number,m: Mouth,sel: number|null){
  const n=p.n,w=W(n)*p.k*.95,h=H(n)*1.28,a=w/2,b=h/2,f: ToothState=m[n]||{f:{},txt:''},i=n%10,left=n<20||n>40;
  const o=-b*dir,cs=.44,A=a*cs,B=b*cs*dir; // y local hacia fuera = o
  const pts: Record<string, number[][]> = {V:[[-a,o],[a,o],[A,-B],[-A,-B]],L:[[-a,-o],[a,-o],[A,B],[-A,B]],W:[[-a,o],[-a,-o],[-A,B],[-A,-B]],E:[[a,o],[a,-o],[A,B],[A,-B]],O:[[-A,-B],[A,-B],[A,B],[-A,B]]};
  const key: Record<string, Surface> = {V:'V',L:'L',O:'O',W:left?'D':'M',E:left?'M':'D'};
  if(f.c==='ausente')return`<g class="t" data-n="${n}" tabindex="0" role="button" aria-label="Diente ${n}, ausente" transform="translate(${p.x} ${p.y}) rotate(${p.r})"><rect class="edge" x="${-a}" y="${-b}" width="${w}" height="${h}" rx="10" fill="#7d3440" stroke="#f3b9b9" stroke-dasharray="4 4" stroke-width="1.5"/></g>`;
  const col=f.c==='corona'?'#e9c46a':'#fbfaf3',r=i>3?a*.42:a*.62,pc=f.p?' class="pend"':'';
  const face=Object.entries(pts).map(([k,v])=>{const e=f.f?.[key[k]];return e?`<polygon points="${v.map(z=>z.join()).join(' ')}" fill="${e.c==='caries'||e.c==='fractura'?RED:e.c==='amalgama'?'#7d8b95':BLU}"${e.p?' class="pend"':''}/>`:''}).join('');
  const fis=i>5?`<path d="M${-A} 0H${A}M0 ${-b*.4}V${b*.4}M${-A*.9} ${-b*.35}L${-A*.3} 0M${A*.9} ${b*.35}L${A*.3} 0" />`:i>3?`<path d="M${-A} 0H${A}"/>`:`<path d="M${-a*.6} ${o*.15}H${a*.6}"/>`;
  const g=({endodoncia:`<circle r="${a*.3}" fill="${BLU}"/><path d="M0 0V${-o*.95}" stroke="${BLU}" stroke-width="5"/>`,implante:`<circle r="${a*.55}" fill="#9fb3c0" stroke="#4c6272" stroke-width="2"/><path d="M${-a*.3} 0H${a*.3}M0 ${-a*.3}V${a*.3}" stroke="#33485a" stroke-width="3"/>`,fractura:`<path d="M${-a*.8} ${-b*.6}L${-a*.1} ${-b*.1}L${a*.1} ${b*.2}L${a*.8} ${b*.6}" stroke="${RED}" stroke-width="4" fill="none"/>`,'extracción':`<path d="M${-a*.8} ${-b*.8}L${a*.8} ${b*.8}M${a*.8} ${-b*.8}L${-a*.8} ${b*.8}" stroke="${RED}" stroke-width="5"/>`,otro:`<circle r="${a*.36}" fill="#34b8a0"/>`,bracket:`<rect x="${-a*.4}" y="${-a*.4}" width="${a*.8}" height="${a*.8}" rx="3" fill="#9fb3c0" stroke="#33485a" stroke-width="2"/><path d="M${-a*.75} 0H${a*.75}" stroke="#33485a" stroke-width="3"/>`,'bracket caído':`<rect x="${-a*.4}" y="${-a*.4}" width="${a*.8}" height="${a*.8}" rx="3" fill="none" stroke="${RED}" stroke-dasharray="4 3" stroke-width="3"/>`,banda:`<rect x="${-a*.8}" y="${-b*.5}" width="${a*1.6}" height="${b}" rx="6" fill="none" stroke="#5f7685" stroke-width="5"/>`} as Record<string,string>)[f.c||'']||'';
  const whole=['caries','resina','amalgama','sellante'].includes(f.c||'')?`<circle r="${a*.42}" fill="${f.c==='caries'?RED:f.c==='amalgama'?'#7d8b95':BLU}"/>`:'';
  return`<g class="t" data-n="${n}" tabindex="0" role="button" aria-label="Diente ${n}${f.txt?', '+esc(f.txt):''}" transform="translate(${p.x} ${p.y}) rotate(${p.r})"><clipPath id="c${n}"><rect x="${-a}" y="${-b}" width="${w}" height="${h}" rx="${r}"/></clipPath><rect x="${-a+1}" y="${-b+3}" width="${w}" height="${h}" rx="${r}" fill="#5c1f2b" opacity=".5"/><g clip-path="url(#c${n})"><rect x="${-a}" y="${-b}" width="${w}" height="${h}" fill="${col}"/><rect x="${-a}" y="${dir>0?b*.35:-b}" width="${w}" height="${b*.65}" fill="#dcd6c4" opacity=".55"/>${face}</g><g fill="none" stroke="#a89f88" stroke-width="1.6" stroke-linecap="round">${fis}</g><g${pc}>${whole}${g}</g><rect class="edge" x="${-a}" y="${-b}" width="${w}" height="${h}" rx="${r}" fill="none" stroke="${sel===n?'#34b8a0':'#b9ae95'}" stroke-width="${sel===n?4:1.2}"/></g>`;
}
function teethMap(ev: Finding[]): Mouth {
  const m: Mouth = {};
  for (const e of ev) {
    if (e.k !== 'tooth') continue;
    const n = Number(e.n);
    if (e.c === 'sano') { m[n] = { f: {}, txt: 'sano' }; continue; }
    const t = m[n] || (m[n] = { f: {}, txt: '' });
    if (e.s?.length) e.s.forEach((q) => { t.f[q] = { c: e.c!, p: e.pend }; }); else { t.c = e.c; t.p = e.pend; }
    t.txt = [t.txt, e.c === 'otro' ? e.x : title(e).split(': ')[1]].filter(Boolean).join(', ');
  }
  return m;
}
/** Resumen en palabras de un diente, para el mensaje y el lector de pantalla. */
export const toothSummary = (ev: Finding[], n: number) => teethMap(ev)[n]?.txt || 'sin hallazgos';
function lab(p: Spot,dir: number,sel: number|null){const a=(p.r-90)*Math.PI/180,d=dir*38;return`<text x="${p.x+Math.cos(a)*d}" y="${p.y+Math.sin(a)*d+6}" text-anchor="middle" font-size="17" fill="${sel===p.n?'#5fe0c8':'#ffe3e0'}" font-weight="${sel===p.n?700:500}">${p.n}</text>`}
export function mouth(ev: Finding[],open: boolean,sel: number|null){
  const m=teethMap(ev),dy=open?0:-96;
  return`<svg viewBox="0 0 600 660" role="group" aria-label="Boca abierta con 32 dientes en numeración FDI"><defs><radialGradient id="th" cy=".5"><stop offset="0" stop-color="#2a0710"/><stop offset="1" stop-color="#6d1f2f"/></radialGradient><linearGradient id="lip" x2="0" y2="1"><stop offset="0" stop-color="#d9707a"/><stop offset="1" stop-color="#b84e5d"/></linearGradient><linearGradient id="gum" x2="0" y2="1"><stop offset="0" stop-color="#ee9a9c"/><stop offset="1" stop-color="#d9777f"/></linearGradient></defs>
  <g class="jaw" style="transform:scaleY(${open?1:.86});transform-origin:300px 0"><path d="M300 34C240-6 170 8 110 70C44 138 14 240 14 328C14 440 60 560 150 622C240 668 360 668 450 622C540 560 586 440 586 328C586 240 556 138 490 70C430 8 360-6 300 34Z" fill="url(#lip)"/><path d="M300 52C250 24 184 34 130 88C70 150 42 244 42 328C42 430 84 536 164 594C246 636 354 636 436 594C516 536 558 430 558 328C558 244 530 150 470 88C416 34 350 24 300 52Z" fill="url(#th)"/></g>
  <path d="M66 282C66 130 160 38 300 38S534 130 534 282C534 300 436 300 434 282C426 200 372 148 300 148S174 200 166 282C164 300 66 300 66 282Z" fill="url(#gum)"/><path d="M178 288C184 214 232 164 300 164S416 214 422 288C380 306 220 306 178 288Z" fill="#c9626f"/><path d="M300 176V290M262 190Q300 206 338 190M246 218Q300 236 354 218" stroke="#a94957" stroke-width="3" fill="none"/>
  ${UP.map(p=>tooth(p,1,m,sel)+lab(p,-1,sel).replace('ffe3e0','fff')).join('')}
  <g class="jaw" style="transform:translateY(${dy}px)"><path d="M76 372C76 520 166 610 300 610S524 520 524 372C524 354 428 354 426 372C418 452 368 502 300 502S182 452 174 372C172 354 76 354 76 372Z" fill="url(#gum)"/><path d="M188 380C190 340 240 322 300 322S410 340 412 380C414 450 366 492 300 492S186 450 188 380Z" fill="#e0727d"/><path d="M300 344V470" stroke="#b9505e" stroke-width="4" stroke-linecap="round"/>${LO.map(p=>tooth(p,-1,m,sel)+lab(p,1,sel)).join('')}</g>
  <text x="4" y="24" font-size="22" fill="#a9c4d3">Derecha</text><text x="596" y="24" text-anchor="end" font-size="22" fill="#a9c4d3">Izquierda</text></svg>`;
}
export function xray(ev: Finding[],n: number){ // esquema periapical, no es una imagen real
  const m=teethMap(ev),r=n<30,seq=[n-1,n,n+1].filter(x=>x%10>0&&x%10<9).sort((p,q)=>n<20||n>40?q-p:p-q),big=(x: number)=>x%10>5;let x=0;
  const w=seq.map(z=>big(z)?84:z%10>3?56:50),tot=w.reduce((a,b)=>a+b+8,0);x=(260-tot)/2;
  const s=seq.map((z,j)=>{const W0=w[j],c=x+W0/2+4;x+=W0+8;const f: ToothState=m[z]||{f:{},txt:''};if(f.c==='ausente')return'';
   const root=big(z)?`M${c-W0*.42} 70C${c-W0*.44} 120 ${c-W0*.36} 158 ${c-W0*.28} 164C${c-W0*.16} 160 ${c-W0*.08} 120 ${c} 100C${c+W0*.08} 120 ${c+W0*.16} 160 ${c+W0*.28} 164C${c+W0*.36} 158 ${c+W0*.44} 120 ${c+W0*.42} 70Z`:`M${c-W0*.38} 70C${c-W0*.32} 130 ${c-6} 172 ${c} 174C${c+6} 172 ${c+W0*.32} 130 ${c+W0*.38} 70Z`;
   const can=big(z)?`M${c-W0*.16} 56L${c-W0*.27} 152M${c+W0*.16} 56L${c+W0*.27} 152`:`M${c} 52V164`;
   const endo=f.c==='endodoncia',faces=Object.entries(f.f);
   return`<path d="${root}" fill="#8f9ba1"/><rect x="${c-W0*.46}" y="22" width="${W0*.92}" height="54" rx="14" fill="${f.c==='corona'?'#ffffff':'#d3dadd'}"/><rect x="${c-W0*.24}" y="40" width="${W0*.48}" height="26" rx="8" fill="#5a666c"/><path d="${can}" stroke="${endo?'#fff':'#545f65'}" stroke-width="${endo?5:3}" fill="none"/>${faces.map(([k,e])=>`<ellipse cx="${c+(k==='M'||k==='D'?((k==='D')===(z<20||z>40)?-1:1)*W0*.36:0)}" cy="${k==='O'?28:46}" rx="${k==='O'?14:8}" ry="9" fill="${e.c==='caries'?'#1c2226':'#fff'}"/>`).join('')}${z===n?`<rect x="${c-W0/2-2}" y="14" width="${W0+4}" height="166" rx="10" fill="none" stroke="#34b8a0" stroke-width="2"/>`:''}<text x="${c}" y="${r?-190:200}" ${r?'transform="scale(1,-1)"':''} text-anchor="middle" font-size="14" fill="#cfe0e8" font-family="Geist,sans-serif">${z}</text>`}).join('');
  return`<svg viewBox="0 0 260 206" width="100%" role="img" aria-label="Esquema radiográfico del diente ${n}"><g ${r?'transform="translate(0 206) scale(1 -1)"':''}><rect width="260" height="206" fill="#0b1115"/><path d="M0 96Q65 84 130 96T260 96V206H0Z" fill="#4a565c"/>${s}</g></svg>`;
}
export function radar(ev: Finding[]){
  // `old` marca la sesión anterior: se dibuja punteada para comparar.
  const K=SCALES,now: Record<string,number>={},prev: Record<string,number>={},pen: Record<string,boolean>={};for(const e of ev)if(e.k==='scale'){const n=String(e.n);if(e.old)prev[n]=Number(e.v);else{now[n]=Number(e.v);pen[n]=!!e.pend}}
  const any=Object.keys(now).length>0,val=(k: string)=>now[k]===undefined?'sin dato':now[k];
  const pt=(i: number,v: number)=>{const a=-Math.PI/2+i*2*Math.PI/5;return[300+Math.cos(a)*v*20,262+Math.sin(a)*v*20]},poly=(o: Record<string,number>)=>K.flatMap((k,i)=>o[k]===undefined?[]:[pt(i,o[k]).join()]).join(' ');
  return`<svg viewBox="0 0 600 520" role="img" aria-label="Mapa de la sesión: ${K.map(k=>SCALE_LABELS[k]+' '+val(k)).join(', ')}">${[2,4,6,8,10].map(v=>`<polygon points="${K.map((k,i)=>pt(i,v).join()).join(' ')}" fill="${v===10?'#143a56':'none'}" stroke="#2d5673"/>`).join('')}${Object.keys(prev).length?`<polygon points="${poly(prev)}" fill="none" stroke="#a9c4d3" stroke-width="2" stroke-dasharray="6 6"/>`:''}${any?`<polygon points="${poly(now)}" fill="#34b8a0" fill-opacity=".45" stroke="#5fe0c8" stroke-width="3"/>`:''}${K.map((k,i)=>{const[x,y]=pt(i,now[k]||0),[a,b]=[[300,40],[522,170],[452,466],[148,466],[82,170]][i];return`${now[k]===undefined?'':`<circle cx="${x}" cy="${y}" r="${pen[k]?11:7}" fill="${pen[k]?'#ffd9b8':'#fff'}"${pen[k]?' class="pend"':''}/>`}<text x="${a}" y="${b}" text-anchor="middle" font-size="24" fill="#cfe0ea">${SCALE_LABELS[k]} <tspan font-weight="700" fill="#fff">${now[k]??'–'}</tspan></text>`}).join('')}<text x="300" y="512" text-anchor="middle" font-size="22" fill="#a9c4d3">${Object.keys(prev).length?'Línea punteada: sesión anterior':'Escala de 0 a 10'}</text></svg>`;
}
interface Val<T> { v: T; p?: boolean }
interface EyeState { sph?: Val<number>; cyl?: Val<number>; ax?: Val<number>; av?: Val<string> }
export function eyes(ev: Finding[]){
  const E: Record<'od'|'os',EyeState>={od:{},os:{}};
  for(const e of ev){if(e.k!=='eye'||!e.eye)continue;const t=E[e.eye],p=e.pend;if(e.sph!==undefined)t.sph={v:e.sph,p};if(e.cyl!==undefined)t.cyl={v:e.cyl,p};if(e.ax!==undefined)t.ax={v:e.ax,p};if(e.av)t.av={v:e.av,p}}
  const eye=(k: 'od'|'os',cx: number,l: string)=>{const e=E[k],g=(q: {p?: boolean}|undefined,t: number,f: string)=>`<text x="${cx}" y="${t}" text-anchor="middle" font-size="25" fill="${q?.p?'#ffd9b8':'#eaf4f8'}" font-weight="${q?.p?700:500}">${f}</text>`,ax=e.ax?.v||0,pw=Math.min(60,14+Math.abs(e.sph?.v||0)*12);
   return`<text x="${cx}" y="36" text-anchor="middle" font-size="25" font-weight="600" fill="#eaf4f8">${l}</text><path d="M${cx-128} 150Q${cx} 34 ${cx+128} 150Q${cx} 266 ${cx-128} 150Z" fill="#fbf7f2" stroke="#f0b9a6" stroke-width="7"/><circle cx="${cx}" cy="150" r="55" fill="#2f7fa8"/>${Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return`<path d="M${cx+Math.cos(a)*24} ${150+Math.sin(a)*24}L${cx+Math.cos(a)*52} ${150+Math.sin(a)*52}" stroke="#7fc6de" stroke-width="2"/>`}).join('')}<circle cx="${cx}" cy="150" r="23" fill="#08131c"/><circle cx="${cx+10}" cy="140" r="7" fill="#fff"/>
   <g class="mv" style="${e.ax?'':'display:none;'}transform:rotate(${-ax}deg);transform-origin:${cx}px 150px"><path d="M${cx-78} 150H${cx+78}" stroke="${e.ax?.p?'#ff9d6b':'#34b8a0'}" stroke-width="5" stroke-linecap="round"/></g>
   <path d="${(e.sph?.v||0)<=0?`M${cx-14-pw/2} 262H${cx+14+pw/2}Q${cx+14-pw*.1} 302 ${cx+14+pw/2} 342H${cx-14-pw/2}Q${cx-14+pw*.1} 302 ${cx-14-pw/2} 262Z`:`M${cx} 262Q${cx+pw} 302 ${cx} 342Q${cx-pw} 302 ${cx} 262Z`}" fill="#7fc6de" fill-opacity=".45" stroke="#bfe6f2" stroke-width="2"${e.sph?.p?' class="pend"':''}/>
   ${g(e.sph,388,'Esfera '+(e.sph?signed(e.sph.v):'sin dato'))}${g(e.cyl,422,'Cilindro '+(e.cyl?signed(e.cyl.v):'sin dato'))}${g(e.ax,456,'Eje '+(e.ax?ax+'°':'sin dato'))}${g(e.av,490,'Agudeza '+esc(e.av?.v||'sin dato'))}`};
  return`<svg viewBox="0 0 600 510" role="img" aria-label="Fórmula de ambos ojos">${eye('od',152,'Derecho (OD)')}${eye('os',448,'Izquierdo (OS)')}</svg>`;
}
const Z: Record<string, [number, number]> = {cabeza:[0,70],cuello:[0,122],pecho:[0,180],espalda:[0,212],abdomen:[0,262],hombro:[62,156],codo:[86,240],muneca:[103,306],mano:[110,334],cadera:[36,318],rodilla:[34,428],tobillo:[32,530],pie:[36,556]};
// Regiones del abdomen
const R: Record<string, [number, number]> = {"hipocondrio derecho":[-32,228],epigastrio:[0,224],"hipocondrio izquierdo":[32,228],"flanco derecho":[-36,262],ombligo:[0,266],"flanco izquierdo":[36,262],"fosa iliaca derecha":[-28,298],hipogastrio:[0,308],"fosa iliaca izquierda":[28,298],"ingle derecha":[-22,328],"ingle izquierda":[22,328]};
export function body(ev: Finding[]){
  const v: Record<string,Finding>={},pains: Finding[]=[];for(const e of ev){if(e.k==='vital')v[String(e.n)]=e;}
  const facts=bodyFacts(ev);pains.push(...facts.pains);
  const box=(e: Finding|undefined,n: string,y: number)=>`<text x="592" y="${y}" text-anchor="end" font-size="22" fill="#a9c4d3">${n}</text><text x="592" y="${y+34}" text-anchor="end" font-size="32" font-weight="600" fill="${e?.pend?'#ffd9b8':'#fff'}">${e?esc(e.v):'–'}</text>`;
  const L=pains.map(e=>{const[a,y]=Z[e.z!]??R[e.z!],x=250+(e.d==='D'?-a:a);return{e,x,y}});
  return`<svg viewBox="0 0 600 590" role="img" aria-label="Cuerpo de frente con zonas de dolor"><g stroke="#3f7fa6" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M196 160L166 240L146 318M304 160L334 240L354 318" stroke-width="32"/><path d="M222 310L216 428L218 540M278 310L284 428L282 540" stroke-width="42"/><path d="M212 556H200M288 556H300" stroke-width="22"/></g><path d="M190 146Q250 122 310 146L300 250Q296 300 302 330Q250 350 198 330Q204 300 200 250Z" fill="#3f7fa6"/><rect x="234" y="104" width="32" height="34" fill="#3f7fa6"/><ellipse cx="250" cy="70" rx="36" ry="44" fill="#3f7fa6"/><path d="M250 150V318M214 196Q250 214 286 196" stroke="#5b9bc0" stroke-width="3" fill="none"/>
  ${L.map(({e,x,y})=>{const r=10+Number(e.v??5)*2.6;return`<g${e.pend?' class="pend"':''}><circle cx="${x}" cy="${y}" r="${r*1.5}" fill="${RED}" opacity=".3"/><circle cx="${x}" cy="${y}" r="${r*.75}" fill="${RED}"/>${e.v!=null?`<text x="${x}" y="${y+8}" text-anchor="middle" font-size="22" font-weight="700" fill="#fff">${e.v}</text>`:''}</g>`}).join('')}
  ${facts.marks.map(e=>{const[a,y]=R[e.z!];return`<g${e.pend?' class="pend"':''}><circle cx="${250+a}" cy="${y}" r="15" fill="#3fd6b5"/><text x="${250+a}" y="${y+7}" text-anchor="middle" font-size="20" font-weight="700" fill="#06231d">${esc(e.x![0].toUpperCase())}</text></g>`}).join('')}
  <text x="8" y="30" font-size="22" fill="#a9c4d3">Derecha</text>${box(v['Tensión'],'Tensión',56)}${box(v.Pulso,'Pulso',146)}${box(v.Temperatura,'Temperatura',236)}${['Saturación','Respiración','Peso','Talla'].filter(n=>v[n]).slice(0,3).map((n,i)=>box(v[n],n,326+i*90)).join('')}</svg>`;
}
