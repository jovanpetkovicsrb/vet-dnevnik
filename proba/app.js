"use strict";
const $=i=>document.getElementById(i),A=window.VD;
const el=(t,r,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;r?.append(e);return e};
const dug=(r,x,f,c)=>{const b=el("button",r,x,c);b.type="button";b.onclick=async()=>{b.disabled=true;try{await f()}finally{b.disabled=false}};return b};
const uid=()=>crypto.randomUUID(),pad=n=>String(n).padStart(2,"0"),sat=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const dan=s=>{if(!s)return"";const m=/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/.exec(s);return m?(m[3]?+m[3]+". ":"")+(m[2]?+m[2]+". ":"")+m[1]+".":s};
const kad=s=>{const d=new Date(s);return`${d.getDate()}. ${d.getMonth()+1}. u ${sat(d)}`};
const ULOGE={VLASNIK:"vlasnik",CLAN:"član porodice",VETERINAR:"veterinar",KONTROLOR:"kontrolor"};
const STANJA={AKTIVNA:"daje se",PROPISANA:"propisano, čeka prvi dan i sate",CEKA_ODGOVOR:"čeka odgovor veterinara",UKINUTA:"ukinuto"};
const UNOS={prvi_dan:"Prvi dan",prvi_dan_rycarfe:"Prvi dan za Rycarfu",poslednji_dan:"Poslednji dan",kako_se_prekida_pronison:"Kako se prekida Pronison",pantoprazol_koliko_puta:"Pantoprazol: koliko puta dnevno",orvagil_doza:"Orvagil: doza",diarvet_doza:"DiarVet: doza",diarvet_koliko_puta:"DiarVet: koliko puta dnevno",finasterid_doza:"Finasterid: doza",kako_se_smanjuje:"Kako se smanjuje",sati_po_leku:"Sati za svaki lek",razmak_od_kaodiara:"Razmak od Kaodiara",kada_zvati:"Kada zvati",telefon:"Telefon",ime:"Ime",tekst:"Odgovor"};
const labela=k=>UNOS[k]||k.replace(/_/g," ").replace(/^./,c=>c.toUpperCase()),jeDan=k=>/(^|_)dan(_|$)/.test(k)&&!k.includes(":");
const mem={g:k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},s:(k,v)=>v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))};
let ses=mem.g("vd_ses"),S=null,pac=mem.g("vd_pac"),moji=[],tab="danas",osvezeno="",mreza=true,potpis="";

/* Veza sa serverom */
class Greska extends Error{constructor(m,mreze){super(m);this.mreze=mreze}}
async function posalji(put,telo,token){let r;try{r=await fetch(A.url+put,{method:"POST",headers:{"content-type":"application/json",apikey:A.kljuc,authorization:"Bearer "+(token||A.kljuc)},body:JSON.stringify(telo)})}catch{throw new Greska("Nema veze sa internetom.",true)}
const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch{}if(r.status>=500)throw new Greska("Server trenutno ne odgovara.",true);return{s:r.status,j}}
let osv=null;
async function obnovi(){osv??=(async()=>{const r=await posalji("/auth/v1/token?grant_type=refresh_token",{refresh_token:ses.r});if(r.s!==200){ses=null;mem.s("vd_ses",null);S=null;crtaj();throw new Greska("Prijavite se ponovo.")}zapamti(r.j)})().finally(()=>osv=null);return osv}
function zapamti(j){ses={a:j.access_token,r:j.refresh_token,do:Date.now()+(j.expires_in-60)*1000,id:j.user.id};mem.s("vd_ses",ses)}
async function zovi(f,p){if(!ses)throw new Greska("Prijavite se ponovo.");if(Date.now()>ses.do)await obnovi();let r=await posalji("/rest/v1/rpc/"+f,p||{},ses.a);if(r.s===401){await obnovi();r=await posalji("/rest/v1/rpc/"+f,p||{},ses.a)}
if(r.s>=300)throw new Greska(r.j?.message||"Upis nije prihvaćen.");return r.j}

