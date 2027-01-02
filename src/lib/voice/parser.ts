// Convierte una frase en español ("caries oclusal en el 16") en órdenes
// clínicas. Son reglas fijas, sin IA: si falta un dato, pregunta; si oye una
// negación ("sin caries"), no marca nada. No guarda: solo interpreta.
export type Area = "dental" | "psico" | "opto" | "med";
export type Surface = "O" | "M" | "D" | "V" | "L";

export const MATERIALS = ["zirconio", "porcelana", "metal-porcelana"] as const;
export type Material = (typeof MATERIALS)[number];

export interface Finding {
    k: "tooth" | "scale" | "note" | "task" | "eye" | "pain" | "vital" | "allergy" | "preg" | "lie" | "anes" | "mark";
    n?: number | string; // diente, escala, signo vital, dato de anestesia o días de embarazo
    c?: string; // hallazgo dental
    s?: Surface[]; // caras del diente
    m?: Material; // material de la corona
    v?: number | string | null;
    x?: string; // texto libre
    z?: string; // zona del cuerpo o región del abdomen
    off?: boolean; // marca retirada o corregida
    at?: string; // fecha de la nota de donde salió
    d?: string; // lado: D, I o vacío
    eye?: "od" | "os";
    sph?: number; cyl?: number; ax?: number; av?: string;
    pend?: boolean; // dictado, sin confirmar
    old?: boolean; // de una sesión anterior
}
export type Command = { k: "save" } | { k: "undo" } | { k: "jaw"; open: boolean } | { k: "rx"; n: number }
    | { k: "show"; n: number } | { k: "roots"; on: boolean } | { k: "implant"; build: 0 | 1 } | { k: "view"; v: string } | { k: "progress"; v: number };