/* Red za slanje: „Dato“ se prvo sačuva na telefonu, pa šalje. Ponovljeno slanje ne pravi dupli upis. */
const red=()=>(mem.g("vd_red")||[]).filter(x=>x.ko===ses?.id);
const snimiRed=l=>{const tudji=(mem.g("vd_red")||[]).filter(x=>x.ko!==ses?.id);mem.s("vd_red",[...tudji,...l])};
let salje=false;
async function isprazni(){if(salje||!ses)return;salje=true;try{for(const x of red()){if(x.greska)continue;try{const r=await zovi("vd_upisi_davanje",x.p);snimiRed(red().filter(y=>y.p.p_id!==x.p.p_id));if(r?.stanje==="SUKOB")obavesti("Sukob: ovaj lek je danas već upisan. Oba upisa su sačuvana i vide se na ekranu.")}
catch(e){if(e.mreze){mreza=false;break}snimiRed(red().map(y=>y.p.p_id===x.p.p_id?{...y,greska:e.message}:y))}}}finally{salje=false}}

async function povuci(tiho){try{if(!pac||!moji.length){moji=await zovi("vd_moji_pacijenti");if(!moji.some(x=>x.id===pac))pac=moji[0]?.id||null;mem.s("vd_pac",pac)}if(!pac){S=null;mreza=true;crtaj();return}
await isprazni();const n=await zovi("vd_stanje",{p_pacijent:pac});mreza=true;osvezeno=sat(new Date());const p=JSON.stringify({...n,sada:0})+JSON.stringify(red());if(tiho&&p===potpis){crtajVezu();return}
if(tiho&&(!$("dlg").hidden||/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))){crtajVezu();return}potpis=p;S=n;crtaj()}
catch(e){if(e.mreze)mreza=false;else if(/pristup/.test(e.message)){S=null;pac=null;moji=[];crtaj()}else if(!tiho)obavesti(e.message);crtajVezu()}}
async function uradi(f,p){await zovi(f,p);potpis="";await povuci()}

/* Prozor */
function prozor(naslov,polja,dugmad,uvod){$("dlgt").textContent=naslov;const b=$("dlgb"),d=$("dlgd");b.textContent=d.textContent=$("dlge").textContent="";d.className="red";for(const u of[].concat(uvod||[]))typeof u==="string"?el("p",b,u):b.append(u);
const I={};for(const[k,l,tip,v]of polja){const L=el("label",b,l),i=el(tip==="area"?"textarea":"input",L);if(tip!=="area")i.type=tip||"text";if(v!=null)i.value=v;if(tip==="password")i.autocomplete="new-password";I[k]=i}
for(const[x,f,c]of dugmad)dug(d,x,async()=>{if(!f){$("dlg").hidden=true;return}try{await f(Object.fromEntries(Object.entries(I).map(([k,i])=>[k,i.value.trim()])));}catch(e){$("dlge").textContent=e.message}},c);
$("dlg").hidden=false;$("dlg").firstElementChild.scrollTop=0;(Object.values(I)[0]||d.firstElementChild)?.focus()}
const zatvori=()=>$("dlg").hidden=true,obavesti=t=>prozor("Obaveštenje",[],[["U redu",null,"g"]],t);
$("dlg").firstElementChild.onsubmit=e=>e.preventDefault();