const NUM: Record<string, number> = {cero:0,uno:1,una:1,un:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,trece:13,catorce:14,quince:15,dieciseis:16,diecisiete:17,dieciocho:18,diecinueve:19,veinte:20,veintiuno:21,veintiun:21,veintidos:22,veintitres:23,veinticuatro:24,veinticinco:25,veintiseis:26,veintisiete:27,veintiocho:28,veintinueve:29,treinta:30,cuarenta:40,cincuenta:50,sesenta:60,setenta:70,ochenta:80,noventa:90,cien:100,ciento:100};
export const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[¿?¡!"“”]/g,' ').replace(/\.(?!\d)/g,' , ').replace(/[;:]|,(?!\d)/g,' , ').replace(/\s+/g,' ').trim();
export function nums(s: string) { // "treinta y seis" -> 36, "ciento treinta" -> 130
  const w=s.split(' '),o: string[]=[];
  for(let i=0;i<w.length;i++){
    let n=NUM[w[i]];
    if(n===undefined||(/^(un|una)$/.test(w[i]))){o.push(w[i]);continue}
    if(w[i]==='ciento'&&NUM[w[i+1]]<100){n+=NUM[w[++i]]}
    if(n%100>=30&&n%10===0&&w[i+1]==='y'&&NUM[w[i+2]]>0&&NUM[w[i+2]]<10){n+=NUM[w[i+2]];i+=2}
    o.push(String(n));
  }
  return o.join(' ');
}
const COND: [string, RegExp][] = [['caries',/\bcaries\b|\bcariad[oa]\b/],['resina',/\bresinas?\b|\bobturaci/],['amalgama',/\bamalgamas?\b/],['sellante',/\bsellantes?\b/],['corona',/\bcoronas?\b/],['endodoncia',/\bendodoncias?\b|\bconductos?\b/],['implante',/\bimplantes?\b/],['fractura',/\bfracturas?\b|\bfracturad[oa]\b/],['ausente',/\bausentes?\b|\bfalta\b|\bextraid[oa]\b/],['extracción',/\bextraccion(es)?\b|\bextraer\b|\bsacar(lo|la)?\b|\bexodoncias?\b/],['bracket caído',/\bbrackets?\b.*\b(despegad|caid|suelt|perdid)|\b(despego|cayo|solto)\b.*\bbrackets?\b/],['bracket',/\bbrackets?\b(?!.*\b(despegad|caid|suelt|perdid))(?<!\b(?:despego|cayo|solto)\b.*)/],['banda',/\bbandas?\b/],['sano',/\bsan[oa]s?\b/]];
const SURF: [Surface, RegExp][] = [['O',/\boclusal(es)?\b|\bincisal(es)?\b/],['M',/\bmesial(es)?\b/],['D',/\bdistal(es)?\b/],['V',/\bvestibular(es)?\b|\bbucal\b/],['L',/\bpalatin[oa]s?\b|\blingual(es)?\b/]];
export const SCALES = ['animo','ansiedad','sueno','energia','apoyo'];
const ZONES: Record<string, number> = {cabeza:0,cuello:0,pecho:0,abdomen:0,estomago:0,espalda:0,hombro:1,codo:1,mano:1,muneca:1,cadera:1,rodilla:1,tobillo:1,pie:1};
/** Regiones del abdomen, tal como se dictan. */
const REGION: [string, RegExp][] = [['hipocondrio derecho',/\bhipocondrio derecho\b/],['epigastrio',/\bepigastri/],['hipocondrio izquierdo',/\bhipocondrio izquierdo\b/],['flanco derecho',/\bflanco derecho\b/],['ombligo',/\b(ombligo|umbilical|mesogastrio)\b/],['flanco izquierdo',/\bflanco izquierdo\b/],['fosa iliaca derecha',/\bfosa iliaca derecha\b/],['hipogastrio',/\b(hipogastrio|suprapubic[oa])\b/],['fosa iliaca izquierda',/\bfosa iliaca izquierda\b/],['ingle derecha',/\b(ingle|inguinal) (derech|bilateral)|\bambas ingles\b/],['ingle izquierda',/\b(ingle|inguinal) (izquierd|bilateral)|\bambas ingles\b/]];
export const REGIONS = REGION.map(([r]) => r);
export const regionsIn = (s: string) => has(REGION, s);
export const MARKS = ["incisión", "trócar", "drenaje", "hernia", "masa", "cicatriz"];
const teeth = (s: string) => { const g: number[]=[];let bad: number|null=null;s=s.replace(/\b([1-4]) ([1-8])\b(?! ?\d)/g,'$1$2');for(const m of s.matchAll(/\b(\d{1,2})\b/g)){const n=+m[1];(n>10&&n<49&&n%10>0&&n%10<9)?g.push(n):bad=n}return{g,bad}};
const has = <T,>(l: [T, RegExp][], s: string): T[] => l.filter(x=>x[1].test(s)).map(x=>x[0]);
const material = (s: string): Material | undefined => /\b[zc]ir[ck]oni/.test(s) ? 'zirconio' : /\bmetal/.test(s) ? 'metal-porcelana' : /\bporcelana/.test(s) ? 'porcelana' : undefined;
const VIEW: [string, RegExp][] = [['Lado derecho',/\blado derecho\b/],['Lado izquierdo',/\blado izquierdo\b/],['Arriba',/\b(arriba|superior)\b/],['Abajo',/\b(abajo|inferior)\b/],['Frente',/\b(frente|completa|toda la boca)\b/]];
/** Órdenes que solo mueven el dibujo. Si la frase trae un hallazgo, no es una de estas. */
function look(s: string): Command | undefined {
  let m: RegExpMatchArray | null;
  if(/^(arma|armar|ensambla)\b.*\bimplante\b/.test(s))return{k:'implant',build:1};
  if(/^(separa|separar|desarma|desarmar)\b.*\bimplante\b|\bimplante por piezas\b/.test(s))return{k:'implant',build:0};
  if(/\braices\b/.test(s)&&!has(COND,s).length)return{k:'roots',on:!/\b(oculta|ocultar|quita|quitar|sin)\b/.test(s)};
  if(m=s.match(/\bavance\b\D*(\d{1,3})\b/))return{k:'progress',v:Math.min(100,+m[1])};
  if(has(COND,s).length||has(SURF,s).length)return;
  if(/^(muestra|muestrame|mostrar|muestreme|ver|veamos|enfoca|acerca|selecciona)\b/.test(s)){const t=teeth(s);if(t.g.length===1)return{k:'show',n:t.g[0]}}
  if(/\b(vista|gira|girar|muestra|muestrame|ver|desde)\b/.test(s)){const v=has(VIEW,s)[0];if(v)return{k:'view',v}}
}
const cap = (s: string) => s.replace(/(^|\s)\S/g,c=>c.toUpperCase());
/** Deja cualquier forma de dictar una refracción como "ojo derecho esfera -1.00 cilindro -0.75 eje 180". */
function optical(s: string): string {
  const signedNum='(?:menos |mas |-|\\+) ?\\d+(?:(?:[.,]| punto | coma | con | )(?:00|25|50|75|5)\\b)?';
  return s.replace(/\bod\b/g,'ojo derecho').replace(/\bo[is]\b/g,'ojo izquierdo').replace(/\besf\b/g,'esfera').replace(/\bcil\b/g,'cilindro').replace(/\bav\b/g,'agudeza')
    .replace(/\bagudeza(?: visual)?(?: del?| en)?(?: el)? ojo (derecho|izquierdo)(?: es| de)?\b/g,'ojo $1 agudeza')
    .replace(new RegExp('(ojo (?:derecho|izquierdo),?) ('+signedNum+')','g'),'$1 esfera $2')
    .replace(new RegExp('(esfera '+signedNum+') ('+signedNum+')','g'),'$1 cilindro $2')
    .replace(/(cilindro (?:menos |mas |-|\+)? ?[\d.,]+(?: \d+)?) (?:x|por|a) ?(\d{1,3})\b/g,'$1 eje $2')
    .replace(/(ojo (?:derecho|izquierdo),?)(?: esta| es)? (?:neutro|plano)\b/g,'$1 esfera 0');
}
/** Signos vitales con su rango posible: un número fuera de rango casi siempre se oyó mal. */
const VITALS: { n: string; re: RegExp; min: number; max: number; unit: string }[] = [
  {n:'Pulso',re:/\b(?:pulso|frecuencia cardiaca|latidos)\b/,min:20,max:250,unit:''},
  {n:'Respiración',re:/\b(?:frecuencia respiratoria|respiraciones|respiracion)\b/,min:4,max:90,unit:' por minuto'},
  {n:'Saturación',re:/\b(?:saturacion|satura|oxigeno|spo2)\b/,min:40,max:100,unit:' %'},
  {n:'Temperatura',re:/\btemperatura\b/,min:30,max:44,unit:' °C'},
  {n:'Peso',re:/\b(?:peso|pesa)\b/,min:.4,max:400,unit:' kg'},
  {n:'Talla',re:/\b(?:talla|estatura|mide)\b/,min:20,max:250,unit:' cm'},
];
export const VITAL_NAMES=['Tensión',...VITALS.map(v=>v.n)];
const decimal=(p: string)=>{const m=p.match(/(\d+)(?:(?:[.,]| punto | coma | con )(\d{1,2})\b|(?: kilos?| kilogramos?| grados?| kg)? y (medio|media)\b)?/);return m?parseFloat(m[1]+(m[3]?'.5':m[2]?'.'+m[2]:'')):undefined};
export function parse(raw: string, area: Area): { out: Finding[]; cmd?: Command; err: string[] } {
  const out: Finding[]=[],err: string[]=[],s=area==='opto'?optical(nums(plain(raw))):nums(plain(raw));
  if(/^(guardar|guarda|confirmar|confirma|confirmo)\b/.test(s))return{out,cmd:{k:'save'},err};
  if(/^(deshacer|deshaz|borra eso|corrige)\b/.test(s))return{out,cmd:{k:'undo'},err};
  let m: RegExpMatchArray | null;
  if(area==='dental'){
    if(/\b(abre|abrir)\b.*\bboca\b/.test(s))return{out,cmd:{k:'jaw',open:true},err};
    if(/\b(cierra|cerrar)\b.*\bboca\b/.test(s))return{out,cmd:{k:'jaw',open:false},err};
    if(/\bradiografia\b/.test(s)){const t=teeth(s);return t.g.length?{out,cmd:{k:'rx',n:t.g[0]},err}:{out,err:['¿Radiografía de qué diente? Di por ejemplo «radiografía del 36».']}}
    const seen=look(s);if(seen)return{out,cmd:seen,err};
    if((m=s.match(/\bbrackets\b.*\b(arriba|superiores|abajo|inferiores|todos|ambas?)\b/))&&!teeth(s).g.length&&!/\b(sin|no|caid|despegad|suelt|quita|retir)/.test(s)){
      const up=!/abajo|inferiores/.test(m[1]),low=!/arriba|superiores/.test(m[1]);
      for(const q of [...(up?[1,2]:[]),...(low?[3,4]:[])])for(let i=1;i<6;i++)out.push({k:'tooth',n:q*10+i,c:'bracket',s:[]});
      return{out,err};
    }
    let parts=s.split(/,(?!\d)|\bluego\b|\bdespues\b|\btambien\b/);
    parts=parts.flatMap(p=>{const b=p.split(/ y (?=[^,]*)/);const r: string[]=[];for(const x of b){(has(COND,x).length&&r.length&&has(COND,r[r.length-1]).length&&teeth(r[r.length-1]).g.length&&teeth(x).g.length)?r.push(x):r.length?r[r.length-1]+=' y '+x:r.push(x)}return r});
    for(const p of parts){
      if(!p.trim())continue;
      const c=has(COND,p);const f=has(SURF,p),t=teeth(p);
      const neg=/\b(sin|no tiene|no hay|no presenta|descarto|descartad[oa])\b/.test(p);
      if(!c.length&&!t.g.length&&!f.length)continue;
      if(!t.g.length){err.push(t.bad!==null?`El ${t.bad} no existe en numeración FDI (11 a 48).`:'Me falta el número del diente.');continue}
      if(!c.length){err.push(`¿Qué tiene el ${t.g.join(', ')}? No oí el hallazgo.`);continue}
      if(c.length>1){err.push('Oí dos hallazgos para el mismo diente. Dilos uno por uno.');continue}
      if(neg){err.push(`Entendí que el ${t.g.join(', ')} NO tiene ${c[0]}. No marqué nada; di «${t.g[0]} sano» si quieres registrarlo.`);continue}
      const mt=c[0]==='corona'?material(p):undefined;
      for(const n of t.g)out.push({k:'tooth',n,c:c[0],s:f,...(mt&&{m:mt})});
    }
  }else if(area==='psico'){
    if(m=raw.match(/^\s*nota[:,]?\s+(.+)/i))out.push({k:'note',x:m[1]});
    else if(m=raw.match(/^\s*tarea[:,]?\s+(.+)/i))out.push({k:'task',x:m[1]});
    else for(const n of SCALES){if(m=s.match(new RegExp('\\b'+n+'\\b(?:(?!\\b(?:'+SCALES.join('|')+')\\b)\\D){0,30}?(?:\\bde \\d+ a )?(?<!\\d)(\\d+)\\b(?! (?:dias?|semanas?|meses|horas|anos|veces)\\b)'))){+m[1]<=10?out.push({k:'scale',n,v:+m[1]}):err.push('La escala va de 0 a 10.')}}
  }else if(area==='opto'){
    let eye: 'od'|'os'|null=null;
    for(const p of s.split(/(?=\bojo (?:derecho|izquierdo)\b)/)){
      if(m=p.match(/\bojo (derecho|izquierdo)\b/))eye=m[1]==='derecho'?'od':'os';
      const e: Finding={k:'eye',eye:eye||undefined},val=(re: string)=>{const q=p.match(new RegExp(re+' (menos|mas|-|\\+)? ?(\\d+)(?:[.,]| punto | coma | con | )?(00|25|50|75|5)?\\b'));if(!q)return;const v=+q[2]+(q[3]?+q[3].padEnd(2,'0')/100:0);return /menos|-/.test(q[1]||'')?-v:v};
      const a=val('esfera'),c=val('cilindro'),x=p.match(/\beje (\d+)/),av=p.match(/\bagudeza(?: visual)?(?: de)? 20 ?(?:\/|sobre)? ?(\d+)/);
      if(a!==undefined)e.sph=a;if(c!==undefined)e.cyl=c;if(x)e.ax=+x[1];if(av)e.av='20/'+av[1];
      if(Object.keys(e).length<3)continue;
      if(!eye){err.push('¿Qué ojo? Empieza con «ojo derecho» u «ojo izquierdo».');continue}
      if((e.ax??0)>180){err.push('El eje va de 0 a 180 grados.');continue}
      if(Math.abs(e.sph||0)>25||Math.abs(e.cyl||0)>12){err.push('Ese valor está fuera de rango. Repítelo.');continue}
      out.push(e);
    }
  }else if(area==='med'){
    for(const p of s.replace(/\buno? metro\b/g,'1 metro').split(/,(?!\d)/)){
      if(m=p.match(/\b(?:tension|presion)\b\D*(\d{2,3})\D+(\d{2,3})/)){+m[1]>+m[2]?out.push({k:'vital',n:'Tensión',v:m[1]+'/'+m[2]}):err.push('La sistólica debe ser mayor que la diastólica. Repítela.')}
      else if(VITALS.some(v=>v.re.test(p))){
        const V=VITALS.find(v=>v.re.test(p))!;let x=decimal(p.slice(p.search(V.re)));
        if(x===undefined){err.push(`¿Cuánto? No oí el número de ${V.n.toLowerCase()}.`);continue}
        if(V.n==='Talla'&&(x<3||/\bmetros?\b/.test(p)&&x<3)){const c=p.match(/\b([12]) (?:metros? )?(?:con )?(\d{2})\b/);x=Math.round((c&&x%1===0?+c[1]+ +c[2]/100:x)*100)}
        if(V.n==='Peso'&&/\blibras?\b/.test(p)){err.push('Dime el peso en kilos.');continue}
        if(x<V.min||x>V.max){err.push(`${V.n} ${String(x).replace('.',',')} está fuera de rango. Repítelo.`);continue}
        out.push({k:'vital',n:V.n,v:String(x).replace('.',',')+V.unit})}
      else if(/\balergi/.test(p)){const x=p.replace(/.*\balergi\w*\b( a la| al| a)?/,'').trim();/\b(sin|no tiene|niega)\b/.test(p)?out.push({k:'allergy',x:'Niega alergias'}):x?out.push({k:'allergy',x:'Alergia a '+x}):err.push('¿Alergia a qué?')}
      else if(/\b(dol|duel|molest)/.test(p)&&regionsIn(p).length){
        if(/\b(sin|no|niega)\b/.test(p)){err.push(`Entendí que NO hay dolor en ${regionsIn(p)[0]}. No marqué nada.`);continue}
        const q=p.match(/\b(\d{1,2})\b(?! (?:dias?|semanas?|mes(?:es)?|horas?|anos?|veces|minutos?)\b)/);if(q&&+q[1]>10){err.push('El dolor va de 0 a 10.');continue}
        for(const z of regionsIn(p))out.push({k:'pain',z,d:'',v:q?+q[1]:null})}
      else{const z=Object.keys(ZONES).find(z=>new RegExp('\\b'+z+'\\b').test(p));if(!z)continue;
        if(/\b(sin|no tiene|niega)\b/.test(p)){err.push(`Entendí que NO hay dolor en ${z}. No marqué nada.`);continue}
        const d=/\bderech/.test(p)?'D':/\bizquierd/.test(p)?'I':'';if(ZONES[z]&&!d){err.push(`¿${cap(z)} derecha o izquierda?`);continue}
        const q=p.match(/\b(\d{1,2})\b(?! (?:dias?|semanas?|mes(?:es)?|horas?|anos?|veces|minutos?)\b)/);if(q&&+q[1]>10){err.push('El dolor va de 0 a 10.');continue}
        out.push({k:'pain',z:z==='estomago'?'abdomen':z,d:ZONES[z]?d:'',v:q?+q[1]:null})}
    }
  }
  if(!out.length&&!err.length)err.push(`No entendí «${raw.trim()}». No se guardó nada.`);
  return{out,err};
}

const SURFACE_NAMES: Record<Surface, string> = { O: "oclusal", M: "mesial", D: "distal", V: "vestibular", L: "palatina" };
export const SCALE_LABELS: Record<string, string> = { animo: "Ánimo", ansiedad: "Ansiedad", sueno: "Sueño", energia: "Energía", apoyo: "Apoyo" };
/** Numeración FDI de dientes permanentes: 11-18, 21-28, 31-38, 41-48. */
export const isTooth = (n: number) => Number.isInteger(n) && n > 10 && n < 49 && n % 10 > 0 && n % 10 < 9;
export const CONDITIONS = COND.map(([c]) => c);
/** Conceptos con precio propio en el centro; la corona cambia según el material. */
export const PRICED = CONDITIONS.filter((c) => c !== "sano" && c !== "ausente").flatMap((c) => c === "corona" ? [c, ...MATERIALS.map((m) => `corona de ${m}`)] : [c]);
/** Concepto de un hallazgo para el presupuesto. */
export const priceKey = (f: Finding) => f.c === "corona" && f.m ? `corona de ${f.m}` : f.c!;

export const surfaceName = (s: Surface, tooth: number) =>
    s === "O" && tooth % 10 < 4 ? "incisal" : s === "L" && tooth > 30 ? "lingual" : SURFACE_NAMES[s];

export const signed = (v: number) => (v > 0 ? "+" : v < 0 ? "-" : "") + Math.abs(v).toFixed(2);

const MASC = new Set(["hombro", "codo", "tobillo", "pie"]);

/** Texto que se guarda en la historia. `decode` lo vuelve a leer. */
export function describe(f: Finding): string {
    switch (f.k) {
        case "tooth": return cap1(f.c!) + (f.m ? ` de ${f.m}` : "") + (f.s?.length ? `, cara ${f.s.map((s) => surfaceName(s, Number(f.n))).join(" y ")}` : "");
        case "scale": return `${SCALE_LABELS[f.n as string]}: ${f.v} de 10`;
        case "note": return `Nota: ${f.x}`;
        case "task": return `Tarea: ${f.x}`;
        case "vital": return `${f.n}: ${f.v}`;
        case "allergy": return f.x!;
        case "pain": return `Dolor en ${f.z === "muneca" ? "muñeca" : f.z}${f.d ? (f.d === "D" ? " derech" : " izquierd") + (MASC.has(f.z!) ? "o" : "a") : ""}${f.v != null ? `: ${f.v} de 10` : ""}`;
        case "preg": return f.v === null ? "Embarazo: finalizado" : `Embarazo: ${f.v} semanas${f.n ? ` y ${f.n} ${f.n === 1 ? "día" : "días"}` : ""}`;
        case "lie": return `Posición del bebé: ${f.v}`;
        case "anes": return `${f.n}: ${f.v}`;
        case "mark": return f.off ? `Ya no está: ${f.x} en ${f.z}` : `${cap1(f.x!)} en ${f.z}`;
        case "eye": return [f.sph !== undefined && `esfera ${signed(f.sph)}`, f.cyl !== undefined && `cilindro ${signed(f.cyl)}`, f.ax !== undefined && `eje ${f.ax}°`, f.av && `agudeza ${f.av}`].filter(Boolean).join(", ");
    }
}
const cap1 = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function title(f: Finding): string {
    if (f.k === "tooth") return `Diente ${f.n}: ${describe(f).toLowerCase()}`;
    if (f.k === "eye") return `Ojo ${f.eye === "od" ? "derecho" : "izquierdo"}: ${describe(f)}`;
    return describe(f);
}

/** Lee un procedimiento dental ya guardado, incluidos los escritos a mano antes de esta versión. */
export function decodeTooth(toothNumber: number, procedure: string): Finding {
    const s = plain(procedure);
    const negated = /\b(sin|no tiene|no hay|no presenta|descarto|descartad[oa])\b/.test(s);
    const c = negated ? [] : has(COND, s);
    return { k: "tooth", n: toothNumber, c: c[0] || "otro", s: c[0] ? has(SURF, s) : [], x: procedure, ...(c[0] === "corona" && material(s) && { m: material(s) }) };
}

/** Lee las líneas que `describe` escribió dentro de una nota clínica; ignora el resto. */
export function decodeNote(content: string, area: "psico" | "med"): Finding[] {
    return content.split("\n").flatMap((line) => {
        let m: RegExpMatchArray | null;
        if (area === "psico") {
            for (const n of SCALES) if ((m = line.match(new RegExp(`^${SCALE_LABELS[n]}: (\\d+) de 10$`)))) return [{ k: "scale", n, v: Number(m[1]) }] as Finding[];
            return [];
        }
        if ((m = line.match(new RegExp(`^(${VITAL_NAMES.join('|')}): (.+)$`)))) return [{ k: "vital", n: m[1], v: m[2] }] as Finding[];
        if (/^(Alergia a |Niega alergias$)/.test(line)) return [{ k: "allergy", x: line }] as Finding[];
        if (line === "Embarazo: finalizado") return [{ k: "preg", v: null }] as Finding[];
        if ((m = line.match(/^Embarazo: (\d+) semanas(?: y (\d) días?)?$/))) return [{ k: "preg", v: Number(m[1]), n: Number(m[2] || 0) }] as Finding[];
        if ((m = line.match(/^Posición del bebé: (cefálica|podálica|transversa)$/))) return [{ k: "lie", v: m[1] }] as Finding[];
        if ((m = line.match(/^(Mallampati|ASA|Ayuno): (.+)$/))) return [{ k: "anes", n: m[1], v: m[2] }] as Finding[];
        if ((m = line.match(new RegExp(`^(Ya no está: )?(${MARKS.join("|")}) en (${REGIONS.join("|")})$`, "i")))) return [{ k: "mark", x: m[2].toLowerCase(), z: m[3], ...(m[1] && { off: true }) }] as Finding[];
        if (/^Dolor en /.test(line)) return parse(line.replace(": ", " "), "med").out.filter((f) => f.k === "pain");
        return [];
    });
}