/* Prijava i poziv */
const kod=()=>new URLSearchParams(location.hash.slice(1)).get("poziv")||mem.g("vd_poziv");
async function primi(){const k=kod();if(!k)return;try{pac=await zovi("vd_primi_poziv",{p_kod:k});moji=[];mem.s("vd_poziv",null);history.replaceState(null,"",location.pathname)}catch(e){if(!e.mreze){mem.s("vd_poziv",null);history.replaceState(null,"",location.pathname)}obavesti(e.message)}}
function crtajPrijavu(){const g=$("glavno"),k=kod();g.textContent="";if(k)mem.s("vd_poziv",k);const vr=/(^#|&)(access_token|error)=/.test(location.hash);if(vr)history.replaceState(null,"",location.pathname);el("h1",g,"Vet dnevnik");let nov=!!k&&!vr;if(vr)el("p",g,"Vratili ste se iz mejla. Prijavite se. Ako prijava ne prođe, ponovo otvorite mejl za potvrdu.","k");
const c=el("form",g,null,"k"),uv=el("p",c),m=el("input",el("label",c,"Mejl"));m.type="email";m.autocomplete="username";m.required=true;const l=el("input",el("label",c,"Lozinka"));l.type="password";l.required=true;const gr=el("p",c,"","greska");gr.setAttribute("role","alert");
const b=el("button",c,"","g");b.style.width="100%";const p=el("button",c);p.type="button";p.style.cssText="width:100%;margin-top:8px";
const post=()=>{uv.textContent=nov?"Dobili ste poziv. Napravite nalog: vaš mejl i nova lozinka od najmanje 10 znakova.":k?"Prijavite se nalogom koji već imate, pa se poziv prihvata sam.":"Prijavite se svojim mejlom. Nalog se pravi samo preko poziva.";b.textContent=nov?"Napravi nalog":"Prijavi se";p.textContent=nov?"Već imam nalog":"Napravi nov nalog";p.hidden=!k;l.autocomplete=nov?"new-password":"current-password"};post();p.onclick=()=>{nov=!nov;post()};
c.onsubmit=async e=>{e.preventDefault();gr.textContent="";if(nov&&l.value.length<10){gr.textContent="Lozinka mora da ima najmanje 10 znakova.";return}b.disabled=true;try{const r=await posalji(nov?"/auth/v1/signup":"/auth/v1/token?grant_type=password",{email:m.value.trim(),password:l.value});
if(nov&&r.s===200&&!r.j?.access_token){nov=false;post();gr.textContent="Stigao vam je mejl za potvrdu. Otvorite link iz njega, pa se ovde prijavite istom lozinkom. Ako mejl ne stigne za 5 minuta, možda nalog već imate.";b.disabled=false;return}
if(r.s!==200||!r.j?.access_token){const kd=r.j?.error_code;throw new Greska(kd==="user_already_exists"?"Nalog sa ovim mejlom već postoji. Izaberite „Već imam nalog“.":kd==="email_not_confirmed"?"Prvo otvorite link iz mejla za potvrdu.":kd==="email_address_not_authorized"?"Mejl za potvrdu ne može da se pošalje na ovu adresu. Javite vlasniku.":kd==="over_email_send_rate_limit"?"Poslato je previše mejlova. Pokušajte za sat vremena.":kd==="weak_password"?"Lozinka je preslaba. Izaberite dužu.":kd==="over_request_rate_limit"?"Previše pokušaja. Sačekajte nekoliko minuta.":nov?"Nalog nije napravljen. Pokušajte ponovo.":"Mejl ili lozinka nisu ispravni.")}
zapamti(r.j);await primi();await povuci()}catch(x){gr.textContent=x.message}b.disabled=false}}
function odjava(){const n=red().length;prozor("Odjava",[],[["Odjavi me",()=>{ses=null;S=null;pac=null;moji=[];mem.s("vd_pac",null);mem.s("vd_ses",null);zatvori();crtaj()},n?"":"g"],["Ostani",null]],n?`Na ovom telefonu ima neposlatih upisa: ${n}. Poslaće se tek kad se ponovo prijavite istim nalogom.`:"Odjaviti se sa ovog telefona?")}

/* Pravila prikaza */
const smeDavanje=()=>["VLASNIK","CLAN","VETERINAR"].includes(S.uloga),smeSate=()=>["VLASNIK","VETERINAR"].includes(S.uloga);
const vazi=t=>t.stanje==="AKTIVNA"&&(!t.vazi_od||t.vazi_od<=S.danas)&&(!t.vazi_do||t.vazi_do>=S.danas);
const opis=t=>[t.jacina,"Doza: "+(t.doza||"nije upisano"),t.koliko_puta_dnevno?t.koliko_puta_dnevno+" puta dnevno":"koliko puta: nije upisano"].filter(Boolean).join(" · ");
const danasnja=k=>[...S.davanja.filter(d=>d.datum===S.danas&&d.kljuc===k),...red().filter(x=>x.p.p_datum===S.danas&&x.kljuc===k).map(x=>({id:x.p.p_id,termin:x.p.p_termin,status:x.p.p_status,dato_u:x.p.p_dato_u,napomena:x.p.p_napomena,ceka:!x.greska,greska:x.greska,uneo_ime:"ovaj telefon"}))];
const vaze=l=>l.filter(d=>!d.ponisteno&&!d.greska);
function zapisi(t,termin,kada,status,napomena){snimiRed([...red(),{ko:ses.id,kljuc:t.kljuc,naziv:t.naziv,p:{p_id:uid(),p_terapija:t.id,p_datum:S.danas,p_termin:termin,p_dato_u:kada.toISOString(),p_status:status,p_napomena:napomena||null}}]);potpis="";crtaj();return povuci()}
function daj(t,termin,kada=new Date()){const l=vaze(danasnja(t.kljuc)).filter(d=>d.status==="DATO"),isti=l.some(d=>d.termin===termin);
if(isti||t.koliko_puta_dnevno&&l.length>=t.koliko_puta_dnevno)return prozor("Danas već dato",[],[["Ne upisuj",null,"g"],["Upiši još jedno davanje",()=>{zatvori();return zapisi(t,termin,kada,"DATO")}]],`${t.naziv}: dato ${l.map(d=>`u ${sat(new Date(d.dato_u))} (${d.uneo_ime})`).join(", ")}.`);return zapisi(t,termin,kada,"DATO")}
function drugoVreme(t,termin){prozor(t.naziv,[["v","U koliko sati je dato danas?","time",sat(new Date())]],[["Upiši",v=>{if(!v.v)throw Error("Upišite vreme.");const d=new Date(),[h,m]=v.v.split(":");d.setHours(h,m,0,0);if(d>new Date())throw Error("To vreme još nije došlo.");zatvori();return daj(t,termin,d)},"g"],["Odustani",null]])}
function nijeDato(t,termin){prozor("Nije dato: "+t.naziv,[["v","Zašto?","text"]],[["Upiši",v=>{if(!v.v)throw Error("Napišite razlog.");zatvori();return zapisi(t,termin,new Date(),"NIJE_DATO",v.v)},"g"],["Odustani",null]])}
function redDavanja(r,d){const x=el("div",r,null,"dav"),st=d.status==="DATO"?`✓ Dato u ${sat(new Date(d.dato_u))}, ${d.uneo_ime}`:`Nije dato, ${d.uneo_ime}: ${d.napomena}`;el("div",x,st,d.ponisteno?"pon":"");
if(d.sukob)el("span",x,"Sukob: isti lek je upisan više puta nego što treba. Proverite sa onim ko je upisao.","up");if(d.ceka)el("small",x,"Sačuvano na telefonu, čeka slanje.");
if(d.greska){el("p",x,"Nije prihvaćeno: "+d.greska,"greska");dug(x,"Skloni ovaj upis",()=>{snimiRed(red().filter(y=>y.p.p_id!==d.id));crtaj()})}
if(d.ponisteno)el("small",x,`Poništio/la ${d.ponistio_ime}: ${d.razlog}`);else if(!d.ceka&&!d.greska&&smeDavanje()&&(S.uloga!=="CLAN"||d.uneo===S.ja))dug(x,"Poništi",()=>prozor("Poništiti upis?",[["v","Razlog","text"]],[["Poništi upis",async v=>{await zovi("vd_ponisti_davanje",{p_id:d.id,p_razlog:v.v});zatvori();potpis="";await povuci()}],["Ostavi",null]],"Upis ostaje vidljiv kao poništen."))}
function sati(t){const treba=t.koliko_puta_dnevno,pr=(t.sati.length?t.sati:t.sati_predlog)||[],n=treba||pr.length||1,polja=[["od","Prvi dan","date",t.vazi_od||S.danas]];for(let i=0;i<n;i++)polja.push(["s"+i,n>1?`Sat, ${i+1}. davanje`:"Sat","time",pr[i]||""]);
prozor(t.naziv,polja,[["Potvrdi",async v=>{await zovi("vd_potvrdi_sate",{p_terapija:t.id,p_od:v.od||null,p_sati:Object.keys(v).filter(k=>k!=="od"&&v[k]).map(k=>v[k])});zatvori();potpis="";await povuci()},"g"],["Odustani",null]],[opis(t),...(t.trajanje_dana?[`Trajanje: ${t.trajanje_dana} dana.`]:[]),...(t.sati.length?[]:pr.length?["Upisani sati su samo predlog. Promenite ih ako treba."]:[]),...(t.upozorenje?[el("span",null,t.upozorenje,"up")]:[])])}

function crtajDanas(g){el("h1",g,"Danas, "+dan(S.danas));
const h=S.pitanja.filter(q=>q.hitno&&!q.istorija_odgovora.length);if(h.length){const c=el("div",g,null,"k hitno");el("b",c,S.uloga==="VETERINAR"?`Hitna pitanja za vas: ${h.length}`:`Veterinar još nije odgovorio na hitna pitanja: ${h.length}`);const r=el("div",c,null,"red");dug(r,"Otvori pitanja",()=>idi("pitanja"),"g")}
const ne=S.terapije.filter(t=>t.stanje==="CEKA_ODGOVOR"&&/NE DAVATI/.test(t.upozorenje||""));for(const t of ne){const c=el("div",g,null,"k stop");el("b",c,"Ne davati: "+t.naziv);el("p",c,t.upozorenje.replace(/^NE DAVATI\s*/,"").replace(/^./,x=>x.toUpperCase()))}
const pr=S.terapije.filter(t=>t.stanje==="PROPISANA");if(pr.length){el("h2",g,"Novo, čeka prvi dan i sate");for(const t of pr){const c=el("div",g,null,"k");el("b",c,t.naziv);el("small",c,opis(t));if(t.upozorenje)el("span",c,t.upozorenje,"up");if(smeSate())dug(el("div",c,null,"red"),"Potvrdi prvi dan i sate",()=>sati(t),"g");else el("small",c,"Potvrđuje vlasnik ili veterinar.")}}
const L=[];for(const t of S.terapije.filter(vazi)){const s=t.sati.length?t.sati:t.sati_predlog;if(s.length)for(const x of s)L.push([x,t]);else L.push(["",t]);const poz=new Set(s.length?s:[null]);for(const d of danasnja(t.kljuc))if(!poz.has(d.termin)){poz.add(d.termin);L.push([d.termin||"",t,true])}}
L.sort((a,b)=>(a[0]||"99").localeCompare(b[0]||"99")||a[1].naziv.localeCompare(b[1].naziv));
el("h2",g,"Raspored");if(!L.length)el("p",g,"Za danas nema terapije.");const sad=sat(new Date());let pre=null;
for(const[x,t,stari]of L){if(x!==pre){el("h2",g,x||"Bez upisanog sata");pre=x}const c=el("div",g,null,"k"),z=danasnja(t.kljuc).filter(d=>(d.termin||"")===x),v=vaze(z);if(v.some(d=>d.sukob))c.className="k sukob";el("b",c,t.naziv);el("small",c,opis(t));
if(x)el("span",c,stari?"stari termin":t.sati.length?"sat potvrdio: "+ULOGE[t.sati_potvrdio]:"sat je predlog","zn");if(!v.length&&x&&x<sad&&!stari)el("span",c,"kasni","zn c");
if(t.upozorenje)el("span",c,t.upozorenje,"up");if(t.napomena)el("small",c,t.napomena);const drugi=vaze(danasnja(t.kljuc)).filter(d=>d.status==="DATO"&&(d.termin||"")!==x);if(!v.length&&drugi.length)el("small",c,"Danas dato i u "+drugi.map(d=>sat(new Date(d.dato_u))).join(", "));
for(const d of z)redDavanja(c,d);if(smeDavanje()&&!v.length&&!stari){const r=el("div",c,null,"red");dug(r,"Dato",()=>daj(t,x||null),"g");dug(r,"Dato ranije",()=>drugoVreme(t,x||null));dug(r,"Nije dato",()=>nijeDato(t,x||null))}else if(smeDavanje()&&!x&&v.length)dug(el("div",c,null,"red"),"Dato još jednom",()=>daj(t,null))}
if(S.pacijent.ne_davati.length){el("h2",g,"Ne davati bez odobrenja");const c=el("div",g,null,"k");for(const n of S.pacijent.ne_davati){el("b",c,n.naziv);el("small",c,n.razlog)}}}

function posledice(o){return(o.posledica||[]).map(p=>{const t=S.terapije.find(x=>x.id===p.terapija_id);return`${t?.naziv||"Lek"}: ${STANJA[p.novo_stanje]}`})}
function odgovorTekst(q,a){const o=q.odgovori.find(x=>x.kljuc===a.kljuc);return[o?.tekst,...Object.entries(a.unosi).map(([k,v])=>`${k==="tekst"?"":labela(k)+": "}${jeDan(k)?dan(v):v}`)].filter(Boolean).join(". ")}
function odgovori(q,o){const vet=S.uloga==="VETERINAR",tr=(o?o.trazi_unos:q.trazi_unos)||[],polja=tr.map(k=>["u_"+k,labela(k),jeDan(k)?"date":/tekst|kako|sati_po|za_svaki|kada/.test(k)?"area":k==="telefon"?"tel":"text"]);if(!vet)polja.push(["preneo","Kako je stigao odgovor (Viber, telefon) i kada","text"]);
const uv=[];if(o)uv.push("Odgovor: "+o.tekst);const p=o?posledice(o):[];if(p.length){const d=el("div",null,null,"up");el("b",d,"Šta se menja:");for(const x of p)el("div",d,x);uv.push(d)}else uv.push("Ovaj odgovor ne menja nijedan lek sam od sebe.");if(!vet)uv.push("Prenosite odgovor veterinara. To će pisati uz odgovor.");
const id=uid();prozor(q.pitanje,polja,[["Potvrdi odgovor",async v=>{const u={};for(const k of tr){if(!v["u_"+k])throw Error("Nedostaje: "+labela(k));u[k]=v["u_"+k]}if(!vet&&!v.preneo)throw Error("Napišite kako je stigao odgovor.");await zovi("vd_odgovori",{p_id:id,p_pitanje:q.id,p_kljuc:o?.kljuc||null,p_unosi:u,p_preneo:vet?null:v.preneo});zatvori();potpis="";await povuci()},"g"],["Odustani",null]],uv)}
function crtajPitanja(g){const vet=S.uloga==="VETERINAR",sme=vet||S.uloga==="VLASNIK",ot=S.pitanja.filter(q=>!q.istorija_odgovora.length).sort((a,b)=>b.hitno-a.hitno||a.redosled-b.redosled),od=S.pitanja.filter(q=>q.istorija_odgovora.length);el("h1",g,"Pitanja za veterinara");el("p",g,ot.length?`Čeka odgovor: ${ot.length} od ${S.pitanja.length}`:"Na sva pitanja je odgovoreno.");
const dugmad=(c,q)=>{if(q.tip==="izbor")for(const o of q.odgovori)dug(c,o.tekst,()=>odgovori(q,o),"izbor");else dug(el("div",c,null,"red"),"Napiši odgovor",()=>odgovori(q,null),"g")};
for(const q of ot){const c=el("div",g,null,"k"+(q.hitno?" hitno":""));if(q.hitno)el("span",c,"hitno","zn c");if(q.dodao_ime)el("span",c,"pita: "+q.dodao_ime,"zn");el("h2",c,q.pitanje).style.marginTop="4px";if(q.zasto)el("p",c,q.zasto);if(vet)dugmad(c,q);else if(sme){const d=el("details",c);el("summary",d,"Veterinar mi je odgovorio, prenosim odgovor");dugmad(d,q)}}
if(od.length)el("h2",g,"Odgovoreno");for(const q of od){const c=el("div",g,null,"k"),[a,...st]=q.istorija_odgovora;el("b",c,q.pitanje);el("p",c,odgovorTekst(q,a));el("small",c,`${a.preneo?`Odgovor veterinara preneo/la ${a.uneo_ime} (${a.preneo})`:a.uneo_ime}, upisano ${kad(a.kad)}`);
for(const s of st)el("small",c,`Ranije: ${odgovorTekst(q,s)} (${s.uneo_ime}, ${kad(s.kad)})`);if(sme){const d=el("details",c);el("summary",d,"Promeni odgovor");dugmad(d,q)}}
dug(el("div",g,null,"red"),"Dodaj pitanje",()=>{const id=uid();prozor("Novo pitanje",[["q","Pitanje za veterinara","area"],["z","Zašto pitate (po želji)","area"]],[["Pošalji",async v=>{await zovi("vd_dodaj_pitanje",{p_id:id,p_pacijent:pac,p_pitanje:v.q,p_zasto:v.z,p_hitno:false});zatvori();potpis="";await povuci()},"g"],["Odustani",null]])})}

function crtajTerapiju(g){el("h1",g,"Terapija");for(const s of["AKTIVNA","PROPISANA","CEKA_ODGOVOR","UKINUTA"]){const l=S.terapije.filter(t=>t.stanje===s);if(!l.length)continue;el("h2",g,STANJA[s].replace(/^./,c=>c.toUpperCase())+` (${l.length})`);for(const t of l){const c=el("div",g,null,"k");el("b",c,t.naziv);el("small",c,opis(t));if(t.doza_napomena)el("small",c,t.doza_napomena);
el("small",c,"Sati: "+(t.sati.length?t.sati.join(", ")+`, potvrdio ${ULOGE[t.sati_potvrdio]}`:t.sati_predlog.length?t.sati_predlog.join(", ")+" (predlog)":"nije upisano"));el("small",c,`Od: ${dan(t.vazi_od)||"nije upisano"} · Do: ${dan(t.vazi_do)||"nije upisano"}`);if(t.upozorenje)el("span",c,t.upozorenje,"up");if(t.napomena)el("small",c,t.napomena);
const q=S.pitanja.find(q=>q.istorija_odgovora.length&&q.odgovori.some(o=>(o.posledica||[]).some(p=>p.terapija_id===t.id)));if(q)el("p",c,"Odgovor veterinara: "+odgovorTekst(q,q.istorija_odgovora[0]));
const d=el("details",c);el("summary",d,"Izvor podatka");for(const i of[].concat(t.izvor||[]))el("small",d,`${i.ko}: ${i.odakle}`);if(smeSate()&&(s==="AKTIVNA"||s==="PROPISANA"))dug(el("div",c,null,"red"),t.sati.length?"Promeni sate":"Potvrdi prvi dan i sate",()=>sati(t))}}}
function crtajIstoriju(g){el("h1",g,"Istorija");dug(el("div",g,null,"red"),"Dodaj napomenu",()=>{const id=uid();prozor("Napomena",[["t","Šta se desilo?","area"]],[["Upiši",async v=>{await zovi("vd_dodaj_napomenu",{p_id:id,p_pacijent:pac,p_tekst:v.t});zatvori();potpis="";await povuci()},"g"],["Odustani",null]])},"g");
const p=S.pacijent,c=el("div",g,null,"k");el("b",c,p.ime);el("small",c,[p.vrsta,p.rasa,p.pol,p.datum_rodjenja&&"rođen "+dan(p.datum_rodjenja),p.kastriran&&"kastriran "+dan(p.kastriran)].filter(Boolean).join(", "));for(const m of S.merenja)el("small",c,`${m.vrsta}: ${m.vrednost} ${m.jedinica}${m.datum?", "+dan(m.datum):""}${m.napomena?" ("+m.napomena+")":""}`);for(const a of p.alergije)el("small",c,"Alergije: "+a.tekst);el("small",c,"Alergije na lekove: "+(p.alergije_na_lekove||"nije upisano"));
for(const h of S.istorija){const k=el("div",g,null,"k");el("b",k,[dan(h.datum)||"Datum nije poznat",h.sat,h.tacnost==="priblizno"&&"(približno)"].filter(Boolean).join(" "));el("p",k,h.tekst);el("small",k,h.uneo_ime?`${h.uneo_ime}, ${ULOGE[h.uloga]}`:h.izvor?.ko?`Izvor: ${h.izvor.ko}, ${h.izvor.odakle}`:"")}}
function crtajLjude(g){if(moji.length>1){el("h1",g,"Pacijenti");for(const m of moji)dug(g,m.ime+(m.id===pac?" ✓":""),()=>{pac=m.id;mem.s("vd_pac",pac);potpis="";tab="danas";return povuci()},"izbor")}
el("h1",g,"Ljudi");if(S.pacijent.klinika)el("p",g,S.pacijent.klinika+(S.pacijent.zaduzeni_vet_ime?". Zaduženi veterinar: "+S.pacijent.zaduzeni_vet_ime:""));for(const c of S.clanovi){const k=el("div",g,null,"k");el("b",k,c.ime);el("small",k,ULOGE[c.uloga]);if(S.uloga==="VLASNIK"&&c.id!==S.ja)dug(el("div",k,null,"red"),"Ukloni pristup",()=>prozor(`Ukloniti pristup: ${c.ime}?`,[],[["Ukloni",async()=>{await zovi("vd_ukloni_clana",{p_pacijent:pac,p_osoba:c.id});zatvori();potpis="";await povuci()}],["Ostavi",null,"g"]],"Odmah gubi pristup. Njegovi upisi ostaju."))}
if(S.uloga==="VLASNIK"){const r=el("div",g,null,"red"),poz=(u,ime)=>prozor(u==="VETERINAR"?"Poziv za veterinara":"Poziv za člana porodice",[["i","Ime koje će svi videti","text",ime]],[["Napravi poziv",async v=>{const k=await zovi("vd_napravi_poziv",{p_pacijent:pac,p_uloga:u,p_ime:v.i}),l=location.origin+location.pathname+"#poziv="+k;prozor("Poziv za: "+v.i,[["l","Link","text",l]],[["Kopiraj link",async()=>{try{await navigator.clipboard.writeText(l);$("dlge").textContent="Kopirano."}catch{document.querySelector("#dlgb input").select();$("dlge").textContent="Označeno, kopirajte."}},"g"],["Zatvori",null]],"Pošaljite ga samo toj osobi. Važi 48 sati i samo jednom.")},"g"],["Odustani",null]]);dug(r,"Pozovi veterinara",()=>poz("VETERINAR",""),"g");dug(r,"Pozovi člana porodice",()=>poz("CLAN",""))}
dug(el("div",g,null,"red"),"Odjavi se",odjava)}

const TAB={danas:["Danas",crtajDanas],pitanja:["Pitanja",crtajPitanja],terapija:["Terapija",crtajTerapiju],istorija:["Istorija",crtajIstoriju],ljudi:["Ljudi",crtajLjude]};
function idi(t){tab=t;crtaj();scrollTo(0,0)}
function crtajVezu(){const n=red().length;$("vezat").textContent=(mreza?osvezeno?"Osveženo u "+osvezeno:"Učitavam…":"Nema veze, prikaz je od "+(osvezeno||"ranije"))+(n?` · čeka slanje: ${n}`:"")}
function crtaj(){const g=$("glavno");$("vrh").hidden=$("dno").hidden=!S;if(!ses)return crtajPrijavu();g.textContent="";if(!S){el("h1",g,"Vet dnevnik");el("p",g,mreza?"Ovaj nalog još nema pristup nijednom pacijentu. Otvorite link poziva koji ste dobili.":"Nema veze sa internetom.");const r=el("div",g,null,"red");dug(r,"Pokušaj ponovo",()=>povuci(),"g");dug(r,"Odjavi se",odjava);return}
$("ime").textContent=S.pacijent.ime;$("uloga").textContent=ULOGE[S.uloga];$("okr").textContent=A.okruzenje||"";$("okr").hidden=!A.okruzenje;const n=$("nav");n.textContent="";const ceka=S.pitanja.filter(q=>!q.istorija_odgovora.length).length;for(const[k,[l]]of Object.entries(TAB)){const b=dug(n,l+(k==="pitanja"&&ceka?` (${ceka})`:""),()=>idi(k));if(k===tab)b.setAttribute("aria-current","page")}TAB[tab][1](g);crtajVezu()}
$("osvezi").onclick=()=>{potpis="";povuci()};addEventListener("online",()=>povuci(true));document.addEventListener("visibilitychange",()=>{if(!document.hidden&&ses)povuci(true)});setInterval(()=>{if(!document.hidden&&ses)povuci(true)},30000);
addEventListener("hashchange",async()=>{if(!kod())return;if(ses){await primi();await povuci()}else crtaj()});
(async()=>{if(!ses)return crtaj();$("glavno").textContent="Učitavam…";if(kod())await primi();await povuci();if(!S)crtaj()})();
