const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
let ownerType="pf",seq=0,currentLogo=null;
const HANDOFF_ENDPOINT="https://bancoimob-bronca.vercel.app/api/contract-handoff";
const BANCOIMOB_BASE="https://bancoimob-bronca.vercel.app";
let handoffToken=null,previewWindow=null;
/* CG pelo BancoImob: handoff do imóvel, passe do ADM ou página de
 * contrato gerado. Fora disso é o CG normal, que não muda. */
const CG_VIA_BI=(()=>{const q=new URLSearchParams(location.search);return Boolean(q.get("handoff")||q.get("sso")||q.get("contrato"))})();
window.CG_VIA_BI=CG_VIA_BI;
let agencyPresets={};
try{agencyPresets=JSON.parse(localStorage.getItem("cgAgencyPresets")||"{}")||{}}catch(e){agencyPresets={}}
function rememberAgencyPresets(presets){
  if(!presets||typeof presets!=="object")return;
  agencyPresets=presets;
  try{localStorage.setItem("cgAgencyPresets",JSON.stringify(presets))}catch(e){}
}
/* Trocar o banco da imobiliária preenche agência/conta/tipo/PIX do preset
 * salvo. Os campos continuam editáveis: é valor preenchido, nunca travado. */
function applyBrokerPreset(code){
  const preset=agencyPresets[code];
  if(!preset)return;
  if(preset.agency!==undefined)$("brokerAgency").value=preset.agency||"";
  if(preset.accountType)$("brokerAccountType").value=preset.accountType;
  if(preset.account!==undefined)$("brokerAccount").value=preset.account||"";
  if(preset.pix!==undefined)$("brokerPix").value=preset.pix||"";
  if(preset.pixHolder!==undefined&&$("brokerPixHolder"))$("brokerPixHolder").value=preset.pixHolder||"";
}

function d(s){return(s||"").replace(/\D/g,"")}
/* Teleporte: a página pula direto (sem deslizar) até o campo que está
 * impedindo de gerar/enviar, foca nele e destaca por alguns segundos. */
function cgShake(el){
  if(!el)return;
  el.classList.remove("cg-shake");void el.offsetWidth;el.classList.add("cg-shake");
  setTimeout(()=>el.classList.remove("cg-shake"),900);
}
window.cgShake=cgShake;
function cgTeleportTo(el){
  if(!el)return;
  const fold=el.closest?.(".signer-card.cg-fold-closed");
  if(fold&&window.cgOpenSignerFold)window.cgOpenSignerFold(fold);
  const card=el.closest?.(".card.cg-collapsed");
  if(card){
    card.classList.remove("cg-collapsed");
    const body=card.querySelector(".card-body");if(body)body.style.display="";
    card.querySelector(".card-title")?.setAttribute("aria-expanded","true");
  }
  const root=document.documentElement,prevBehavior=root.style.scrollBehavior;
  root.style.scrollBehavior="auto";
  el.scrollIntoView({behavior:"instant",block:"center"});
  root.style.scrollBehavior=prevBehavior;
  const prevOutline=el.style.outline,prevOffset=el.style.outlineOffset;
  el.style.outline="3px solid #b52332";el.style.outlineOffset="2px";
  setTimeout(()=>{el.style.outline=prevOutline;el.style.outlineOffset=prevOffset},3500);
  try{el.focus({preventScroll:true})}catch(e){try{el.focus()}catch(_){}}
}
window.cgTeleportTo=cgTeleportTo;
function v(i){const e=$(i);return e?(e.value||"").trim():""}
function cgTime(id){return v(id)||(CG_VIA_BI?"14:00":"")}
if(CG_VIA_BI){if($("checkinTime"))$("checkinTime").value="14:00";if($("checkoutTime"))$("checkoutTime").value="14:00"}
/* Fluxo BI: RG de qualquer pessoa e Pix do proprietário são opcionais
 * de verdade (sem RG o contrato nem cita RG; sem Pix do locador o
 * texto bancário omite o Pix dele). Nada de alerta/pendência cobrando
 * os dois. O Pix da imobiliária continua obrigatório. */
const CG_BI_OPTIONAL_FIELDS=["ownerPfRg","ownerRg","tenantRg","w1Rg","w2Rg","ownerPix"];
if(CG_VIA_BI)CG_BI_OPTIONAL_FIELDS.forEach(id=>{const el=$(id);if(el)el.dataset.optional="1"});
// Lê valores monetários digitados no padrão brasileiro, com ou sem prefixo R$.
function moneyNumber(value){const raw=String(value??"").trim().replace(/[^0-9,.-]/g,"");if(!raw)return 0;const normalized=raw.includes(",")?raw.replace(/\./g,"").replace(",","."):raw;const n=Number(normalized);return Number.isFinite(n)?n:0}
function moneyValue(id){return moneyNumber($(id)?.value)}
function formatMoneyField(input){const n=moneyNumber(input.value);input.value=input.value.trim()?fmt.format(n):""}
function prepareMoneyField(input){input.addEventListener("focus",()=>{if(input.value.trim())input.value=moneyNumber(input.value).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});setTimeout(()=>{try{input.select()}catch(e){}},30)});input.addEventListener("blur",()=>formatMoneyField(input))}
function cpfMask(s){let x=d(s).slice(0,11);return x.length>9?x.slice(0,3)+"."+x.slice(3,6)+"."+x.slice(6,9)+"-"+x.slice(9):x.length>6?x.slice(0,3)+"."+x.slice(3,6)+"."+x.slice(6):x.length>3?x.slice(0,3)+"."+x.slice(3):x}
function cpfOk(s){let x=d(s);if(x.length!==11||/^([0-9])\1{10}$/.test(x))return false;let z=0;for(let i=0;i<9;i++)z+=+x[i]*(10-i);let a=z*10%11;a=a===10?0:a;if(a!==+x[9])return false;z=0;for(let i=0;i<10;i++)z+=+x[i]*(11-i);a=z*10%11;a=a===10?0:a;return a===+x[10]}

[["ownerCpf","ownerCpfStatus"],["ownerPfCpf","ownerPfCpfStatus"],["tenantCpf","tenantCpfStatus"]].forEach(([i,s])=>{
  $(i).oninput=()=>$(i).value=cpfMask($(i).value);
  $(i).onblur=()=>{const ok=cpfOk($(i).value),e=$(s);e.textContent=$(i).value?(ok?"✓ CPF válido":"✕ CPF inválido"):"";e.className="status "+(ok?"ok":"bad")}
});
["w1Cpf","w2Cpf"].forEach(i=>$(i).oninput=()=>$(i).value=cpfMask($(i).value));

function cepMask(s){let x=d(s).slice(0,8);return x.length>5?x.slice(0,5)+"-"+x.slice(5):x}
function cep(prefix,id){
  $(id).oninput=()=>$(id).value=cepMask($(id).value);
  $(id).onblur=()=>{
    const x=d($(id).value); if(x.length!==8)return;
    fetch("https://viacep.com.br/ws/"+x+"/json/").then(r=>r.json()).then(o=>{
      if(o.erro)return;
      [prefix+"Street",prefix+"Bairro",prefix+"City",prefix+"Uf"].forEach((k,j)=>{const el=$(k);if(el&&!el.value.trim()&&[o.logradouro,o.bairro,o.localidade,o.uf][j]){el.value=[o.logradouro,o.bairro,o.localidade,o.uf][j];el.dispatchEvent(new Event("input",{bubbles:true}))}});
    }).catch(()=>{});
  };
}
cep("owner","ownerCep");cep("tenant","tenantCep");cep("property","propertyCep");

document.querySelectorAll("[data-owner-type]").forEach(b=>b.onclick=()=>{
  ownerType=b.dataset.ownerType;
  b.closest(".toggle-row")?.querySelectorAll(".pill").forEach(x=>x.classList.remove("active"));
  b.classList.add("active");
  $("ownerPJ").classList.toggle("hidden",ownerType!=="pj");
  $("ownerPF").classList.toggle("hidden",ownerType!=="pf");
});

function dates(){
  const a=$("checkin").value,b=$("checkout").value,s=$("dateStatus");
  if(!a||!b){$("nights").value="";s.textContent="";return true}
  const n=(new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/86400000;
  if(n<=0){$("nights").value="";s.textContent="✕ Check-out precisa ser posterior ao check-in.";s.className="status bad";return false}
  $("nights").value=n;s.textContent="✓ "+n+" diária(s).";s.className="status ok";return true
}
$("checkin").onchange=()=>{$("checkout").min=$("checkin").value;dates()};
$("checkout").onchange=dates;

function money(){
  const r=moneyValue("rentValue")||0,c=moneyValue("cleanValue")||0,q=+$("commissionPct").value||0,s=(moneyValue("reservationOwnerValue")||0)+(moneyValue("reservationBrokerValue")||0);
  $("totalValue").textContent=fmt.format(r+c);
  $("commissionValue").textContent=fmt.format(r*q/100);
  $("balanceValue").textContent=fmt.format(Math.max(0,r+c-s));
  $("reservationTotalValue").textContent=fmt.format(s);
  updateInstallmentBalances();
}
["rentValue","cleanValue","reservationOwnerValue","reservationBrokerValue","cautionValue","excessPersonFine","furnitureFine"].forEach(id=>{const input=$(id);prepareMoneyField(input);if(input.value.trim())formatMoneyField(input);});
["rentValue","cleanValue","commissionPct","reservationOwnerValue","reservationBrokerValue"].forEach(i=>$(i).oninput=money);money();

$("btnAddInstallment").onclick=()=>{
  seq++;
  const x=document.createElement("div");
  x.className="installment";
  x.innerHTML='<div class="installment-title"><b>PARCELA '+seq+'</b><span class="installment-balance">Falta depois desta: R$ 0,00</span><button type="button" class="remove">Remover</button></div><div class="grid"><div class="field c4"><label>Data do pagamento</label><input class="pdate" type="date"></div><div class="field c4"><label>Valor desta parcela (R$)</label><input class="pvalue" type="text" inputmode="decimal" autocomplete="off" placeholder="R$ 0,00"></div><div class="field c4"><label>Pagar para</label><select class="ptarget"><option value="owner">Conta do locador</option><option value="broker">Conta da imobiliária</option></select></div></div>';
  x.querySelector(".remove").onclick=()=>{
    const parent=x.parentNode,next=x.nextSibling;
    x.remove();renum();updateInstallmentBalances();
    document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    if(window.cgShowUndo)window.cgShowUndo("Parcela removida",()=>{
      if(next&&next.parentNode===parent)parent.insertBefore(x,next);else parent.appendChild(x);
      renum();updateInstallmentBalances();
      document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    });
  };
  x.querySelector(".pvalue").oninput=updateInstallmentBalances;
  x.querySelector(".pvalue").onfocus=()=>{const el=x.querySelector(".pvalue");if(el.value.trim())el.value=moneyNumber(el.value).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})};
  x.querySelector(".pvalue").onblur=()=>{const el=x.querySelector(".pvalue");if(el.value.trim())el.value=fmt.format(moneyNumber(el.value));updateInstallmentBalances()};
  $("installments").appendChild(x);renum();updateInstallmentBalances();
};
function renum(){
  const xs=document.querySelectorAll(".installment");
  xs.forEach((x,i)=>{x.querySelector("b").textContent="PARCELA "+(i+1);x.querySelector(".remove")?.setAttribute("aria-label","Remover parcela "+(i+1))});
}

function updateInstallmentBalances(){
  const base=(moneyValue("rentValue")||0)+(moneyValue("cleanValue")||0)-(moneyValue("reservationOwnerValue")||0)-(moneyValue("reservationBrokerValue")||0);
  let saldo=base,totalParcelas=0;
  document.querySelectorAll(".installment").forEach(x=>{
    totalParcelas+=moneyNumber(x.querySelector(".pvalue").value);
    saldo=Math.max(0,saldo-moneyNumber(x.querySelector(".pvalue").value));
    const e=x.querySelector(".installment-balance");
    if(e)e.textContent="Falta depois desta: "+fmt.format(saldo);
  });
  const summary=$("installmentsSummary");
  if(summary){
    const qtd=document.querySelectorAll(".installment").length;
    summary.textContent=qtd?("Parcelas: "+fmt.format(totalParcelas)+" · Falta após as parcelas: "+fmt.format(saldo)):"Sem parcelas: falta após a reserva "+fmt.format(Math.max(0,base))+".";
  }
}
function br(s){if(!s)return"";const p=s.split("-");return p.length===3?p[2]+"/"+p[1]+"/"+p[0]:s}
function addr(p){return[v(p+"Street"),v(p+"Number"),v(p+"Comp"),v(p+"Bairro"),v(p+"City"),v(p+"Uf"),v(p+"Cep")].filter(Boolean).join(", ")}
function owner(){
  return ownerType==="pf"
    ? v("ownerPfName")+", "+v("ownerPfCivil")+", "+v("ownerPfJob")+", RG "+v("ownerPfRg")+" e CPF "+v("ownerPfCpf")
    : v("ownerName")+", CNPJ "+v("ownerCnpj")+" Representante legal: "+v("ownerRep")+" RG "+v("ownerRg")+" e inscrito no CPF "+v("ownerCpf");
}
function longDate(s){
  if(!s)return longToday();
  const p=s.split("-"); if(p.length!==3)return longToday();
  const m=["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  return +p[2]+" de "+m[+p[1]-1]+" de "+p[0];
}
function longToday(){return longDate(new Date().toISOString().slice(0,10))}
function moneyText(n){return fmt.format(n||0)}
function numText(n){return (n||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}
const units=["zero","um","dois","três","quatro","cinco","seis","sete","oito","nove"],teens=["dez","onze","doze","treze","quatorze","quinze","dezesseis","dezessete","dezoito","dezenove"],tens=["","","vinte","trinta","quarenta","cinquenta","sessenta","setenta","oitenta","noventa"],hundreds=["","cento","duzentos","trezentos","quatrocentos","quinhentos","seiscentos","setecentos","oitocentos","novecentos"];
function words1000(n){
  if(n<10)return units[n];
  if(n<20)return teens[n-10];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?" e "+units[n%10]:"");
  if(n===100)return"cem";
  return hundreds[Math.floor(n/100)]+(n%100?" e "+words1000(n%100):"");
}
function words(n){
  n=Math.round(Number(n)||0);
  if(n<1000)return words1000(n);
  const groups=[];
  const mil=Math.floor(n/1000),rest=n%1000;
  if(mil===1)groups.push("mil"); else groups.push(words1000(mil)+" mil");
  if(rest)groups.push(words1000(rest));
  return groups.join(" e ");
}
function moneyWords(n){
  n=Number(n)||0;
  const reais=Math.floor(n),cent=Math.round((n-reais)*100);
  let s=(reais===1?"um real":words(reais)+" reais");
  if(cent)s+=" e "+words(cent)+" centavos";
  return s;
}

function ensureSpace(doc,state,need){
  if(state.y+need>268){doc.addPage();state.y=50;pageHeader(doc,currentLogo)}
}
function cgCaptureBold(t){const m=String(t??"").match(/^(\s*)([\s\S]*?)(\s*)$/);return m[2]?m[1]+"**"+m[2]+"**"+m[3]:String(t??"")}
function richText(doc,label,runs,state){if(Array.isArray(window.__cgTextCapture))window.__cgTextCapture.push((label?cgCaptureBold(label):"")+runs.map(r=>r.bold?cgCaptureBold(r.text):r.text).join(""));
  doc.setFont("helvetica","normal");doc.setFontSize(10.5);
  const width=172,lineH=5,x=20,tokens=[];
  const push=(t,b)=>String(t??"").split(/(\s+)/).forEach(q=>{if(q)tokens.push({t:q,b})});
  push(label,true);runs.forEach(r=>push(r.text,r.bold));
  const lines=[],line=[];let w=0;
  for(const tok of tokens){
    const space=/^\s+$/.test(tok.t);
    doc.setFont("helvetica",tok.b?"bold":"normal");
    const tw=doc.getTextWidth(tok.t);
    if(space&&line.length===0)continue;
    if(!space&&line.length&&w+tw>width){lines.push([...line]);line.length=0;w=0}
    if(line.length===0&&space)continue;
    line.push(tok);w+=tw;
  }
  if(line.length)lines.push(line);
  const need=lines.length*lineH+3;ensureSpace(doc,state,need);
  lines.forEach((ln,i)=>{let xx=x;ln.forEach(tok=>{doc.setFont("helvetica",tok.b?"bold":"normal");doc.text(tok.t,xx,state.y+i*lineH);xx+=doc.getTextWidth(tok.t)})});
  state.y+=need;
}
function paragraph(doc,label,text,state,opt={}){if(Array.isArray(window.__cgTextCapture))window.__cgTextCapture.push((label?cgCaptureBold(label):"")+(opt.boldAll?cgCaptureBold(text):text));
  doc.setFont("helvetica","normal");doc.setFontSize(10.5);
  const width=172,lineH=5,x=20;
  doc.setFont("helvetica","bold");
  const labelW=label?doc.getTextWidth(label):0;
  doc.setFont("helvetica",opt.boldAll?"bold":"normal");
  const lines=label?doc.splitTextToSize(text,width-labelW):doc.splitTextToSize(text,width);
  const need=lines.length*lineH+3;
  ensureSpace(doc,state,need);
  if(label){
    doc.setFont("helvetica","bold");doc.text(label,x,state.y);
    doc.setFont("helvetica",opt.boldAll?"bold":"normal");
    if(lines.length){
      doc.text(lines[0],x+labelW,state.y);
      for(let i=1;i<lines.length;i++)doc.text(lines[i],x,state.y+i*lineH);
    }
  }else{
    doc.text(lines,x,state.y,{lineHeightFactor:1});
  }
  state.y+=need;
}
let logoCache;
function loadLogo(){
  if(logoCache)return Promise.resolve(logoCache);
  return new Promise(resolve=>{
    const i=new Image();
    i.onload=()=>{logoCache=i;resolve(i)};
    i.onerror=()=>resolve(null);
    i.src="8cfe7577-9f1e-4c6e-b5e7-e9bb65569ef7.png";
  });
}
function bankText(prefix){
  const bank=$(prefix+"BankCode")?.selectedOptions[0]?.textContent||"",agency=v(prefix+"Agency"),account=v(prefix+"Account"),type=$(prefix+"AccountType")?.selectedOptions[0]?.textContent||"",pix=v(prefix+"Pix");
  const conta=type==="CC (Corrente)"?"CC":type;
  return [bank&&bank!=="Selecione o banco"?bank.replace(" = "," - "):"",agency?"Agência "+agency:"",account?"Conta "+conta+" "+account:"",pix?"PIX "+pix:""].filter(Boolean).join(", ");
}
function bankRuns(prefix){
  const bank=$(prefix+"BankCode")?.selectedOptions[0]?.textContent||"",agency=v(prefix+"Agency"),account=v(prefix+"Account"),type=$(prefix+"AccountType")?.selectedOptions[0]?.textContent||"",pix=v(prefix+"Pix");
  const conta=type==="CC (Corrente)"?"CC":type;
  const out=[];
  if(bank&&bank!=="Selecione o banco"){out.push({text:"Banco: ",bold:true},{text:bank.replace(" = "," - "),bold:false});}
  if(agency)out.push({text:", Agência: ",bold:true},{text:agency,bold:false});
  if(account)out.push({text:", Conta "+conta+": ",bold:true},{text:account,bold:false});
  if(pix)out.push({text:", PIX: ",bold:true},{text:pix,bold:false});
  const holder=prefix==="broker"?v("brokerPixHolder"):"";
  if(holder)out.push({text:", titular da conta: ",bold:true},{text:holder,bold:false});
  return out;
}
function ownerRuns(){
  if(ownerType==="pf"){
    const rg=v("ownerPfRg");
    return [
      {text:v("ownerPfName"),bold:false},{text:", ",bold:false},{text:v("ownerPfCivil"),bold:false},{text:", ",bold:false},{text:v("ownerPfJob"),bold:false},
      ...(CG_VIA_BI&&!rg?[]:[{text:", RG ",bold:true},{text:rg,bold:false}]),
      {text:" e CPF ",bold:true},{text:v("ownerPfCpf"),bold:false}
    ];
  }
  const rg=v("ownerRg");
  return [
    {text:v("ownerName"),bold:false},{text:", ",bold:false},{text:"CNPJ ",bold:true},{text:v("ownerCnpj"),bold:false},
    {text:" Representante legal: ",bold:true},{text:v("ownerRep"),bold:false},
    ...(CG_VIA_BI&&!rg?[]:[{text:" RG ",bold:true},{text:rg,bold:false}]),
    {text:" e inscrito no CPF ",bold:true},{text:v("ownerCpf"),bold:false}
  ];
}
function tenantRuns(){
  const rg=v("tenantRg");
  return [
    {text:v("tenantName"),bold:false},{text:", ",bold:false},{text:v("tenantCivil"),bold:false},{text:", ",bold:false},{text:v("tenantJob"),bold:false},
    ...(CG_VIA_BI&&!rg?[{text:", inscrito no CPF: ",bold:true}]
      :[{text:", portador do RG ",bold:true},{text:rg,bold:false},{text:" inscrito no CPF: ",bold:true}]),
    {text:v("tenantCpf"),bold:false},
    {text:", residente e domiciliado à ",bold:false},{text:addr("tenant"),bold:false}
  ];
}
/* Testemunhas que existem de verdade (adicionadas): sem testemunha,
 * o bloco de testemunhas nem aparece no contrato do fluxo BI. */
function cgWitnessNames(){
  if(window.cgExtraSigners)try{window.cgExtraSigners()}catch(e){}
  return [v("w1Name"),v("w2Name")].filter(Boolean);
}
function addPdfFooter(doc){
  for(let p=1;p<=doc.getNumberOfPages();p++){
    doc.setPage(p);
    doc.setFont("helvetica","normal");doc.setFontSize(7.5);
    doc.text("E. Bronca Corretora de Imóveis",105,280,{align:"center"});
    doc.text("CRECI: 199.167-F",105,283.5,{align:"center"});
    doc.text("Estrada Mario de Moraes 1033, casa 1, Juquehy, São Sebastião/SP",105,287,{align:"center"});
    doc.text("(12) 98123-5534",105,290.5,{align:"center"});
  }
}
function pageHeader(doc,logo){
  if(logo)doc.addImage(logo,"PNG",92,5,26,20);
  doc.setFont("helvetica","bold");doc.setFontSize(8);
  doc.text("Erica Bronca",105,29,{align:"center"});
  doc.text("CRECI: 199.167-F",105,33,{align:"center"});
}
async function pdf(previewOnly=false){
  if(!previewOnly&&$("checkin").value&&$("checkout").value&&!dates())return alert("Corrija as datas antes de gerar.");
  if(!window.jspdf||!window.jspdf.jsPDF)return alert("O motor de PDF não foi carregado. No navegador, permita o script externo usado pelo gerador (jsDelivr) para gerar o arquivo PDF.");
  if(!previewOnly&&v("tenantCpf")&&!cpfOk(v("tenantCpf")))return alert("CPF do locatário inválido.");
  if(!previewOnly&&(!v("tenantName")||!v("propertyStreet")||!v("checkin")||!v("checkout")))return alert("Preencha nome do locatário, imóvel e datas.");

  const J=window.jspdf.jsPDF,doc=new J({unit:"mm",format:"a4"}),logo=await loadLogo();
  currentLogo=logo;
  const s={y:49}; pageHeader(doc,logo);
  doc.setFont("helvetica","bold");doc.setFontSize(16);
  doc.text("CONTRATO DE ALUGUEL DE TEMPORADA",105,s.y,{align:"center"});
  s.y+=12;doc.setFontSize(10.5);

  richText(doc,"LOCADOR: ",[...ownerRuns(),{text:" domiciliado em ",bold:false},{text:addr("owner"),bold:false},{text:".",bold:false}],s);
  richText(doc,"LOCATÁRIO: ",[...tenantRuns(),{text:".",bold:false}],s);
  richText(doc,"IMÓVEL: ",[{text:addr("property")+(v("propertyCondo")?" "+v("propertyCondo"):""),bold:false},{text:".",bold:false}],s);
  const nights=+$("nights").value||0,clean=moneyValue("cleanValue")||0,rent=moneyValue("rentValue")||0,total=rent+clean;
  richText(doc,"PRAZO: ",[
    {text:nights+" ("+words(nights)+" diárias)",bold:true},
    {text:" Iniciando a partir das ",bold:false},{text:cgTime("checkinTime")+" horas",bold:true},
    {text:" do dia ",bold:false},{text:br(v("checkin")),bold:true},
    {text:" sendo a saída no dia ",bold:false},{text:br(v("checkout")),bold:true},
    {text:" até as ",bold:false},{text:cgTime("checkoutTime")+" horas",bold:true},
    {text:", oportunidade em que o LOCATÁRIO",bold:false},{text:" devolverá as chaves na ",bold:false},{text:v("keyPlace"),bold:true},
    {text:", obrigando-se a restituir o imóvel locado no perfeito estado de conservação em que o recebeu. Será incluso no valor total desta locação, a taxa de limpeza de ",bold:false},
    {text:moneyText(clean),bold:true},{text:" que será depositada junto com o valor da reserva do imóvel.",bold:false}
  ],s);
  const ro=moneyValue("reservationOwnerValue")||0,rb=moneyValue("reservationBrokerValue")||0;
  const installments=[...document.querySelectorAll(".installment")];
  paragraph(doc,"VALOR: ","R$ "+numText(total)+" ("+moneyWords(total)+")",s,{boldAll:true});
  /* Depósito a) é o menor dos dois — geralmente o da imobiliária. */
  const reservaDepositos=[
    ...(ro?[{valor:ro,quem:"locador",bank:"owner",texto:" pagos na data de assinatura deste contrato na conta do locador "}]:[]),
    ...(rb?[{valor:rb,quem:"imobiliária",bank:"broker",texto:" pagos na data de assinatura deste contrato na conta da imobiliária, mediante depósito, transferência bancária ou PIX para a conta "}]:[])
  ].sort((a,b)=>a.valor-b.valor||(a.quem==="imobiliária"?-1:1));
  reservaDepositos.forEach((dep,i)=>{
    richText(doc,i===0?"Reserva: ":"",[
      {text:(i===0?"a) ":"b) ")+"R$ "+numText(dep.valor)+" ("+moneyWords(dep.valor)+")",bold:true},
      {text:dep.texto,bold:false},
      ...bankRuns(dep.bank),{text:".",bold:false}
    ],s);
  });
installments.forEach((x,i)=>{
    const pv=+(x.querySelector(".pvalue").value)||0;
    const pd=x.querySelector(".pdate").value;
    const target=x.querySelector(".ptarget").value;
    const who=target==="broker"?"conta do corretor":"conta do locador";

    richText(doc,"PARCELA "+(i+1)+": ",[
      {text:"R$ "+numText(pv)+" ("+moneyWords(pv)+")",bold:true},
      {text:" pagos até data ",bold:false},
      {text:br(pd),bold:true},
      {text:" na "+who+" ",bold:false},
      ...bankRuns(target==="broker"?"broker":"owner"),
      {text:".",bold:false}
    ],s);
  });
  paragraph(doc,"","Os comprovantes dos depósitos servirão como recibo do pagamento.",s);
  richText(doc,"Parágrafo 1: ",[{text:"Não cumprido pagamento nas datas estabelecidas acima ensejará uma multa de ",bold:false},{text:v("lateFinePct")+"%",bold:true},{text:" do valor da parcela inadimplida.",bold:false}],s);
  richText(doc,"CAUÇÃO: ",[{text:"Desde já, fica estabelecido que ao efetuar o check-in a locatária deixará em responsabilidade do corretor um cheque caução de ",bold:false},{text:moneyText(moneyValue("cautionValue")||0),bold:true},{text:" que será devolvido após vistoria do imóvel e constatação da integridade do imóvel.",bold:false}],s);
  paragraph(doc,"Parágrafo 1: ","deve ser enviado uma foto do cheque que será dado como caução no ato da assinatura desse contrato para consulta e análise, que poderá ser recusado caso, o CPF esteja com restrição nos órgãos de defesa do consumidor.",s);
  paragraph(doc,"RESCISÃO: ","O presente contrato destina-se única e exclusivamente para fins de aluguel de temporada, sendo intransferível, não podendo o imóvel ser sublocado, cedido ou emprestado, sob qualquer pretexto, tendo a sua rescisão automática no dies a quo.",s);
  paragraph(doc,"DESISTÊNCIA: ","Em caso de desistência do LOCATÁRIO, a título de ressarcimento pelos danos oriundos da desistência, o mesmo perderá os valores que já pagou, comprometendo-se a efetuar o pagamento do valor integral do contrato, caso o LOCADOR não consiga alugar o imóvel para o mesmo período.",s);
  richText(doc,"CAPACIDADE: ",[{text:"O imóvel locado, pelo seu sistema hidráulico, comporta a habitação máxima de ",bold:false},{text:v("capacity"),bold:true},{text:" pessoas. Se o LOCATÁRIO exceder a este número, os que excederem pagará uma multa diária de ",bold:false},{text:moneyText(moneyValue("excessPersonFine")||0),bold:true},{text:" por pessoa, independente das providências de desocupação imediata que poderão ser tomadas a critério do LOCADOR.",bold:false}],s);
  richText(doc,"CLÁUSULA PENAL: ",[{text:"A permanência no imóvel após o dies a quo implicará no pagamento em dobro do aluguel, por dia que exceder, até a sua efetiva desocupação. Neste caso, todos os outros gastos que se fizerem necessários com relação à acomodação dos inquilinos que ocupariam o imóvel, mas foram impedidos de fazê-lo devido a sua permanência abusiva no imóvel, correrão por conta do LOCATÁRIO. Em casos supervenientes que determinem a antecipação da saída do imóvel pelo LOCATÁRIO, de nenhuma forma será devolvida a quantia já paga.",bold:false}],s);
  paragraph(doc,"RESPONSABILIDADE: ","O LOCATÁRIO será responsável por qualquer multa que der causa, seja por desrespeito às leis federais, estaduais, municipais, e condominiais. A responsabilidade do LOCATÁRIO também se estende aos danos que causar ao imóvel, que deverão ser imediatamente reparados pelo mesmo. Em não cumprindo esta determinação, o LOCADOR fica autorizado a executar os reparos, independentemente de orçamento, à custa do LOCATÁRIO.",s);
  paragraph(doc,"","O LOCATÁRIO deve manter o imóvel (instalações sanitárias e elétricas, fechos, vidros, torneiras, ralos, pisos e calçadas, bem como os demais acessórios), os móveis e os utensílios em perfeito estado de conservação, e em boas condições de higiene, para assim restituí-los, quando findo ou rescindido este contrato. Havendo qualquer tipo de dano no imóvel, utensílios, móveis, piscina etc., período em que o locatário encontra-se na posse do imóvel, o locador imediatamente fará 3 orçamentos, optando pelo serviço de menor valor, que deverá ser ressarcido de pronto pelo locatário.",s);
  richText(doc,"",[{text:"Fica expressamente proibido trocar os móveis dos lugares, forçar a abertura dos armários de uso pessoal os quais estarão trancados, sendo passível de multa no valor de R$ ",bold:false},{text:numText(moneyValue("furnitureFine")||2000),bold:true},{text:" + reparação dos danos. É imprescindível que o locatário não deixe louças e lixos na casa na sua desocupação.",bold:false}],s);
  paragraph(doc,"CONDIÇÕES LEGAIS: ","Rege-se o presente contrato, naquilo em que for omisso, pela Lei n° 8245/91 e lei 12.112/2009 (lei do inquilinato), Código Civil e demais disposições pertinentes à locação de imóveis, direito de vizinhança e etc.",s);
  richText(doc,"CORRETAGEM E COMISSÃO DE CORRETAGEM: ",[
    {text:"O valor pago a título de comissão de corretagem, de ",bold:false},{text:v("commissionPct")+"%",bold:true},
    {text:" do valor total de locação, é de responsabilidade do proprietário do imóvel, que será descontado da primeira parcela que será depositado na conta indicada do corretor (",bold:false},
    ...bankRuns("broker"),{text:") na data da assinatura do contrato",bold:false}
  ],s);
  paragraph(doc,"Parágrafo 1: ","O serviço de corretagem se resume ao estabelecido no artigo 722 do Código Civil e assim, a título de cortesia, qualquer intermediação posterior poderá ser realizada pelo corretor.",s);
  richText(doc,"FORO: ",[{text:"Para dirimir eventuais controvérsias relacionadas a este contrato, elegem as partes o fórum da ",bold:false},{text:v("forum"),bold:true},{text:", renunciando a qualquer outro, por mais especial que seja.",bold:false}],s);
  richText(doc,"DESPESAS JUDICIAIS: ",[{text:"Se em razão do descumprimento de uma das cláusulas do presente contrato o LOCADOR fique obrigado a recorrer à tutela do Poder Judiciário, o LOCATÁRIO arcará com o pagamento integral das despesas e custas judiciais, assim como honorários advocatícios, na base de ",bold:false},{text:v("lawyerPct")+"%",bold:true},{text:" sob o valor da causa.",bold:false}],s);

  if(s.y>215){doc.addPage();s.y=51;pageHeader(doc,logo)}else{s.y+=8}
  paragraph(doc,"","São Sebastião /SP, "+longDate(v("contractDate"))+".",s);
  s.y+=14;doc.setFont("helvetica","normal");doc.setFontSize(10);
  doc.text("LOCADOR:",76,s.y,{align:"center"});doc.text("LOCATÁRIO:",137,s.y,{align:"center"});s.y+=15;
  doc.text("________________________",52,s.y);doc.text("________________________",126,s.y);s.y+=12;
  const witnesses=CG_VIA_BI?cgWitnessNames():["1","2"];
  if(witnesses.length){
    doc.setFont("helvetica","bold");doc.text("TESTEMUNHAS:",31,s.y);s.y+=12;doc.setFont("helvetica","normal");
    doc.text("1ª____________________",31,s.y);
    if(witnesses.length>1)doc.text("2ª____________________",128,s.y);
  }

  addPdfFooter(doc);
  if(previewOnly)return doc.output("blob");
  doc.save("Contrato_Temporada_"+(v("tenantName").replace(/\s+/g,"_")||"EBIMOB")+".pdf");
}

function docxRuns(D,runs){return runs.map(r=>new D.TextRun({text:r.text,bold:!!r.bold,font:"Arial",size:21}));}
function docxParagraph(D,label,runs,spacing=120){
  return new D.Paragraph({children:[new D.TextRun({text:label||"",bold:true,font:"Arial",size:21}),...docxRuns(D,runs)],spacing:{after:spacing,line:276}});
}
async function saveDocx(){
  if(!window.docx)return alert("O motor de DOCX não foi carregado. Permita o script externo usado pelo gerador.");
  const D=window.docx||window.Docx;
  const nights=+$("nights").value||0,clean=moneyValue("cleanValue")||0,rent=moneyValue("rentValue")||0,total=rent+clean;
  const ro=moneyValue("reservationOwnerValue")||0,rb=moneyValue("reservationBrokerValue")||0;
  const installments=[...document.querySelectorAll(".installment")];
  const children=[];
  children.push(new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:180},children:[new D.TextRun({text:"CONTRATO DE ALUGUEL DE TEMPORADA",bold:true,font:"Arial",size:28})]}));
  children.push(docxParagraph(D,"LOCADOR: ",[...ownerRuns(),{text:" domiciliado em ",bold:false},{text:addr("owner"),bold:false},{text:".",bold:false}]));
  children.push(docxParagraph(D,"LOCATÁRIO: ",[...tenantRuns(),{text:".",bold:false}]));
  children.push(docxParagraph(D,"IMÓVEL: ",[{text:addr("property")+(v("propertyCondo")?" "+v("propertyCondo"):""),bold:true},{text:".",bold:false}]));
  children.push(docxParagraph(D,"PRAZO: ",[
    {text:nights+" ("+words(nights)+" diárias)",bold:true},{text:" Iniciando a partir das ",bold:false},{text:cgTime("checkinTime")+" horas",bold:true},
    {text:" do dia ",bold:false},{text:br(v("checkin")),bold:true},{text:" sendo a saída no dia ",bold:false},{text:br(v("checkout")),bold:true},
    {text:" até as ",bold:false},{text:cgTime("checkoutTime")+" horas",bold:true},{text:", oportunidade em que o LOCATÁRIO devolverá as chaves na ",bold:false},
    {text:v("keyPlace"),bold:true},{text:", obrigando-se a restituir o imóvel locado no perfeito estado de conservação em que o recebeu. Será incluso no valor total desta locação, a taxa de limpeza de ",bold:false},
    {text:moneyText(clean),bold:true},{text:" que será depositada junto com o valor da reserva do imóvel.",bold:false}
  ]));
  children.push(docxParagraph(D,"VALOR: ",[{text:"R$ "+numText(total)+" ("+moneyWords(total)+")",bold:true}]));
  /* Depósito a) é o menor dos dois — geralmente o da imobiliária. */
  const reservaDepositosDocx=[
    ...(ro?[{valor:ro,quem:"locador",bank:"owner",texto:" pagos na data de assinatura deste contrato na conta do locador "}]:[]),
    ...(rb?[{valor:rb,quem:"imobiliária",bank:"broker",texto:" pagos na data de assinatura deste contrato na conta da imobiliária, mediante depósito, transferência bancária ou PIX para a conta "}]:[])
  ].sort((a,b)=>a.valor-b.valor||(a.quem==="imobiliária"?-1:1));
  reservaDepositosDocx.forEach((dep,i)=>{
    children.push(docxParagraph(D,i===0?"Reserva: ":"",[
      {text:(i===0?"a) ":"b) ")+"R$ "+numText(dep.valor)+" ("+moneyWords(dep.valor)+")",bold:true},
      {text:dep.texto,bold:false},...bankRuns(dep.bank),{text:".",bold:false}
    ]));
  });
  installments.forEach((x,i)=>{
    const pv=+(x.querySelector(".pvalue").value)||0,pd=x.querySelector(".pdate").value,target=x.querySelector(".ptarget").value;
    const who=target==="broker"?"conta do corretor":"conta do locador";
    children.push(docxParagraph(D,"PARCELA "+(i+1)+": ",[{text:"R$ "+numText(pv)+" ("+moneyWords(pv)+")",bold:true},{text:" pagos até data ",bold:false},{text:br(pd),bold:true},{text:" na "+who+" ",bold:false},...bankRuns(target==="broker"?"broker":"owner"),{text:".",bold:false}]));
  });
  children.push(docxParagraph(D,"",[{text:"Os comprovantes dos depósitos servirão como recibo do pagamento.",bold:false}]));
  children.push(docxParagraph(D,"Parágrafo 1: ",[{text:"Não cumprido pagamento nas datas estabelecidas acima ensejará uma multa de ",bold:false},{text:v("lateFinePct")+"%",bold:true},{text:" do valor da parcela inadimplida.",bold:false}]));
  children.push(docxParagraph(D,"CAUÇÃO: ",[{text:"Desde já, fica estabelecido que ao efetuar o check-in a locatária deixará em responsabilidade do corretor um cheque caução de ",bold:false},{text:moneyText(moneyValue("cautionValue")||0),bold:true},{text:" que será devolvido após vistoria do imóvel e constatação da integridade do imóvel.",bold:false}]));
  children.push(docxParagraph(D,"Parágrafo 1: ",[{text:"deve ser enviado uma foto do cheque que será dado como caução no ato da assinatura desse contrato para consulta e análise, que poderá ser recusado caso, o CPF esteja com restrição nos órgãos de defesa do consumidor.",bold:false}]));
  children.push(docxParagraph(D,"RESCISÃO: ",[{text:"O presente contrato destina-se única e exclusivamente para fins de aluguel de temporada, sendo intransferível, não podendo o imóvel ser sublocado, cedido ou emprestado, sob qualquer pretexto, tendo a sua rescisão automática no dies a quo.",bold:false}]));
  children.push(docxParagraph(D,"DESISTÊNCIA: ",[{text:"Em caso de desistência do LOCATÁRIO, a título de ressarcimento pelos danos oriundos da desistência, o mesmo perderá os valores que já pagou, comprometendo-se a efetuar o pagamento do valor integral do contrato, caso o LOCADOR não consiga alugar o imóvel para o mesmo período.",bold:false}]));
  children.push(docxParagraph(D,"CAPACIDADE: ",[{text:"O imóvel locado, pelo seu sistema hidráulico, comporta a habitação máxima de ",bold:false},{text:v("capacity"),bold:true},{text:" pessoas. Se o LOCATÁRIO exceder a este número, os que excederem pagará uma multa diária de ",bold:false},{text:moneyText(moneyValue("excessPersonFine")||0),bold:true},{text:" por pessoa, independente das providências de desocupação imediata que poderão ser tomadas a critério do LOCADOR.",bold:false}]));
  children.push(docxParagraph(D,"CLÁUSULA PENAL: ",[{text:"A permanência no imóvel após o dies a quo implicará no pagamento em dobro do aluguel, por dia que exceder, até a sua efetiva desocupação. Neste caso, todos os outros gastos que se fizerem necessários com relação à acomodação dos inquilinos que ocupariam o imóvel, mas foram impedidos de fazê-lo devido a sua permanência abusiva no imóvel, correrão por conta do LOCATÁRIO. Em casos supervenientes que determinem a antecipação da saída do imóvel pelo LOCATÁRIO, de nenhuma forma será devolvida a quantia já paga.",bold:false}]));
  children.push(docxParagraph(D,"RESPONSABILIDADE: ",[{text:"O LOCATÁRIO será responsável por qualquer multa que der causa, seja por desrespeito às leis federais, estaduais, municipais, e condominiais. A responsabilidade do LOCATÁRIO também se estende aos danos que causar ao imóvel, que deverão ser imediatamente reparados pelo mesmo. Em não cumprindo esta determinação, o LOCADOR fica autorizado a executar os reparos, independentemente de orçamento, à custa do LOCATÁRIO.",bold:false}]));
  children.push(docxParagraph(D,"",[{text:"O LOCATÁRIO deve manter o imóvel (instalações sanitárias e elétricas, fechos, vidros, torneiras, ralos, pisos e calçadas, bem como os demais acessórios), os móveis e os utensílios em perfeito estado de conservação, e em boas condições de higiene, para assim restituí-los, quando findo ou rescindido este contrato. Havendo qualquer tipo de dano no imóvel, utensílios, móveis, piscina etc., período em que o locatário encontra-se na posse do imóvel, o locador imediatamente fará 3 orçamentos, optando pelo serviço de menor valor, que deverá ser ressarcido de pronto pelo locatário.",bold:false}]));
  children.push(docxParagraph(D,"",[{text:"Fica expressamente proibido trocar os móveis dos lugares, forçar a abertura dos armários de uso pessoal os quais estarão trancados, sendo passível de multa no valor de R$ "+numText(moneyValue("furnitureFine")||2000)+" + reparação dos danos. É imprescindível que o locatário não deixe louças e lixos na casa na sua desocupação.",bold:false}]));
  children.push(docxParagraph(D,"CONDIÇÕES LEGAIS: ",[{text:"Rege-se o presente contrato, naquilo em que for omisso, pela Lei n° 8245/91 e lei 12.112/2009 (lei do inquilinato), Código Civil e demais disposições pertinentes à locação de imóveis, direito de vizinhança e etc.",bold:false}]));
  children.push(docxParagraph(D,"CORRETAGEM E COMISSÃO DE CORRETAGEM: ",[{text:"O valor pago a título de comissão de corretagem, de ",bold:false},{text:v("commissionPct")+"%",bold:true},{text:" do valor total de locação, é de responsabilidade do proprietário do imóvel, que será descontado da primeira parcela que será depositado na conta indicada do corretor (",bold:false},...bankRuns("broker"),{text:") na data da assinatura do contrato",bold:false}]));
  children.push(docxParagraph(D,"Parágrafo 1: ",[{text:"O serviço de corretagem se resume ao estabelecido no artigo 722 do Código Civil e assim, a título de cortesia, qualquer intermediação posterior poderá ser realizada pelo corretor.",bold:false}]));
  children.push(docxParagraph(D,"FORO: ",[{text:"Para dirimir eventuais controvérsias relacionadas a este contrato, elegem as partes o fórum da ",bold:false},{text:v("forum"),bold:true},{text:", renunciando a qualquer outro, por mais especial que seja.",bold:false}]));
  children.push(docxParagraph(D,"DESPESAS JUDICIAIS: ",[{text:"Se em razão do descumprimento de uma das cláusulas do presente contrato o LOCADOR fique obrigado a recorrer à tutela do Poder Judiciário, o LOCATÁRIO arcará com o pagamento integral das despesas e custas judiciais, assim como honorários advocatícios, na base de ",bold:false},{text:v("lawyerPct")+"%",bold:true},{text:" sob o valor da causa.",bold:false}]));
  children.push(new D.Paragraph({spacing:{before:240,after:120},children:[new D.TextRun({text:"São Sebastião /SP, "+longDate(v("contractDate"))+".",font:"Arial",size:21})]}));
  children.push(new D.Paragraph({spacing:{before:240,after:120},children:[new D.TextRun({text:"LOCADOR:                                      LOCATÁRIO:",font:"Arial",size:21,bold:true})]}));
  children.push(new D.Paragraph({spacing:{after:160},children:[new D.TextRun({text:"________________________                    ________________________",font:"Arial",size:21})]}));
  const witnessesDocx=CG_VIA_BI?cgWitnessNames():["1","2"];
  if(witnessesDocx.length){
    children.push(new D.Paragraph({children:[new D.TextRun({text:"TESTEMUNHAS:",font:"Arial",size:21,bold:true})]}));
    children.push(new D.Paragraph({spacing:{after:100},children:[new D.TextRun({text:witnessesDocx.length>1?"1ª____________________                         2ª____________________":"1ª____________________",font:"Arial",size:21})]}));
  }

  let headerChildren=[new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({text:"Erica Bronca",bold:true,font:"Arial",size:16})]}),new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:60},children:[new D.TextRun({text:"CRECI: 199.167-F",bold:true,font:"Arial",size:16})]})];
  try{const img=await fetch("8cfe7577-9f1e-4c6e-b5e7-e9bb65569ef7.png").then(r=>r.arrayBuffer());headerChildren.unshift(new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.ImageRun({data:img,type:"png",transformation:{width:74,height:57}})]}))}catch(e){}
  const footerChildren=[
    new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"E. Bronca Corretora de Imóveis",font:"Arial",size:16})]}),
    new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"CRECI: 199.167-F",font:"Arial",size:16})]}),
    new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"Estrada Mario de Moraes 1033, casa 1, Juquehy, São Sebastião/SP",font:"Arial",size:14})]}),
    new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"(12) 98123-5534",font:"Arial",size:16})]})
  ];
  const doc=new D.Document({creator:"EBIMOB",sections:[{headers:{default:new D.Header({children:headerChildren})},footers:{default:new D.Footer({children:footerChildren})},properties:{page:{margin:{top:1200,right:1134,bottom:1200,left:1134}}},children}]});
  const blob=await D.Packer.toBlob(doc);
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="Contrato_Temporada_"+(v("tenantName").replace(/\s+/g,"_")||"EBIMOB")+".docx";a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function preview(){
  if(!window.jspdf||!window.jspdf.jsPDF)return alert("O motor de PDF não foi carregado.");
  const w=previewWindow||window.open("about:blank","_blank");previewWindow=null;
  if(!w)return alert("Permita pop-ups para visualizar o contrato.");
  try{
    const blob=await pdf(true),url=URL.createObjectURL(blob);
    w.location.href=url;
    setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch(e){w.close();alert(e.message||"Não foi possível gerar a pré-visualização.")}
}
["btnGerarTop","btnGerarBottom"].forEach(id=>$(id).onclick=()=>saveOwnerAndRun(()=>pdf(false)));
if($("btnPreview"))$("btnPreview").onclick=()=>{previewWindow=window.open("about:blank","_blank");saveOwnerAndRun(preview,{preview:true});};
$("btnGerarDocx").onclick=()=>saveOwnerAndRun(saveDocx);
$("btnGerarDocxTop").onclick=()=>saveOwnerAndRun(saveDocx);
$("btnLimpar").onclick=()=>{if(confirm("Limpar todos os campos?"))location.reload()};


async function readHandoffResponse(response,operation){
  const raw=await response.text();
  let data=null;
  try{data=raw?JSON.parse(raw):{}}catch{
    const excerpt=raw.replace(/\s+/g," ").slice(0,220);
    throw new Error(operation+" — o servidor respondeu em formato inesperado (HTTP "+response.status+"). "+(excerpt||"Resposta vazia."));
  }
  if(!response.ok){const e=new Error(data?.error||data?.message||operation+" (HTTP "+response.status+").");e.status=response.status;e.data=data;throw e}
  return data;
}

function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function collectOwner(){
  const o={kind:ownerType};
  if(ownerType==="pj"){o.name=v("ownerName");o.cnpj=v("ownerCnpj");o.repName=v("ownerRep");o.repRg=v("ownerRg");o.repCpf=v("ownerCpf");}
  else{o.name=v("ownerPfName");o.civil=v("ownerPfCivil");o.job=v("ownerPfJob");o.rg=v("ownerPfRg");o.cpf=v("ownerPfCpf");}
  o.cep=v("ownerCep");o.street=v("ownerStreet");o.number=v("ownerNumber");o.comp=v("ownerComp");o.bairro=v("ownerBairro");o.city=v("ownerCity");o.uf=v("ownerUf");
  o.bankCode=v("ownerBankCode");o.agency=v("ownerAgency");o.accountType=v("ownerAccountType");o.account=v("ownerAccount");o.pix=v("ownerPix");
  return o;
}
function collectPropertyDetails(){
  return {cep:v("propertyCep"),logradouro:v("propertyStreet"),numero:v("propertyNumber"),complemento:v("propertyComp"),bairro:v("propertyBairro"),condominio:v("propertyCondo"),cidade:v("propertyCity"),uf:v("propertyUf")};
}
function collectAgency(){
  const agency={bankCode:v("brokerBankCode"),agency:v("brokerAgency"),accountType:v("brokerAccountType"),account:v("brokerAccount"),pix:v("brokerPix"),pixHolder:v("brokerPixHolder")};
  if(agencyPresets&&Object.keys(agencyPresets).length)agency.presets=agencyPresets;
  return agency;
}
$("brokerBankCode").addEventListener("change",e=>applyBrokerPreset(e.target.value));
function showSaveOwnerModal(owners){
  return new Promise(resolve=>{
    const ov=document.createElement("div");
    ov.className="cg-overlay";
    ov.innerHTML='<div class="cg-modal" role="dialog" aria-modal="true"><h2>Salvar dados do contrato</h2><p>Os dados do locador, o endereço do imóvel e os dados bancários da imobiliária serão salvos no BancoImob para pré-preencher os próximos contratos. Este locador já é um proprietário cadastrado no BancoImob?</p><div class="cg-owner-list">'+(owners.length?owners.map(o=>'<button type="button" class="cg-owner-btn" data-key="'+esc(o.ownerKey)+'">'+esc(o.ownerName)+'</button>').join(''):'<p class="hint">Nenhum proprietário cadastrado no BancoImob ainda.</p>')+'</div><div class="cg-actions"><button type="button" class="btn primary" data-act="new">Criar proprietário novo</button><button type="button" class="btn secondary" data-act="skip">Gerar sem salvar</button></div></div>';
    ov.querySelectorAll(".cg-owner-btn").forEach(b=>b.onclick=()=>{ov.remove();resolve({mode:"link",ownerKey:b.dataset.key})});
    ov.querySelector('[data-act="new"]').onclick=()=>{ov.remove();resolve({mode:"new"})};
    ov.querySelector('[data-act="skip"]').onclick=()=>{ov.remove();resolve({mode:"skip"})};
    ov.onclick=e=>{if(e.target===ov){ov.remove();resolve({mode:"skip"})}};
    document.body.appendChild(ov);
  });
}
/* Reserva do contrato gerado: entrada, saída, locatário e valor total
 * (locação + limpeza) para o BancoImob bloquear as datas no calendário.
 * Só com datas válidas e locatário; pré-visualização não bloqueia. */
function collectReserva(){
  const inicio=v("checkin"),fim=v("checkout"),nome=v("tenantName");
  if(!inicio||!fim||fim<=inicio||!nome)return null;
  const total=(moneyValue("rentValue")||0)+(moneyValue("cleanValue")||0);
  return {data_inicio:inicio,data_fim:fim,cliente_nome:nome,valor:total>0?total:null};
}
/* Salva os dados reutilizáveis do contrato no BancoImob (locador, endereço
 * contratual do imóvel e dados bancários da imobiliária — nunca
 * locatário/valor/data nesses dados) e, ao gerar de verdade, manda a
 * reserva para bloquear o calendário. Falhas parciais voltam como avisos;
 * o contrato é gerado mesmo assim. */
async function saveContractData(owner,linkOwnerKey,opts){
  const o=opts||{};
  const body={action:"save-contract",token:handoffToken,owner:owner||{},linkOwnerKey:linkOwnerKey||""};
  if(o.saveData!==false){body.propertyDetails=collectPropertyDetails();body.agency=collectAgency();}
  if(o.reserva)body.reserva=o.reserva;
  const r=await fetch(HANDOFF_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
  const data=await readHandoffResponse(r,"Falha ao salvar os dados do contrato");
  if(data.reserva&&data.reserva.status==="criada")alert("Datas bloqueadas no calendário do BancoImob.");
  if(data.warnings&&data.warnings.length)alert(data.warnings.join(" ")+" O contrato será gerado mesmo assim.");
}
async function saveOwnerAndRun(run,opts){
  if(window.__cgGenerating)return;
  window.__cgGenerating=true;
  document.dispatchEvent(new CustomEvent("cg-generate-start"));
  try{
    await saveOwnerAndRunInner(run,opts);
    if(!(opts&&opts.preview)&&window.cgSaveContractPage)window.cgSaveContractPage();
  }
  finally{window.__cgGenerating=false;document.dispatchEvent(new CustomEvent("cg-generate-end"))}
}
async function saveOwnerAndRunInner(run,opts){
  if(!handoffToken){await run();return;}
  const reserva=opts&&opts.preview?null:collectReserva();
  const owner=collectOwner();
  if(!owner.name){
    try{await saveContractData(owner,"",{reserva});}
    catch(e){alert((e.message||"Não foi possível salvar os dados do contrato no BancoImob.")+" O contrato será gerado mesmo assim.");}
    await run();return;
  }
  let owners=[];
  try{
    const r=await fetch(HANDOFF_ENDPOINT+"?action=owners&token="+encodeURIComponent(handoffToken),{cache:"no-store"});
    owners=(await readHandoffResponse(r,"Falha ao listar proprietários do BancoImob")).owners||[];
  }catch(e){owners=[];}
  const choice=await showSaveOwnerModal(owners);
  if(choice.mode==="skip"){
    /* "Gerar sem salvar" pula os dados do locador, mas o contrato gerado
     * ainda bloqueia as datas no calendário. */
    if(reserva){
      try{await saveContractData({},"",{saveData:false,reserva});}
      catch(e){alert((e.message||"Não foi possível bloquear as datas no BancoImob.")+" O contrato será gerado mesmo assim.");}
    }
    await run();return;
  }
  try{await saveContractData(owner,choice.mode==="link"?choice.ownerKey:"",{reserva});}
  catch(e){alert((e.message||"Não foi possível salvar os dados do contrato no BancoImob.")+" O contrato será gerado mesmo assim.");}
  await run();
}

async function initBancoImobHandoff(){
  const token=new URLSearchParams(location.search).get("handoff");
  if(!token)return;
  handoffToken=token;
  const endpoint=HANDOFF_ENDPOINT;
  const status=document.createElement("div");
  status.className="handoff-reference";
  status.textContent="Carregando a referência do imóvel do BancoImob…";
  const propertyCard=document.querySelector("#propertyStreet")?.closest(".card");
  if(propertyCard)propertyCard.querySelector(".card-body")?.appendChild(status);
  try{
    const response=await fetch(endpoint+"?action=load&token="+encodeURIComponent(token),{cache:"no-store"});
    const data=await readHandoffResponse(response,"Falha ao carregar a referência do BancoImob");
    const property=data.property||{};
    const profile=data.ownerProfile||null, pDetails=data.propertyDetails||null;
    if(profile){
      if(String(profile.kind||"").toLowerCase()==="pj")document.querySelector('[data-owner-type="pj"]')?.click();
      if(String(profile.kind||"").toLowerCase()==="pj"){
        $("ownerName").value=data.ownerName||"";
        $("ownerCnpj").value=profile.cnpj||"";
        $("ownerRep").value=profile.repName||"";
        $("ownerRg").value=profile.repRg||profile.rg||"";
        $("ownerCpf").value=cpfMask(profile.repCpf||profile.cpf||"");
      }else{
        $("ownerPfName").value=data.ownerName||"";
        if(profile.civil)$("ownerPfCivil").value=profile.civil;
        $("ownerPfJob").value=profile.job||"";
        $("ownerPfRg").value=profile.rg||"";
        $("ownerPfCpf").value=cpfMask(profile.cpf||"");
      }
      $("ownerCep").value=cepMask(profile.cep||"");
      $("ownerStreet").value=profile.street||"";
      $("ownerNumber").value=profile.number||"";
      $("ownerComp").value=profile.comp||"";
      $("ownerBairro").value=profile.bairro||"";
      $("ownerCity").value=profile.city||"";
      $("ownerUf").value=profile.uf||"";
      if(profile.bankCode)$("ownerBankCode").value=profile.bankCode;
      $("ownerAgency").value=profile.agency||"";
      if(profile.accountType)$("ownerAccountType").value=profile.accountType;
      $("ownerAccount").value=profile.account||"";
      $("ownerPix").value=profile.pix||"";
    }else if(data.ownerName){
      $("ownerPfName").value=data.ownerName;
    }
    if(pDetails){
      $("propertyCep").value=cepMask(pDetails.cep||"");
      $("propertyStreet").value=pDetails.logradouro||"";
      $("propertyNumber").value=pDetails.numero||"";
      $("propertyComp").value=pDetails.complemento||"";
      $("propertyBairro").value=pDetails.bairro||property.bairro||"";
      $("propertyCondo").value=pDetails.condominio||"";
      $("propertyCity").value=pDetails.cidade||"";
      $("propertyUf").value=pDetails.uf||"";
    }
    const handoffDates=data.dates||null;
    if(handoffDates&&handoffDates.checkin&&handoffDates.checkout){
      $("checkin").value=handoffDates.checkin;
      $("checkout").value=handoffDates.checkout;
      $("checkout").min=handoffDates.checkin;
      dates();
    }
    $("checkinTime").value=(handoffDates&&handoffDates.checkinTime)||"14:00";
    $("checkoutTime").value=(handoffDates&&handoffDates.checkoutTime)||"14:00";
    const agency=data.agencyProfile||null;
    if(agency){
      rememberAgencyPresets(agency.presets);
      if(agency.bankCode)$("brokerBankCode").value=agency.bankCode;
      $("brokerAgency").value=agency.agency||"";
      if(agency.accountType)$("brokerAccountType").value=agency.accountType;
      $("brokerAccount").value=agency.account||"";
      $("brokerPix").value=agency.pix||"";
      if($("brokerPixHolder"))$("brokerPixHolder").value=agency.pixHolder||"";
    }
    const nickname=property.title||"anúncio BancoImob";
    const adUrl=property.id?BANCOIMOB_BASE+"/imovel/"+encodeURIComponent(property.id):"";
    document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    status.innerHTML="Referência do imóvel: "+(adUrl?'<a href="'+esc(adUrl)+'" target="_blank" rel="noopener">'+esc(nickname)+"</a>":esc(nickname))+" · Os dados do contrato permanecem neste Contract Generator.";
  }catch(error){
    status.textContent=error.message||"Não foi possível carregar a referência do BancoImob.";
  }
}
initBancoImobHandoff();

/* ===== Painel de proprietários + rascunho + conferência =====
 * Cartões de proprietário (bonequinho + nome embaixo): tocar preenche o
 * locador e os dados bancários dele. "Criar em branco" zera o contrato.
 * Os proprietários vêm do BancoImob (quando aberto pelo handoff) e ficam
 * guardados neste navegador para a entrada direta também mostrar os
 * cartões. Rascunho automático evita perder o preenchimento. */
(function ownerPanel(){
  const OWNERS_KEY="cgOwnersV1",DRAFT_KEY="cgDraftV1";
  let owners=[],selectedOwner="";
  try{owners=JSON.parse(localStorage.getItem(OWNERS_KEY)||"[]")||[]}catch(e){owners=[]}
  const avatarSvg='<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5v.5H4z"/></svg>';
  function cacheOwners(){
    try{localStorage.setItem(OWNERS_KEY,JSON.stringify(owners.slice(0,200)))}catch(e){}
  }
  function mergeOwners(list){
    const byName=new Map(owners.map(o=>[String(o.name||"").toLowerCase(),o]));
    (list||[]).forEach(o=>{
      const name=String(o.ownerName||o.name||"").trim();if(!name)return;
      const details=o.details||o.ownerProfile||{};
      const prev=byName.get(name.toLowerCase())||{name,details:{}};
      byName.set(name.toLowerCase(),{name,details:{...prev.details,...details}});
    });
    owners=[...byName.values()].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
    cacheOwners();renderCards();
  }
  const foldName=name=>[...String(name)].map(ch=>ch.normalize("NFD").replace(/[\u0300-\u036f]/g,"").charAt(0)||ch).join("").toLowerCase();
  function highlightName(name,q){
    if(!q)return esc(name);
    const idx=foldName(name).indexOf(q);
    if(idx<0)return esc(name);
    return esc(name.slice(0,idx))+'<mark class="cg-mark">'+esc(name.slice(idx,idx+q.length))+"</mark>"+esc(name.slice(idx+q.length));
  }
  function renderCards(){
    const box=$("ownerCards");if(!box)return;
    const rawQ=String($("ownerSearch")?.value||"").trim();
    const q=foldName(rawQ);
    const visible=owners.filter(o=>!q||foldName(o.name).includes(q));
    box.setAttribute("aria-busy","false");
    box.innerHTML=
      '<button type="button" class="owner-card blank" id="ownerCardBlank"><span class="owner-avatar">+</span><b>Criar em branco</b><small>contrato vazio</small></button>'+
      visible.map((o,i)=>'<button type="button" class="owner-card'+(selectedOwner===o.name?" selected":"")+'" data-owner-card="'+esc(o.name)+'" aria-label="Abrir contrato de '+esc(o.name)+'"><span class="owner-avatar">'+avatarSvg+'</span><b>'+highlightName(o.name,q)+'</b><small>'+(o.details&&(o.details.cpf||o.details.cnpj)?"dados salvos":"só o nome")+'</small></button>').join("")+
      (q&&!visible.length
        ?'<div class="owner-empty" role="status"><b>Nenhum proprietário com “'+esc(rawQ)+'”</b><span>Confira a grafia, limpe a busca para ver todos ou crie em branco.</span><button type="button" class="btn secondary" id="ownerSearchClearEmpty">Limpar busca</button></div>'
        :owners.length?"":'<p class="hint">Nenhum proprietário guardado neste navegador ainda. Abra um contrato pelo BancoImob uma vez e os cartões aparecem aqui.</p>');
    $("ownerCardBlank").onclick=blankContract;
    const clearEmpty=$("ownerSearchClearEmpty");
    if(clearEmpty)clearEmpty.onclick=()=>{
      const input=$("ownerSearch");if(input){input.value="";input.dispatchEvent(new Event("input",{bubbles:true}));input.focus()}
    };
    box.querySelectorAll("[data-owner-card]").forEach(b=>b.onclick=()=>{
      const owner=owners.find(o=>o.name===b.dataset.ownerCard);
      if(owner)applyOwner(owner);
    });
  }
  function showContract(){document.body.classList.remove("cg-start")}
  function setVal(id,value){const el=$(id);if(!el)return;if(el.type==="checkbox"||el.type==="radio")el.checked=Boolean(value);else el.value=value||""}
  function applyOwner(owner){
    const p=owner.details||{};
    const pj=String(p.kind||"").toLowerCase()==="pj";
    document.querySelector('[data-owner-type="'+(pj?"pj":"pf")+'"]')?.click();
    if(pj){
      setVal("ownerName",owner.name);setVal("ownerCnpj",p.cnpj);setVal("ownerRep",p.repName);
      setVal("ownerRg",p.repRg||p.rg);setVal("ownerCpf",cpfMask(p.repCpf||p.cpf||""));
    }else{
      setVal("ownerPfName",owner.name);if(p.civil)setVal("ownerPfCivil",p.civil);
      setVal("ownerPfJob",p.job);setVal("ownerPfRg",p.rg);setVal("ownerPfCpf",cpfMask(p.cpf||""));
    }
    setVal("ownerCep",cepMask(p.cep||""));setVal("ownerStreet",p.street);setVal("ownerNumber",p.number);
    setVal("ownerComp",p.comp);setVal("ownerBairro",p.bairro);setVal("ownerCity",p.city);setVal("ownerUf",p.uf);
    if(p.bankCode)setVal("ownerBankCode",p.bankCode);
    setVal("ownerAgency",p.agency);if(p.accountType)setVal("ownerAccountType",p.accountType);
    setVal("ownerAccount",p.account);setVal("ownerPix",p.pix);
    selectedOwner=owner.name;renderCards();updateProgress();saveDraft();showContract();
    cgTeleportTo(document.querySelector("#sec-locador"));
  }
  function blankContract(){
    if(!confirm("Criar um contrato em branco? Todos os campos preenchidos serão apagados."))return;
    document.querySelectorAll("#contratoForm input,#contratoForm select,#contratoForm textarea").forEach(el=>{
      if(el.type==="checkbox"||el.type==="radio")el.checked=false;else el.value="";
    });
    document.querySelectorAll(".installment").forEach(x=>x.remove());seq=0;window.cgHideUndo?.();
    if($("cautionValue")){$("cautionValue").value="5000";formatMoneyField($("cautionValue"))}
    if(CG_VIA_BI){$("checkinTime").value="14:00";$("checkoutTime").value="14:00"}
    document.querySelector('[data-owner-type="pf"]')?.click();
    selectedOwner="";
    try{localStorage.removeItem(DRAFT_KEY)}catch(e){}
    const note=$("draftNote");if(note)note.textContent="";
    money();dates();updateInstallmentBalances();renderCards();updateProgress();showContract();
    cgTeleportTo(document.querySelector("#sec-clausulas"));
  }
  /* Conferência rápida: o que já está pronto e o que falta. */
  function checks(){
    const total=(moneyValue("rentValue")||0)+(moneyValue("cleanValue")||0);
    const paid=(moneyValue("reservationOwnerValue")||0)+(moneyValue("reservationBrokerValue")||0)+
      [...document.querySelectorAll(".installment .pvalue")].reduce((sum,el)=>sum+moneyNumber(el.value),0);
    return [
      ["Locador",Boolean(v("ownerPfName")||v("ownerName"))],
      ["Imóvel",Boolean(v("propertyStreet")||v("propertyBairro"))],
      ["Datas",Boolean(v("checkin")&&v("checkout")&&v("checkout")>v("checkin"))],
      ["Valores",total>0],
      ["Pagamento fecha",total>0&&Math.abs(total-paid)<0.01],
      ["Locatário",Boolean(v("tenantName"))]
    ];
  }
  function updateProgress(){
    const box=$("contractProgress");if(!box)return;
    const list=checks(),done=list.filter(([,ok])=>ok).length;
    box.innerHTML="<b>"+done+"/"+list.length+" pronto</b>"+list.map(([label,ok])=>'<span class="chip'+(ok?" ok":"")+'">'+(ok?"✓ ":"")+label+"</span>").join("");
  }
  window.cgContractChecks=checks;
  /* Rascunho automático neste navegador. */
  let draftTimer=null;
  function collectDraft(){
    const fields={};
    document.querySelectorAll("#contratoForm input[id],#contratoForm select[id],#contratoForm textarea[id]").forEach(el=>{
      fields[el.id]=(el.type==="checkbox"||el.type==="radio")?el.checked:el.value;
    });
    const installments=[...document.querySelectorAll(".installment")].map(x=>({
      date:x.querySelector(".pdate")?.value||"",value:x.querySelector(".pvalue")?.value||"",target:x.querySelector(".ptarget")?.value||"owner"
    }));
    return {fields,installments,ownerType,selectedOwner,savedAt:new Date().toISOString()};
  }
  function saveDraft(){
    clearTimeout(draftTimer);
    draftTimer=setTimeout(()=>{try{localStorage.setItem(DRAFT_KEY,JSON.stringify(collectDraft()))}catch(e){}},400);
  }
  function restoreDraft(){
    let draft=null;
    try{draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||"null")}catch(e){}
    if(!draft||!draft.fields)return;
    const hasContent=Object.values(draft.fields).some(value=>String(value||"").trim());
    if(!hasContent)return;
    Object.entries(draft.fields).forEach(([id,value])=>setVal(id,value));
    if(draft.ownerType)document.querySelector('[data-owner-type="'+draft.ownerType+'"]')?.click();
    (draft.installments||[]).forEach(item=>{
      $("btnAddInstallment")?.click();
      const rows=document.querySelectorAll(".installment"),row=rows[rows.length-1];
      if(!row)return;
      row.querySelector(".pdate").value=item.date||"";
      row.querySelector(".pvalue").value=item.value||"";
      row.querySelector(".ptarget").value=item.target||"owner";
    });
    selectedOwner=draft.selectedOwner||"";
    money();dates();updateInstallmentBalances();
    const note=$("draftNote");
    if(note)note.textContent="Rascunho restaurado automaticamente"+(draft.savedAt?" (salvo às "+new Date(draft.savedAt).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+")":"")+". Use “Criar em branco” para começar do zero.";
  }
  document.querySelector("#contratoForm")?.addEventListener("input",()=>{updateProgress();saveDraft()});
  document.querySelector("#contratoForm")?.addEventListener("change",()=>{updateProgress();saveDraft()});
  $("ownerSearch")?.addEventListener("input",renderCards);
  /* Máscaras que faltavam: CNPJ e telefone. */
  const cnpj=$("ownerCnpj");
  if(cnpj)cnpj.addEventListener("input",()=>{
    let x=d(cnpj.value).slice(0,14);
    x=x.replace(/^(\d{2})(\d)/,"$1.$2").replace(/^(\d{2})\.(\d{3})(\d)/,"$1.$2.$3")
       .replace(/\.(\d{3})(\d)/,".$1/$2").replace(/(\d{4})(\d)/,"$1-$2");
    cnpj.value=x;
  });
  ["tenantPhone","tenantTel","tenantWhatsapp"].forEach(id=>{
    const el=$(id);if(!el)return;
    el.addEventListener("input",()=>{
      let x=d(el.value).slice(0,11);
      el.value=x.length>6?"("+x.slice(0,2)+") "+x.slice(2,x.length>10?7:6)+"-"+x.slice(x.length>10?7:6)
        :x.length>2?"("+x.slice(0,2)+") "+x.slice(2):x;
    });
  });
  /* Ao gerar, guarda o locador atual nos cartões deste navegador. */
  document.addEventListener("click",e=>{
    if(!e.target.closest("#btnGerarTop,#btnGerarBottom,#btnGerarDocx,#btnGerarDocxTop"))return;
    const owner=collectOwner();
    if(owner.name)mergeOwners([{name:owner.name,details:owner}]);
    const missing=checks().filter(([,ok])=>!ok).map(([label])=>label);
    if(missing.length&&!confirm("Ainda falta conferir: "+missing.join(", ")+".\n\nGerar o contrato mesmo assim?")){
      e.stopImmediatePropagation();e.preventDefault();
      const alvo={Locador:"ownerPfName",Imóvel:"propertyStreet",Datas:"checkin",Valores:"rentValue","Pagamento fecha":"rentValue",Locatário:"tenantName"}[missing[0]];
      cgTeleportTo($(alvo)||document.querySelector("#sec-clausulas"));
    }
  },true);
  renderCards();
  if(new URLSearchParams(location.search).get("handoff"))showContract();else restoreDraft();
  updateProgress();
  /* Proprietários salvos no BancoImob direto nos cartões (só nomes;
   * dados completos vêm do handoff ou do cache deste navegador).
   * Só depois do login: a lista de nomes também é privada. */
  window.cgLoadOwnerNames=async(auth)=>{
    try{
      const r=await fetch(HANDOFF_ENDPOINT+"?action=owner-names",{
        method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify(auth||{})});
      if(!r.ok)return;
      const data=await r.json().catch(()=>({}));
      if(Array.isArray(data.owners)&&data.owners.length)mergeOwners(data.owners);
    }catch(e){}
  };
  /* Vindo do BancoImob: busca todos os proprietários para os cartões. */
  (async()=>{
    const token=new URLSearchParams(location.search).get("handoff");
    if(!token)return;
    try{
      const r=await fetch(HANDOFF_ENDPOINT+"?action=owners&token="+encodeURIComponent(token),{cache:"no-store"});
      const data=await readHandoffResponse(r,"Falha ao listar proprietários do BancoImob");
      mergeOwners(data.owners||[]);
    }catch(e){}
  })();
})();

/* ===== Assinatura Clicksign: signatários do jeito que o Clicksign faz =====
 * Cada signatário (locador, locatário, imobiliária e extras) tem nome,
 * e-mail E telefone, "assinar como" (qualificação), autenticação
 * (token e-mail/WhatsApp/SMS, Pix ou certificado), evidências extras
 * (manuscrita, selfie, documento oficial, selfie dinâmica, biometria
 * facial, localização), pode-recusar e ordem na fila: mesmo número
 * assina junto, número maior só assina depois que o grupo anterior
 * terminar. Tudo 1 = sem fila, todo mundo junto. */
(function clicksignSigners(){
  const TYPES=[
    ["lessor","Locador"],["lessee","Locatário"],["real_estate_broker","Corretor de imóveis"],
    ["broker","Corretor / imobiliária"],["witness","Testemunha"],["party","Parte"],
    ["intervening","Interveniente"],["consenting_intervenor","Interveniente anuente"],
    ["consenting","Anuente"],["guarantor","Fiador"],["guarantor_spouse","Cônjuge do fiador"],
    ["surety","Avalista"],["owner","Proprietário(a)"],["legal_representative","Representante legal"],
    ["attorney","Procurador"],["approve","Assinar para aprovar"],["receipt","Acusar recebimento"],
    ["sign","Apenas assinar"],["contractor","Contratante"],["contractee","Contratada"]
  ];
  const AUTHS=[
    ["email","Token por e-mail"],["whatsapp","Token por WhatsApp"],["sms","Token por SMS"],
    ["pix","Pix (CPF obrigatório)"],["icp_brasil","Certificado digital ICP-Brasil"]
  ];
  const EVIDENCES=[
    ["handwritten","Handwritten","Assinatura manuscrita (desenhar)"],
    ["selfie","Selfie","Selfie"],
    ["official_document","OfficialDocument","Documento oficial (foto)"],
    ["liveness","Liveness","Selfie dinâmica"],
    ["facial_biometrics","FacialBiometrics","Biometria facial"],
    ["location","Location","Exigir localização"]
  ];
  const typeLabel=t=>(TYPES.find(([v])=>v===t)||[])[1]||t;
  const authLabel=a=>(AUTHS.find(([v])=>v===a)||[])[1]||a;
  window.cgSignerTypeLabel=typeLabel;
  window.cgSignerAuthLabel=authLabel;
  const options=(list,sel)=>list.map(([v,l])=>'<option value="'+v+'"'+(v===sel?" selected":"")+">"+l+"</option>").join("");
  const isPlaceholderEmail=v=>/^(nome|seu[-_.]?e?-?mail|email|teste|exemplo)@/i.test(v||"")||/@(email|example|exemplo|teste)\./i.test(v||"");
  const isPlaceholderPhone=v=>{const d=String(v||"").replace(/\D/g,"");const sub=d.length>=10?d.slice(2):d;return Boolean(d)&&(/^(\d)\1+$/.test(sub)||/^(9?8{8}|9?9{8}|9?0{8})$/.test(sub))};
  const channelOf=(auth,email,phone,fallback)=>{
    if(auth==="whatsapp"||auth==="sms")return "whatsapp";
    if(auth==="email")return "email";
    if(fallback)return fallback;
    return phone&&!email?"whatsapp":"email";
  };
  function signerBlock(prefix,values){
    const s=values||{};
    const ev=s.evidences||{};
    const channel=channelOf(s.auth||"email",s.email,s.phone);
    const emailValue=CG_VIA_BI&&(channel!=="email"||isPlaceholderEmail(s.email))?"":(s.email||"");
    const phoneValue=CG_VIA_BI&&(channel!=="whatsapp"||isPlaceholderPhone(s.phone))?"":(s.phone||"");
    return `
    <div class="signer-contact" data-signer-block="${prefix}" data-active-channel="${channel}">
      ${CG_VIA_BI?`<div class="toggle-row no-print" role="group" aria-label="Canal de assinatura" style="margin:4px 0 10px">
        <button class="pill${channel==="email"?" active":""}" type="button" data-channel="email">E-mail</button>
        <button class="pill${channel==="whatsapp"?" active":""}" type="button" data-channel="whatsapp">WhatsApp</button>
      </div>`:'<p class="hint" style="margin:12px 0 6px"><b>Assinatura no Clicksign</b></p>'}
      <div class="grid">
        <div class="field c6" data-contact-field="email"${CG_VIA_BI&&channel!=="email"?' style="display:none"':""}><label for="${prefix}SignEmail">E-mail do signatário</label>
          <input id="${prefix}SignEmail" data-optional="1" type="email"${CG_VIA_BI?"":' placeholder="nome@email.com"'} autocomplete="email" inputmode="email" value="${esc(emailValue)}">
          <div class="status" data-email-status></div></div>
        <div class="field c6" data-contact-field="whatsapp"${CG_VIA_BI&&channel!=="whatsapp"?' style="display:none"':""}><label for="${prefix}SignPhone">Telefone / WhatsApp</label>
          <input id="${prefix}SignPhone" data-optional="1" type="tel"${CG_VIA_BI?"":' placeholder="(12) 98888-8888"'} autocomplete="tel" inputmode="tel" value="${esc(phoneValue)}">
          <div class="status" data-phone-status></div></div>
        <div class="field c4"><label for="${prefix}SignType">Assinar como</label>
          <select id="${prefix}SignType" data-optional="1">${options(TYPES,s.type||"witness")}</select></div>
        <div class="field c4"><label for="${prefix}SignAuth">Autenticação</label>
          <select id="${prefix}SignAuth" data-optional="1">${options(AUTHS,s.auth||"email")}</select></div>
        <div class="field c4"${CG_VIA_BI?' style="display:none"':""}><label for="${prefix}SignGroup">Ordem na fila</label>
          <input id="${prefix}SignGroup" data-optional="1" type="number" min="1" max="20" step="1" inputmode="numeric" value="${esc(s.group||1)}">
          <div class="status">Mesmo número assina junto; maior só depois do grupo anterior. Tudo 1 = sem fila.</div></div>
      </div>
      <div class="signer-evidences" style="display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:8px">
        ${EVIDENCES.map(([key,suffix,label])=>'<label style="display:flex;gap:6px;align-items:center;font-size:.92rem"><input type="checkbox" data-optional="1" id="'+prefix+"SignEv"+suffix+'" data-evidence="'+key+'"'+(ev[key]?" checked":"")+"> "+label+"</label>").join("")}
        <label style="display:flex;gap:6px;align-items:center;font-size:.92rem"><input type="checkbox" data-optional="1" id="${prefix}SignRefusable"${s.refusable?" checked":""}> Pode recusar a assinatura</label>
      </div>
    </div>`;
  }
  function mount(sectionSelector,prefix,type){
    const sec=document.querySelector(sectionSelector+" .card-body");
    if(!sec||document.querySelector('[data-signer-block="'+prefix+'"]'))return;
    sec.insertAdjacentHTML("beforeend",signerBlock(prefix,{type}));
  }
  const brokerBankCard=[...document.querySelectorAll("#sec-valores .bank-card")][1];
  if(CG_VIA_BI&&brokerBankCard&&!$("brokerPixHolder")){
    /* Titular da conta Pix: campo próprio, separado de quem assina
     * pela imobiliária (que mora na parte 7). */
    $("brokerPix")?.closest(".field")?.insertAdjacentHTML("afterend",
      '<div class="field"><label for="brokerPixHolder">Titular da conta</label><input id="brokerPixHolder" data-optional="1" autocomplete="name"></div>');
  }
  if(!CG_VIA_BI){
    mount("#sec-locador","owner","lessor");
    mount("#sec-locatario","tenant","lessee");
    const brokerCard=brokerBankCard;
    if(brokerCard&&!document.querySelector('[data-signer-block="broker"]')){
      brokerCard.insertAdjacentHTML("beforeend",
        '<div class="grid" style="margin-top:10px"><div class="field c6"><label for="brokerSignName">Quem assina pela imobiliária</label><input id="brokerSignName" data-optional="1" placeholder="Nome do corretor"></div>'
        +'<div class="field c6"><label for="brokerSignCpf">CPF de quem assina (Pix/certificado)</label><input id="brokerSignCpf" data-optional="1" class="cpf" maxlength="14" inputmode="numeric"></div></div>'
        +signerBlock("broker",{type:"broker"}));
      $("brokerSignCpf").addEventListener("input",e=>{e.target.value=cpfMask(e.target.value)});
    }
  }
  function wireBlock(block){
    const prefix=block.dataset.signerBlock;
    const email=$(prefix+"SignEmail"),phone=$(prefix+"SignPhone"),auth=$(prefix+"SignAuth");
    const emailStatus=block.querySelector("[data-email-status]"),phoneStatus=block.querySelector("[data-phone-status]");
    const validate=()=>{
      const ev=email.value.trim(),pv=phone.value.trim();
      const emailOk=!ev||/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(ev);
      emailStatus.textContent=ev?(emailOk?"E-mail válido ✓":"Confira o e-mail"):"";
      emailStatus.style.color=emailOk?"var(--theme-green,#26734d)":"var(--theme-red,#b52332)";
      const digits=pv.replace(/\D/g,"").slice(0,11);
      if(pv)phone.value=digits.length>6?"("+digits.slice(0,2)+") "+digits.slice(2,digits.length>10?7:6)+"-"+digits.slice(digits.length>10?7:6):digits.length>2?"("+digits.slice(0,2)+") "+digits.slice(2):digits;
      const phoneOk=!pv||digits.length===10||digits.length===11;
      phoneStatus.textContent=pv?(phoneOk?"Telefone válido ✓":"Confira o telefone com DDD"):"";
      phoneStatus.style.color=phoneOk?"var(--theme-green,#26734d)":"var(--theme-red,#b52332)";
    };
    const syncEvidences=()=>{
      const facial=$(prefix+"SignEvFacialBiometrics");
      ["Selfie","OfficialDocument","Liveness"].forEach(suffix=>{
        const box=$(prefix+"SignEv"+suffix);
        if(box&&facial&&facial.checked){box.checked=false;box.disabled=true}
        else if(box)box.disabled=false;
      });
      if(auth&&auth.value==="icp_brasil"){
        EVIDENCES.forEach(([key,suffix])=>{
          const box=$(prefix+"SignEv"+suffix);
          if(box&&key!=="location"){box.checked=false;box.disabled=true}
        });
      }
    };
    const syncChannel=()=>{
      if(!CG_VIA_BI)return;
      const channel=channelOf(auth?auth.value:"email",email.value,phone.value,block.dataset.activeChannel);
      block.dataset.activeChannel=channel;
      block.querySelectorAll("[data-channel]").forEach(b=>b.classList.toggle("active",b.dataset.channel===channel));
      /* OU e-mail OU telefone: o inativo some e é limpo, para não
       * validar, sincronizar, enviar nem ressuscitar ao voltar. */
      const emailWrap=block.querySelector('[data-contact-field="email"]');
      const phoneWrap=block.querySelector('[data-contact-field="whatsapp"]');
      if(emailWrap)emailWrap.style.display=channel==="email"?"":"none";
      if(phoneWrap)phoneWrap.style.display=channel==="whatsapp"?"":"none";
      if(channel!=="email"||isPlaceholderEmail(email.value)){email.value="";if(emailStatus)emailStatus.textContent=""}
      if(channel!=="whatsapp"||isPlaceholderPhone(phone.value)){phone.value="";if(phoneStatus)phoneStatus.textContent=""}
    };
    block._cgSyncChannel=syncChannel;
    block.querySelectorAll("[data-channel]").forEach(b=>b.onclick=()=>{
      block.dataset.activeChannel=b.dataset.channel;
      if(auth&&(auth.value==="email"||auth.value==="whatsapp"||auth.value==="sms")){
        auth.value=b.dataset.channel;auth.dispatchEvent(new Event("change",{bubbles:true}));
      }
      syncChannel();validate();renderSummary();
      const field=b.dataset.channel==="whatsapp"?phone:email;
      if(field)try{field.focus({preventScroll:true})}catch(e){}
    });
    block.addEventListener("input",()=>{validate();syncEvidences();renderSummary()});
    block.addEventListener("change",()=>{validate();syncEvidences();syncChannel();renderSummary()});
    validate();syncEvidences();syncChannel();
  }
  /* Seção 7: quem assina + adicionar signatário (nenhuma testemunha de início). */
  const sec7=document.querySelector("#sec-assinatura .card-body");
  const cgContratoParam=new URLSearchParams(location.search).get("contrato");
  let extras=[];
  if(CG_VIA_BI&&!cgContratoParam)extras=[];
  else try{extras=JSON.parse(localStorage.getItem("cgExtraSignersV2")||"null")||null}catch(e){extras=null}
  if(!extras){
    /* Migra o formato antigo (canal único) sem perder quem já estava salvo. */
    try{
      extras=(JSON.parse(localStorage.getItem("cgExtraSignersV1")||"[]")||[]).map(s=>({
        name:s.name||"",rg:s.rg||"",cpf:s.cpf||"",type:s.type||"witness",
        email:s.channel==="whatsapp"?"":(s.contact||""),
        phone:s.channel==="whatsapp"?(s.contact||""):"",
        auth:s.channel==="whatsapp"?"whatsapp":"email",group:1,refusable:false,evidences:{}
      }));
    }catch(e){extras=[]}
  }
  if(sec7){
    sec7.querySelectorAll(".field").forEach(f=>{
      if(f.querySelector("#w1Name,#w1Rg,#w1Cpf,#w2Name,#w2Rg,#w2Cpf"))f.style.display="none";
    });
    if(CG_VIA_BI){
      const partyCard=(key,title,inner)=>`
        <div class="signer-card cg-fold-closed" data-signer-key="${key}">
          <div class="signer-card-head">
            <button type="button" class="signer-drag-handle" data-drag-handle aria-label="Arrastar para ordenar" title="Arrastar para ordenar">≡</button>
            <button type="button" class="signer-card-toggle" data-fold-toggle aria-expanded="false">
              <span class="signer-card-title" data-card-title>${title}</span>
              <span class="signer-group-chip" data-group-chip hidden></span>
              <span class="signer-card-status" data-card-status></span>
              <span class="cg-chevron" aria-hidden="true">⌄</span>
            </button>
          </div>
          <div class="signer-card-body" data-fold-body hidden>${inner}</div>
        </div>`;
      sec7.insertAdjacentHTML("beforeend",`
        <h3 class="subhead">Quem assina</h3>
        <div id="signerCards">
          ${partyCard("owner","Locador",signerBlock("owner",{type:"lessor"}))}
          ${partyCard("tenant","Locatário",signerBlock("tenant",{type:"lessee"}))}
          ${partyCard("broker","Imobiliária",
            '<div class="grid"><div class="field c6"><label for="brokerSignName">Quem assina pela imobiliária</label><input id="brokerSignName" data-optional="1" placeholder="Nome do corretor"></div>'
            +'<div class="field c6"><label for="brokerSignCpf">CPF de quem assina (Pix/certificado)</label><input id="brokerSignCpf" data-optional="1" class="cpf" maxlength="14" inputmode="numeric"></div></div>'
            +signerBlock("broker",{type:"broker"}))}
        </div>
        <button type="button" class="btn secondary no-print" id="btnAddSigner" style="margin-top:12px">+ Adicionar signatário</button>
        <div class="signer-order-row no-print">
          <label for="signerOrderToggle">Ordem das assinaturas</label>
          <input type="checkbox" id="signerOrderToggle" data-optional="1" role="switch" aria-label="Ordem das assinaturas">
        </div>`);
      $("brokerSignCpf")?.addEventListener("input",e=>{e.target.value=cpfMask(e.target.value)});
    }else{
      sec7.insertAdjacentHTML("beforeend",`
        <h3 class="subhead">Quem assina no Clicksign</h3>
        <div id="signersSummary"></div>
        <div id="extraSigners"></div>
        <button type="button" class="btn secondary no-print" id="btnAddSigner" style="margin-top:12px">+ Adicionar signatário</button>
        <p class="hint">Testemunha, cônjuge ou outra parte: adicione quantos precisar. Nenhuma testemunha vem de início. Na fila, quem está no grupo 2 só recebe o convite depois que o grupo 1 assinar, e assim por diante.</p>`);
    }
  }
  let orderEnabled=false,signerGroupsList=null;
  const newSignerUid=()=>"extra-"+Math.random().toString(36).slice(2,9);
  function readBlock(prefix){
    const evidences={};
    EVIDENCES.forEach(([key,suffix])=>{evidences[key]=Boolean($(prefix+"SignEv"+suffix)?.checked)});
    const blockEl=document.querySelector('[data-signer-block="'+prefix+'"]');
    const authValue=$(prefix+"SignAuth")?.value||"email";
    const channel=CG_VIA_BI?channelOf(authValue,v(prefix+"SignEmail"),v(prefix+"SignPhone"),blockEl?.dataset.activeChannel):null;
    const rawEmail=v(prefix+"SignEmail"),rawPhone=v(prefix+"SignPhone");
    return {
      email:CG_VIA_BI&&(channel!=="email"||isPlaceholderEmail(rawEmail))?"":rawEmail,
      phone:CG_VIA_BI&&(channel!=="whatsapp"||isPlaceholderPhone(rawPhone))?"":rawPhone,
      type:$(prefix+"SignType")?.value||"witness",
      auth:$(prefix+"SignAuth")?.value||"email",
      group:Math.min(20,Math.max(1,Math.trunc(Number(v(prefix+"SignGroup"))||1))),
      refusable:Boolean($(prefix+"SignRefusable")?.checked),
      evidences
    };
  }
  function extraHtml(s,i){
    if(CG_VIA_BI){
      const uid=s.uid||newSignerUid();s.uid=uid;
      return `<div class="signer-card signer-extra cg-fold-closed" data-extra="${i}" data-signer-key="${esc(uid)}">
        <div class="signer-card-head">
          <button type="button" class="signer-drag-handle" data-drag-handle aria-label="Arrastar para ordenar" title="Arrastar para ordenar">≡</button>
          <button type="button" class="signer-card-toggle" data-fold-toggle aria-expanded="false">
            <span class="signer-card-title" data-card-title>${esc(s.name||"Signatário")}</span>
            <span class="signer-group-chip" data-group-chip hidden></span>
            <span class="signer-card-status" data-card-status></span>
            <span class="cg-chevron" aria-hidden="true">⌄</span>
          </button>
        </div>
        <div class="signer-card-body" data-fold-body hidden>
        <div class="grid">
          <div class="field c6"><label for="extra${i}Name">Nome do signatário</label><input id="extra${i}Name" data-extra-name data-optional="1" value="${esc(s.name||"")}" placeholder="Nome completo" autocomplete="name"></div>
          <div class="field c3"><label for="extra${i}Rg">RG</label><input id="extra${i}Rg" data-extra-rg data-optional="1" value="${esc(s.rg||"")}"></div>
          <div class="field c3"><label for="extra${i}Cpf">CPF</label><input id="extra${i}Cpf" data-extra-cpf data-optional="1" class="cpf" maxlength="14" inputmode="numeric" value="${esc(s.cpf||"")}"></div>
        </div>
        ${signerBlock("extra"+i,s)}
        <button type="button" class="btn secondary no-print" data-extra-remove aria-label="Remover signatário ${esc(s.name||"")}" style="margin-top:8px">Remover signatário</button>
        </div>
      </div>`;
    }
    return `<div class="signer-extra" data-extra="${i}" style="border:1px solid var(--theme-line);border-radius:12px;padding:12px;margin-top:12px">
      <div class="grid">
        <div class="field c6"><label for="extra${i}Name">Nome do signatário</label><input id="extra${i}Name" data-extra-name data-optional="1" value="${esc(s.name||"")}" placeholder="Nome completo" autocomplete="name"></div>
        <div class="field c3"><label for="extra${i}Rg">RG</label><input id="extra${i}Rg" data-extra-rg data-optional="1" value="${esc(s.rg||"")}"></div>
        <div class="field c3"><label for="extra${i}Cpf">CPF</label><input id="extra${i}Cpf" data-extra-cpf data-optional="1" class="cpf" maxlength="14" inputmode="numeric" value="${esc(s.cpf||"")}"></div>
      </div>
      ${signerBlock("extra"+i,s)}
      <button type="button" class="btn secondary no-print" data-extra-remove aria-label="Remover signatário ${esc(s.name||"")}" style="margin-top:8px">Remover signatário</button>
    </div>`;
  }
  function collectExtras(){
    extras=[...document.querySelectorAll("[data-extra]")].map(box=>{
      const i=Number(box.dataset.extra);
      return {
        uid:box.dataset.signerKey||undefined,_index:i,
        name:box.querySelector("[data-extra-name]").value.trim(),
        rg:box.querySelector("[data-extra-rg]").value.trim(),
        cpf:box.querySelector("[data-extra-cpf]").value.trim(),
        ...readBlock("extra"+i)
      };
    });
    try{localStorage.setItem("cgExtraSignersV2",JSON.stringify(extras))}catch(e){}
    const witnesses=extras.filter(s=>s.type==="witness");
    [["w1Name","w1Rg","w1Cpf",witnesses[0]],["w2Name","w2Rg","w2Cpf",witnesses[1]]].forEach(([n,r,c,w])=>{
      if($(n))$(n).value=w?.name||"";if($(r))$(r).value=w?.rg||"";if($(c))$(c).value=w?.cpf||"";
    });
    return extras;
  }
  function renderExtras(){
    if(CG_VIA_BI){
      const wrap=$("signerCards");if(!wrap)return;
      wrap.querySelectorAll("[data-extra]").forEach(el=>el.remove());
      const order=signerGroupsList?flatSignerOrder():null;
      extras.forEach((extra,i)=>{
        if(!extra.uid)extra.uid=newSignerUid();
        const tmp=document.createElement("div");tmp.innerHTML=extraHtml(extra,i);
        const card=tmp.firstElementChild;
        let anchor=null;
        if(order){
          const pos=order.indexOf(extra.uid);
          for(let j=pos+1;j<order.length;j++){
            anchor=wrap.querySelector('[data-signer-key="'+order[j]+'"]');
            if(anchor)break;
          }
        }
        if(anchor)wrap.insertBefore(card,anchor);else wrap.appendChild(card);
      });
      wrap.querySelectorAll("[data-extra] [data-signer-block]").forEach(wireBlock);
      wireExtraCards(wrap);
      return;
    }
    const box=$("extraSigners");if(!box)return;
    box.innerHTML=extras.map(extraHtml).join("");
    box.querySelectorAll("[data-signer-block]").forEach(wireBlock);
    wireExtraCards(box);
  }
  function wireExtraCards(box){
    box.querySelectorAll("[data-extra]").forEach(el=>{
      el.addEventListener("input",()=>{collectExtras();renderSummary()});
      el.addEventListener("change",()=>{collectExtras();renderSummary()});
      const cpf=el.querySelector("[data-extra-cpf]");
      cpf?.addEventListener("input",()=>{cpf.value=cpfMask(cpf.value)});
      el.querySelector("[data-extra-remove]").onclick=()=>{
        collectExtras();
        const removedIndex=Number(el.dataset.extra);
        const removed={...(extras[removedIndex]||{})};
        const removedName=removed.name||"";
        extras.splice(removedIndex,1);
        try{localStorage.setItem("cgExtraSignersV2",JSON.stringify(extras))}catch(e){}
        if(CG_VIA_BI&&signerGroupsList){
          signerGroupsList=signerGroupsList.map(g=>g.filter(k=>k!==removed.uid)).filter(g=>g.length);
        }
        renderExtras();collectExtras();applySignerOrderVisual();renderSummary();
        if(window.cgShowUndo)window.cgShowUndo("Signatário removido"+(removedName?": "+removedName:""),()=>{
          collectExtras();
          extras.splice(Math.min(removedIndex,extras.length),0,removed);
          if(CG_VIA_BI&&signerGroupsList&&removed.uid)signerGroupsList.push([removed.uid]);
          renderExtras();collectExtras();applySignerOrderVisual();renderSummary();
        });
      };
    });
  }

  /* ===== Fluxo BI: dobras, ordem drag-and-drop agrupável, pendências =====
   * Card encolhido é o próprio item arrastável: soltar entre cards cria
   * etapa própria; soltar no meio de um card entra no grupo dele
   * (mesmo grupo assina junto, grupos em sequência, igual Clicksign). */
  function signerCardsEl(){return $("signerCards")}
  function cardByKey(key){return signerCardsEl()?.querySelector('[data-signer-key="'+key+'"]')}
  function prefixOfKey(key){
    if(["owner","tenant","broker"].includes(key))return key;
    const card=cardByKey(key);
    return card?"extra"+card.dataset.extra:null;
  }
  function flatSignerOrder(){return (signerGroupsList||[]).flat()}
  function ensureSignerGroups(){
    const wrap=signerCardsEl();if(!wrap)return;
    const keys=[...wrap.querySelectorAll("[data-signer-key]")].map(c=>c.dataset.signerKey);
    if(!signerGroupsList){
      const byGroup=new Map();
      keys.forEach(key=>{
        const prefix=prefixOfKey(key);
        const g=Math.max(1,Math.trunc(Number(prefix?v(prefix+"SignGroup"):1)||1));
        if(!byGroup.has(g))byGroup.set(g,[]);
        byGroup.get(g).push(key);
      });
      signerGroupsList=[...byGroup.entries()].sort((a,b)=>a[0]-b[0]).map(([,ks])=>ks);
    }
    const known=new Set(flatSignerOrder());
    keys.forEach(key=>{if(!known.has(key))signerGroupsList.push([key])});
    signerGroupsList=signerGroupsList.map(g=>g.filter(k=>keys.includes(k))).filter(g=>g.length);
  }
  function syncSignerGroupFields(){
    if(!CG_VIA_BI||!orderEnabled)return;
    ensureSignerGroups();
    (signerGroupsList||[]).forEach((group,gi)=>{
      group.forEach(key=>{
        const prefix=prefixOfKey(key);
        const field=prefix?$(prefix+"SignGroup"):null;
        if(field)field.value=orderEnabled?gi+1:1;
      });
    });
  }
  function applySignerOrderVisual(){
    if(!CG_VIA_BI)return;
    const wrap=signerCardsEl();if(!wrap)return;
    ensureSignerGroups();
    flatSignerOrder().forEach(key=>{
      const card=cardByKey(key);
      if(card)wrap.appendChild(card);
    });
    (signerGroupsList||[]).forEach((group,gi)=>{
      group.forEach((key,ki)=>{
        const card=cardByKey(key);if(!card)return;
        card.classList.toggle("cg-grouped",orderEnabled&&group.length>1);
        card.classList.toggle("cg-group-first",orderEnabled&&ki===0);
        card.classList.toggle("cg-group-last",orderEnabled&&ki===group.length-1);
        const chip=card.querySelector("[data-group-chip]");
        if(chip){chip.hidden=!orderEnabled;chip.textContent="Grupo "+(gi+1)}
      });
    });
    wrap.classList.toggle("cg-order-on",orderEnabled);
    syncSignerGroupFields();
  }
  function setSignerOrderEnabled(on){
    orderEnabled=Boolean(on);
    const toggle=$("signerOrderToggle");
    if(toggle)toggle.checked=orderEnabled;
    if(orderEnabled){
      signerCardsEl()?.querySelectorAll(".signer-card").forEach(card=>closeSignerFold(card));
    }
    applySignerOrderVisual();
    renderSummary();
  }
  function openSignerFold(card){
    if(!card)return;
    card.classList.remove("cg-fold-closed");
    const body=card.querySelector("[data-fold-body]");
    if(body)body.hidden=false;
    card.querySelector("[data-fold-toggle]")?.setAttribute("aria-expanded","true");
  }
  function closeSignerFold(card){
    if(!card)return;
    card.classList.add("cg-fold-closed");
    const body=card.querySelector("[data-fold-body]");
    if(body)body.hidden=true;
    card.querySelector("[data-fold-toggle]")?.setAttribute("aria-expanded","false");
  }
  window.cgOpenSignerFold=openSignerFold;
  window.cgSignerOrderState=()=>CG_VIA_BI?{orderEnabled,groups:signerGroupsList?signerGroupsList.map(g=>[...g]):null}:null;
  window.cgApplySignerOrderState=state=>{
    if(!CG_VIA_BI)return;
    if(state&&Array.isArray(state.groups)&&state.groups.length){
      signerGroupsList=state.groups.map(g=>[...g]);
      setSignerOrderEnabled(Boolean(state.orderEnabled));
    }else{
      signerGroupsList=null;
      ensureSignerGroups();
      const anyGroup=(signerGroupsList||[]).length>1;
      setSignerOrderEnabled(anyGroup);
    }
  };
  if(CG_VIA_BI){
    document.addEventListener("click",e=>{
      const toggle=e.target.closest("[data-fold-toggle]");
      if(toggle){
        const card=toggle.closest(".signer-card");
        if(card.classList.contains("cg-fold-closed"))openSignerFold(card);else closeSignerFold(card);
        return;
      }
      const line=e.target.closest("[data-pending-key]");
      if(line){
        const signer=allSigners().find(x=>x._key===line.dataset.pendingKey);
        if(!signer)return;
        const problem=window.cgSignerProblem?window.cgSignerProblem(signer):null;
        const fieldId=(problem&&problem.fieldId)||signer._ids?.email||"";
        const field=fieldId?$(fieldId):null;
        if(field){cgTeleportTo(field);setTimeout(()=>cgShake(field),60)}
        else{
          const card=cardByKey(signer._key);
          if(card){openSignerFold(card);cgTeleportTo(card)}
        }
      }
    });
    $("signerOrderToggle")?.addEventListener("change",e=>setSignerOrderEnabled(e.target.checked));
    /* Drag com toque ou mouse, só pela alça do card encolhido. */
    document.addEventListener("pointerdown",e=>{
      const handle=e.target.closest("[data-drag-handle]");
      if(!handle||!orderEnabled)return;
      const card=handle.closest(".signer-card"),wrap=signerCardsEl();
      if(!card||!wrap)return;
      e.preventDefault();e.stopPropagation();
      closeSignerFold(card);
      const rect=card.getBoundingClientRect();
      const offsetY=e.clientY-rect.top;
      const placeholder=document.createElement("div");
      placeholder.className="signer-drag-placeholder";
      placeholder.style.height=rect.height+"px";
      card.after(placeholder);
      card.classList.add("cg-dragging");
      card.style.width=rect.width+"px";
      card.style.left=rect.left+"px";
      card.style.top=rect.top+"px";
      let joinKey=null,beforeKey=null;
      const move=ev=>{
        card.style.top=(ev.clientY-offsetY)+"px";
        joinKey=null;beforeKey=null;
        const cards=[...wrap.querySelectorAll(".signer-card:not(.cg-dragging)")];
        let placed=false;
        for(const other of cards){
          const r=other.getBoundingClientRect();
          if(ev.clientY<r.top+r.height*0.3){beforeKey=other.dataset.signerKey;wrap.insertBefore(placeholder,other);placed=true;break}
          if(ev.clientY<=r.bottom-r.height*0.3){joinKey=other.dataset.signerKey;other.after(placeholder);placed=true;break}
        }
        if(!placed)wrap.appendChild(placeholder);
        cards.forEach(c=>c.classList.toggle("cg-join-target",c.dataset.signerKey===joinKey));
      };
      const up=()=>{
        document.removeEventListener("pointermove",move);
        document.removeEventListener("pointerup",up);
        document.removeEventListener("pointercancel",up);
        const key=card.dataset.signerKey;
        ensureSignerGroups();
        signerGroupsList=signerGroupsList.map(g=>g.filter(k=>k!==key)).filter(g=>g.length);
        if(joinKey){
          const group=signerGroupsList.find(g=>g.includes(joinKey));
          if(group)group.push(key);else signerGroupsList.push([key]);
        }else if(beforeKey){
          const gi=signerGroupsList.findIndex(g=>g.includes(beforeKey));
          signerGroupsList.splice(gi<0?signerGroupsList.length:gi,0,[key]);
        }else{
          signerGroupsList.push([key]);
        }
        placeholder.remove();
        card.classList.remove("cg-dragging");
        card.style.width="";card.style.left="";card.style.top="";
        wrap.querySelectorAll(".cg-join-target").forEach(c=>c.classList.remove("cg-join-target"));
        applySignerOrderVisual();
        renderSummary();
        document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
      };
      document.addEventListener("pointermove",move);
      document.addEventListener("pointerup",up);
      document.addEventListener("pointercancel",up);
    });
    /* Teclado na alça: setas movem o card de etapa. */
    document.addEventListener("keydown",e=>{
      const handle=e.target.closest?.("[data-drag-handle]");
      if(!handle||!orderEnabled||(e.key!=="ArrowUp"&&e.key!=="ArrowDown"))return;
      e.preventDefault();
      const key=handle.closest(".signer-card")?.dataset.signerKey;
      ensureSignerGroups();
      const gi=signerGroupsList.findIndex(g=>g.includes(key));
      if(gi<0)return;
      const group=signerGroupsList[gi].filter(k=>k!==key);
      signerGroupsList.splice(gi,1,...(group.length?[group]:[]));
      const target=e.key==="ArrowUp"?Math.max(0,gi-1):Math.min(signerGroupsList.length,gi+1);
      signerGroupsList.splice(target,0,[key]);
      applySignerOrderVisual();renderSummary();
      cardByKey(key)?.querySelector("[data-drag-handle]")?.focus();
    });
  }
  function partySigner(prefix,name,documentation,cpfFieldId,nameFieldId){
    if(!document.querySelector('[data-signer-block="'+prefix+'"]'))return null;
    return {name:name||"",documentation:documentation||"",...readBlock(prefix),_key:prefix,
      _ids:{email:prefix+"SignEmail",phone:prefix+"SignPhone",cpf:cpfFieldId||"",name:CG_VIA_BI?(nameFieldId||""):"",location:prefix+"SignEvLocation"}};
  }
  function allSigners(){
    const ownerCpf=ownerType==="pj"?v("ownerCpf"):v("ownerPfCpf");
    const list=[
      partySigner("owner",v("ownerPfName")||v("ownerName"),ownerCpf,ownerType==="pj"?"ownerCpf":"ownerPfCpf",ownerType==="pj"?"ownerName":"ownerPfName"),
      partySigner("tenant",v("tenantName"),v("tenantCpf"),"tenantCpf","tenantName"),
      partySigner("broker",v("brokerSignName"),v("brokerSignCpf"),"brokerSignCpf","brokerSignName"),
      ...collectExtras().map((s,i)=>{
        const idx=s._index??i;
        return {name:s.name,documentation:s.cpf,email:s.email,phone:s.phone,
          type:s.type,auth:s.auth,group:s.group,refusable:s.refusable,evidences:s.evidences,_key:s.uid||("extra"+idx),
          _ids:{email:"extra"+idx+"SignEmail",phone:"extra"+idx+"SignPhone",cpf:"extra"+idx+"Cpf",name:"extra"+idx+"Name",location:"extra"+idx+"SignEvLocation"}};
      })
    ].filter(Boolean);
    if(CG_VIA_BI){
      ensureSignerGroups();
      if(!orderEnabled)list.forEach(signer=>{signer.group=1});
      const order=flatSignerOrder();
      list.sort((a,b)=>{
        const pa=order.indexOf(a._key),pb=order.indexOf(b._key);
        return (pa<0?999:pa)-(pb<0?999:pb);
      });
    }
    return list;
  }
  window.cgCleanSignerChannels=()=>{
    if(!CG_VIA_BI)return;
    document.querySelectorAll("[data-signer-block]").forEach(block=>{
      if(block._cgSyncChannel)block._cgSyncChannel();
    });
  };
  window.cgClicksignSigners=allSigners;
  window.cgExtraSigners=()=>collectExtras();
  window.cgSetExtraSigners=list=>{
    extras=Array.isArray(list)?list:[];
    if(CG_VIA_BI){
      extras.forEach(extra=>{if(!extra.uid)extra.uid=newSignerUid()});
      signerGroupsList=null;
    }
    renderExtras();collectExtras();
    if(CG_VIA_BI)applySignerOrderVisual();
    renderSummary();
  };
  /* O que impede este signatário de assinar do jeito escolhido
   * (mesma regra do backend), com o campo para onde teleportar. */
  window.cgSignerProblem=function(signer){
    const ids=signer._ids||{};
    const phoneDigits=(signer.phone||"").replace(/\D/g,"");
    if(!signer.name||signer.name.split(/\s+/).filter(Boolean).length<2||/\d/.test(signer.name)){
      return {message:"Informe nome e sobrenome de "+(signer.name||"cada signatário")+", sem números (a Clicksign exige nome completo).",fieldId:ids.name||""};
    }
    /* CPF preenchido vai para a Clicksign e precisa ser válido
     * (dígito verificador): CPF inválido faz a API recusar o
     * signatário inteiro. Em branco, só Pix/certificado cobra. */
    if((signer.documentation||"").replace(/\D/g,"")&&!cpfOk(signer.documentation)){
      return {message:"O CPF de "+signer.name+" está inválido. Confira o CPF dele aqui na página e tente de novo.",fieldId:ids.cpf};
    }
    if(signer.email&&(/^(nome|seu[-_.]?e?-?mail|email|teste|exemplo)@/i.test(signer.email)||/@(email|example|exemplo|teste)\./i.test(signer.email))){
      return {message:signer.name+": o e-mail informado é de exemplo. Informe o e-mail real do signatário.",fieldId:ids.email};
    }
    const subscriber=phoneDigits.length>=10?phoneDigits.slice(2):phoneDigits;
    if(signer.phone&&(/^(\d)\1+$/.test(subscriber)||/^(9?8{8}|9?9{8}|9?0{8})$/.test(subscriber))){
      return {message:signer.name+": o telefone informado é de exemplo. Informe o telefone real do signatário, com DDD.",fieldId:ids.phone};
    }
    if(signer.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(signer.email)){
      return {message:signer.name+": o e-mail informado não é válido. Confira o e-mail dele aqui na página.",fieldId:ids.email};
    }
    if(signer.auth==="email"&&!signer.email){
      return {message:signer.name+": autenticação por e-mail precisa de um e-mail válido.",fieldId:ids.email};
    }
    /* Documentação Clicksign: localização obrigatória é recusada
     * junto com Pix e com biometria facial. */
    if(signer.evidences&&signer.evidences.location&&(signer.auth==="pix"||signer.evidences.facial_biometrics)){
      return {message:signer.name+": a Clicksign não aceita exigir localização junto com "+(signer.auth==="pix"?"autenticação por Pix":"biometria facial")+". Desmarque um dos dois.",fieldId:ids.location||ids.email};
    }
    if((signer.auth==="whatsapp"||signer.auth==="sms")&&phoneDigits.length!==11){
      return {message:signer.name+": autenticação por "+(signer.auth==="sms"?"SMS":"WhatsApp")+" precisa de celular com DDD (11 dígitos).",fieldId:ids.phone};
    }
    if(signer.phone&&phoneDigits.length!==11){
      return {message:signer.name+": o telefone precisa ter DDD + 9 dígitos (11 no total) para a Clicksign aceitar.",fieldId:ids.phone};
    }
    if((signer.auth==="pix"||signer.auth==="icp_brasil")&&(signer.documentation||"").replace(/\D/g,"").length!==11){
      return {message:signer.name+": autenticação por "+(signer.auth==="pix"?"Pix":"certificado digital")+" precisa do CPF do signatário.",fieldId:ids.cpf};
    }
    if(!signer.email&&!signer.phone){
      return {message:signer.name+": informe e-mail ou telefone para receber o convite.",fieldId:ids.email};
    }
    return null;
  };
  function signerLine(s){
    const ready=s.name&&(s.email||s.phone)&&!window.cgSignerProblem(s);
    const contact=[s.email,s.phone].filter(Boolean).join(" · ")||"sem e-mail/telefone";
    const ev=Object.entries(s.evidences||{}).filter(([,on])=>on).map(([k])=>(EVIDENCES.find(([key])=>key===k)||[])[2]||k);
    const inner='<b>'+esc(s.name||"(sem nome)")+'</b>'
      +'<span>'+esc(typeLabel(s.type))+'</span>'
      +'<span>'+esc(authLabel(s.auth))+'</span>'
      +(s.group>1?'<span>fila: grupo '+s.group+'</span>':'')
      +(ev.length?'<span>+ '+esc(ev.join(", "))+'</span>':'')
      +'<span>'+esc(contact)+'</span>'
      +'<span style="margin-left:auto;color:'+(ready?"var(--theme-green,#26734d)":"var(--theme-red,#b52332)")+'">'+(ready?"pronto ✓":"falta nome/contato")+'</span>';
    if(CG_VIA_BI)return '<button type="button" class="signer-pending-line" data-pending-key="'+esc(s._key||"")+'">'+inner+'</button>';
    return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:9px 12px;border:1px solid var(--theme-line);border-radius:10px;margin-top:8px">'+inner+'</div>';
  }
  window.cgSignerLine=signerLine;
  function renderSummary(){
    if(CG_VIA_BI){
      const fallback={owner:"Locador",tenant:"Locatário",broker:"Imobiliária"};
      allSigners().forEach(signer=>{
        const card=cardByKey(signer._key);if(!card)return;
        const ready=signer.name&&(signer.email||signer.phone)&&!window.cgSignerProblem(signer);
        const title=card.querySelector("[data-card-title]");
        if(title)title.textContent=(signer.name||fallback[signer._key]||"Signatário")+" · "+typeLabel(signer.type);
        const status=card.querySelector("[data-card-status]");
        if(status){
          status.textContent=ready?"pronto ✓":"falta preencher";
          status.style.color=ready?"var(--theme-green,#26734d)":"var(--theme-red,#b52332)";
        }
      });
      return;
    }
    const box=$("signersSummary");if(!box)return;
    box.innerHTML=allSigners().map(signerLine).join("");
  }
  window.cgRenderSignersSummary=renderSummary;
  if(CG_VIA_BI)["owner","tenant","broker"].forEach(prefix=>{
    const block=document.querySelector('[data-signer-block="'+prefix+'"]');
    if(block)wireBlock(block);
  });
  else document.querySelectorAll("#sec-locador [data-signer-block],#sec-locatario [data-signer-block],#sec-valores [data-signer-block]").forEach(wireBlock);
  ["ownerPfName","ownerName","tenantName","brokerSignName","ownerPfCpf","ownerCpf","tenantCpf"].forEach(id=>$(id)?.addEventListener("input",renderSummary));
  $("btnAddSigner")?.addEventListener("click",()=>{
    collectExtras();
    const uid=newSignerUid();
    extras.push({uid,name:"",rg:"",cpf:"",email:"",phone:"",type:"witness",auth:"email",group:1,refusable:false,evidences:{}});
    if(CG_VIA_BI&&signerGroupsList)signerGroupsList.push([uid]);
    renderExtras();collectExtras();
    if(CG_VIA_BI)applySignerOrderVisual();
    renderSummary();
    const card=CG_VIA_BI?cardByKey(uid):null;
    if(card)openSignerFold(card);
    (card?card.querySelector("[data-extra-name]"):document.querySelector("[data-extra]:last-child [data-extra-name]"))?.focus();
  });
  renderExtras();collectExtras();
  /* Os blocos de signatário nascem depois da restauração do rascunho:
   * reaplica os valores salvos nos campos que acabaram de aparecer. */
  try{
    const draft=(CG_VIA_BI&&!cgContratoParam)?null:JSON.parse(localStorage.getItem("cgDraftV1")||"null");
    if(draft&&draft.fields){
      document.querySelectorAll("[data-signer-block] input[id],[data-signer-block] select[id],#brokerSignName,#brokerSignCpf").forEach(el=>{
        if(!(el.id in draft.fields))return;
        if(el.type==="checkbox")el.checked=Boolean(draft.fields[el.id]);
        else el.value=draft.fields[el.id];
      });
      document.querySelectorAll("[data-signer-block]").forEach(block=>{
        block.dispatchEvent(new Event("change",{bubbles:true}));
      });
    }
  }catch(e){}
  if(CG_VIA_BI)applySignerOrderVisual();
  renderSummary();
})();

/* ===== Resumo final: signatários + prévia do documento ===== */
(function finalSummary(){
  const guide=document.querySelector("footer.bottom")||document.querySelector(".contract-reading-guide");
  if(!guide||$("finalSummary"))return;
  guide.insertAdjacentHTML("beforebegin",`
    <section class="card no-print" id="finalSummary">
      <div class="card-title"><h2>Resumo antes de gerar</h2></div>
      <div class="card-body">
        <h3 class="subhead">${CG_VIA_BI?"Signatários":"Signatários no Clicksign"}</h3>
        <div id="finalSigners"></div>
        <h3 class="subhead" style="margin-top:18px">${CG_VIA_BI?"Prévia do contrato":"Prévia do documento"}</h3>
        ${CG_VIA_BI?"":'<p class="hint">Veja como o contrato vai sair antes de gerar o PDF ou enviar para assinatura.</p>'}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn secondary" id="btnFinalPreview">Atualizar prévia</button>
        <button type="button" class="btn primary" id="btnDraftClicksign">Enviar para aprovação no Clicksign</button>
        <button type="button" class="btn secondary" id="btnSendClicksign">Enviar direto para assinatura</button>
        </div>
        ${CG_VIA_BI?"":'<p class="hint" style="margin-top:8px">Na <b>aprovação</b>, o contrato sobe como rascunho no Clicksign e <b>ninguém recebe nada</b>: você confere lá, altera signatários ou o arquivo se precisar, e só então ativa o envio. No <b>direto</b>, os signatários recebem o convite na hora (respeitando a fila).</p>'}
        <div id="clicksignResult" style="margin-top:10px"></div>
        <div id="finalPreviewBox" style="margin-top:12px"></div>
      </div>
    </section>`);
  function render(){
    const box=$("finalSigners");if(!box)return;
    const signers=window.cgClicksignSigners?window.cgClicksignSigners():[];
    box.innerHTML=signers.length&&window.cgSignerLine?signers.map(window.cgSignerLine).join(""):'<p class="hint">Nenhum signatário ainda.</p>';
  }
  document.querySelector("#contratoForm")?.addEventListener("input",render);
  document.querySelector("#contratoForm")?.addEventListener("change",render);
  document.addEventListener("click",e=>{if(e.target.closest("[data-extra-remove],#btnAddSigner"))setTimeout(render,50)});
  let previewUrl=null;
  $("btnFinalPreview").onclick=async()=>{
    const btn=$("btnFinalPreview"),box=$("finalPreviewBox");
    btn.disabled=true;btn.textContent="Gerando prévia…";
    try{
      const blob=await pdf(true);
      if(previewUrl)URL.revokeObjectURL(previewUrl);
      previewUrl=URL.createObjectURL(blob);
      box.innerHTML='<iframe src="'+previewUrl+'" title="Prévia do contrato" style="width:100%;height:640px;border:1px solid var(--theme-line);border-radius:12px;background:#fff"></iframe>'
        +'<p class="hint" style="margin-top:8px">Se algo estiver errado, corrija acima e toque em Atualizar prévia.</p>';
    }catch(e){
      box.innerHTML='<p class="hint">Não foi possível gerar a prévia agora. Confira os campos do contrato e tente de novo.</p>';
    }finally{btn.disabled=false;btn.textContent="Atualizar prévia"}
  };
  render();
})();


/* Enviar para a Clicksign (token fica no backend do BancoImob).
 * Dois caminhos: aprovação (rascunho no Clicksign, ninguém recebe
 * nada até o admin conferir/alterar e ativar lá) ou direto
 * (signatários recebem o convite, respeitando a fila). */
(function sendClicksign(){
  async function send(mode,btn){
    const box=$("clicksignResult");
    const all=(window.cgClicksignSigners?window.cgClicksignSigners():[]);
    const signers=all.filter(s=>s.name&&(s.email||s.phone));
    if(!signers.length){
      box.innerHTML='<p class="hint">Preencha nome e e-mail/telefone de pelo menos um signatário.</p>';
      const first=all[0];
      cgTeleportTo($(first?._ids?.email||"ownerSignEmail"));
      return;
    }
    for(const signer of signers){
      const problem=window.cgSignerProblem?window.cgSignerProblem(signer):null;
      if(problem){
        box.innerHTML='<p class="hint" style="color:var(--theme-red,#b52332)">'+esc(problem.message)+'</p>';
        const field=$(problem.fieldId)||$(signer._ids?.email);
        if(CG_VIA_BI&&window.cgShowMissingFor)window.cgShowMissingFor(field);
        else cgTeleportTo(field);
        return;
      }
    }
    const fila=signers.some(s=>s.group>1);
    const lista=signers.map(s=>"- "+s.name+" ("+(window.cgSignerTypeLabel?window.cgSignerTypeLabel(s.type):s.type)
      +", "+(window.cgSignerAuthLabel?window.cgSignerAuthLabel(s.auth):s.auth)
      +(fila?", fila grupo "+s.group:"")+"): "+[s.email,s.phone].filter(Boolean).join(" · ")).join("\n");
    const pergunta=mode==="draft"
      ? "Subir o contrato como RASCUNHO no Clicksign para sua aprovação?\n\nNinguém recebe nada agora. Lá você confere, altera signatários ou o arquivo se precisar, e ativa o envio quando estiver certo.\n\n"+lista
      : "Enviar o contrato DIRETO para assinatura na Clicksign?\n\nOs signatários recebem o convite"+(fila?" respeitando a fila (grupo 1 primeiro)":"")+".\n\n"+lista;
    if(!confirm(pergunta))return;
    const label=btn.textContent;
    btn.disabled=true;btn.textContent=mode==="draft"?"Subindo rascunho…":"Enviando para a Clicksign…";
    try{
      const blob=window.__cgEditedText&&window.cgPdfFromText?await window.cgPdfFromText(window.__cgEditedText):await pdf(true);
      const contentBase64=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(",")[1]);
        reader.onerror=reject;reader.readAsDataURL(blob);
      });
      const tenant=(v("tenantName")||"contrato").replace(/[^\wÀ-ÿ -]/g,"").trim();
      const groupRemap=new Map();
      signers.forEach(signer=>{if(!groupRemap.has(signer.group))groupRemap.set(signer.group,groupRemap.size+1)});
      const payloadSigners=signers.map(({_ids,_key,...rest})=>({...rest,group:groupRemap.get(rest.group)||1}));
      const response=await fetch("https://bancoimob-bronca.vercel.app/api/clicksign",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({mode,filename:"Contrato de locação - "+tenant+".pdf",contentBase64,signers:payloadSigners,authEmail:window.__cgAuth?.email||'',authPassword:window.__cgAuth?.password||'',authAccessToken:window.__cgAuth?.accessToken||'',handoffToken:window.__cgAuth?.handoffToken||handoffToken||''})
      });
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error((data.error||"A Clicksign recusou o envio.")+(data.envelopeId?" (rascunho parcial no Clicksign: envelope "+data.envelopeId+")":""));
      if(mode==="draft"){
        box.innerHTML='<p class="hint" style="color:var(--theme-green,#26734d)"><b>Rascunho criado no Clicksign ✓</b> Ninguém foi avisado. Abra o Clicksign, confira o contrato e os signatários, altere o que precisar e ative o envio por lá.</p>'
          +'<p class="hint"><a href="'+esc(data.url||"https://app.clicksign.com/")+'" target="_blank" rel="noopener noreferrer">Abrir o Clicksign ↗</a> (procure o rascunho "Contrato de locação - '+esc(tenant)+'")</p>';
      }else{
        box.innerHTML='<p class="hint" style="color:var(--theme-green,#26734d)"><b>Enviado para assinatura ✓</b> '+(data.sequenceEnabled?"A fila está ativa: o grupo 1 recebeu o convite; os próximos grupos são avisados quando o anterior terminar.":"Cada signatário recebe o link pelo canal escolhido.")+'</p>'
          +((data.notifyWarnings&&data.notifyWarnings.length)?'<p class="hint" style="color:var(--theme-red,#b52332)"><b>Atenção:</b> o documento foi criado, mas o convite não saiu para '+esc(data.notifyWarnings.join(", "))+'. Abra o Clicksign e reenvie o convite por lá.</p>':"")
          +(data.signers||[]).map(s=>'<p class="hint">'+esc(s.name)+(s.group>1?" (fila grupo "+s.group+")":"")+': <a href="'+esc(s.url)+'" target="_blank" rel="noopener noreferrer">link de assinatura ↗</a></p>').join("");
      }
      /* Contrato gerado ganha a página dele, 100% preenchida. */
      if(window.cgSaveContractPage)window.cgSaveContractPage();
    }catch(e){
      box.innerHTML='<p class="hint" style="color:var(--theme-red,#b52332)">Não foi possível '+(mode==="draft"?"criar o rascunho":"enviar")+': '+esc(e.message||"erro desconhecido")+'</p>';
    }finally{btn.disabled=false;btn.textContent=label}
  }
  const draftBtn=$("btnDraftClicksign"),sendBtn=$("btnSendClicksign");
  if(draftBtn)draftBtn.onclick=()=>send("draft",draftBtn);
  if(sendBtn)sendBtn.onclick=()=>send("send",sendBtn);
})();

/* ===== Quem preenche + editar texto antes de enviar ===== */
(function editBeforeSend(){
  /* Corretor responsável pelo contrato (quem preenche/assina pela imobiliária). */
  const panel=document.querySelector("#ownerPanel .card-body");
  if(panel&&!$("brokerResponsible")){
    panel.insertAdjacentHTML("beforeend",`
      <div class="field" style="margin-top:14px;max-width:360px">
        <label for="brokerResponsible">Quem está preenchendo o contrato</label>
        <select id="brokerResponsible">
          <option value="">Selecione o corretor</option>
          <option>André Bronca</option><option>Érica Bronca</option>
        </select>
      </div>`);
    $("brokerResponsible").addEventListener("change",e=>{
      if(e.target.value&&$("brokerSignName")){$("brokerSignName").value=e.target.value;$("brokerSignName").dispatchEvent(new Event("input",{bubbles:true}))}
    });
  }
  async function contractText(){
    window.__cgTextCapture=[];
    await pdf(true);
    const parts=window.__cgTextCapture;window.__cgTextCapture=null;
    const witnesses=CG_VIA_BI?cgWitnessNames():["1","2"];
    return "CONTRATO DE ALUGUEL DE TEMPORADA\n\n"+parts.join("\n\n")
      +"\n\nSão Sebastião /SP, "+longDate(v("contractDate"))+"."
      +"\n\nLOCADOR: ________________________    LOCATÁRIO: ________________________"
      +(witnesses.length?"\n\nTESTEMUNHAS:\n1ª____________________"+(witnesses.length>1?"    2ª____________________":""):"");
  }
  function normalizeEditedText(text){
    /* Texto editado antigo pode trazer o espaço dentro do negrito
     * ("**LOCADOR: **Nome"): o espaço sai para fora dos asteriscos. */
    return String(text||"").replace(/\*\*(\s*)([^*]*?)(\s*)\*\*/g,(m,a,b,c)=>a+"**"+b.trim()+"**"+c);
  }
  async function pdfFromText(text){
    text=normalizeEditedText(text);
    const J=window.jspdf.jsPDF,doc=new J({unit:"mm",format:"a4"}),logo=await loadLogo();
    let y=49;pageHeader(doc,logo);
    doc.setFont("helvetica","normal");doc.setFontSize(10.5);
    text.split(/\n\n+/).forEach((para,i)=>{
      para=para.trim();if(!para)return;
      if(i===0&&para.length<80){doc.setFont("helvetica","bold");doc.setFontSize(16);doc.text(para.replace(/\*\*/g,""),105,y,{align:"center"});y+=12;doc.setFont("helvetica","normal");doc.setFontSize(10.5);return}
      const tokens=[];
      para.split(/\*\*/).forEach((chunk,ci)=>chunk.split(/(\s+)/).forEach(w=>{if(w)tokens.push({t:w,b:ci%2===1})}));
      let x=20;
      const newline=()=>{x=20;y+=5;if(y>272){doc.addPage();y=51;pageHeader(doc,logo)}};
      tokens.forEach(tok=>{
        doc.setFont("helvetica",tok.b?"bold":"normal");
        const w=doc.getTextWidth(tok.t);
        if(x>20&&x+w>192)newline();
        if(x===20&&/^\s+$/.test(tok.t))return;
        doc.text(tok.t,x,y);x+=w;
      });
      y+=8;if(y>272){doc.addPage();y=51;pageHeader(doc,logo)}
    });
    addPdfFooter(doc);
    return doc.output("blob");
  }
  window.cgPdfFromText=pdfFromText;
  const summary=$("finalSummary .card-body");
  if(CG_VIA_BI&&summary&&!$("contractTextEditor")){
    const box=$("finalPreviewBox");
    box.innerHTML='<textarea id="contractTextEditor" data-optional="1" rows="22" aria-label="Prévia do contrato" placeholder="Toque em Atualizar prévia"></textarea>'
      +'<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'
      +'<button type="button" class="btn secondary" id="btnResetEditedText">Voltar ao texto do formulário</button></div>'
      +'<p class="hint" id="editedTextStatus"></p>';
    const editor=$("contractTextEditor");
    let previewLoaded=false,previewTimer=null;
    async function loadPreviewText(force){
      if(window.__cgEditedText&&!force){
        editor.value=window.__cgEditedText;previewLoaded=true;
        $("editedTextStatus").textContent="Texto editado — é este que gera o PDF, o DOCX e sobe para o Clicksign.";
        return;
      }
      if(window.__cgEditedText&&force&&!confirm("Atualizar a prévia pelo formulário apaga sua edição do texto. Continuar?"))return;
      const btn=$("btnFinalPreview");
      if(btn){btn.disabled=true;btn.textContent="Gerando prévia…"}
      try{
        editor.value=await contractText();
        window.__cgEditedText=null;window.__cgEditedSnapshot=null;
        previewLoaded=true;
        $("editedTextStatus").textContent="";
        updateStaleBadge();
      }finally{if(btn){btn.disabled=false;btn.textContent="Atualizar prévia"}}
    }
    editor.addEventListener("input",()=>{
      window.__cgEditedText=editor.value;
      window.__cgEditedSnapshot=formSnapshot();
      previewLoaded=true;
      $("editedTextStatus").textContent="Texto editado — é este que gera o PDF, o DOCX e sobe para o Clicksign.";
      updateStaleBadge();
    });
    $("btnResetEditedText").onclick=()=>loadPreviewText(true);
    const previewBtn=$("btnFinalPreview");
    if(previewBtn)previewBtn.onclick=()=>loadPreviewText(Boolean(window.__cgEditedText));
    /* Prévia acompanha o formulário enquanto ninguém editou o texto. */
    document.querySelector("#contratoForm")?.addEventListener("input",e=>{
      if(e.target===editor||window.__cgEditedText)return;
      if(!previewLoaded&&!v("tenantName"))return;
      clearTimeout(previewTimer);
      previewTimer=setTimeout(()=>{if(!window.__cgEditedText)loadPreviewText(false)},900);
    });
  }
  if(!CG_VIA_BI&&summary&&!$("btnEditText")){
    $("btnFinalPreview")?.insertAdjacentHTML("afterend",
      ' <button type="button" class="btn secondary" id="btnEditText">Editar texto do contrato</button>'
      +'<div id="editTextBox" style="margin-top:12px"></div>');
    $("btnEditText").onclick=async()=>{
      const box=$("editTextBox"),btn=$("btnEditText");
      btn.disabled=true;btn.textContent="Carregando texto…";
      try{
        const text=window.__cgEditedText||await contractText();
        box.innerHTML='<p class="hint">Edite o texto aqui mesmo, sem salvar arquivo. <b>**texto entre asteriscos**</b> sai em negrito no PDF; linha em branco separa um parágrafo do outro. O que estiver nesta caixa é o que vai para a prévia, para o PDF, para o DOCX e para a Clicksign.</p>'
          +'<textarea id="contractTextEditor" rows="22" style="width:100%;font:inherit;line-height:1.55;padding:12px;border:1px solid var(--theme-line);border-radius:12px;background:var(--theme-surface);color:var(--theme-text)"></textarea>'
          +'<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap">'
          +'<button type="button" class="btn primary" id="btnSaveEditedText">Usar este texto</button>'
          +'<button type="button" class="btn secondary" id="btnResetEditedText">Voltar ao texto do formulário</button></div>'
          +'<p class="hint" id="editedTextStatus"></p>';
        $("contractTextEditor").value=text;
        $("btnSaveEditedText").onclick=()=>{
          window.__cgEditedText=$("contractTextEditor").value;
          window.__cgEditedSnapshot=formSnapshot();
          updateStaleBadge();
          $("editedTextStatus").textContent="Texto editado guardado ✓ Prévia, PDF, DOCX e envio para assinatura usam esta versão.";
          $("btnFinalPreview")?.click();
        };
        $("btnResetEditedText").onclick=()=>{
          window.__cgEditedText=null;window.__cgEditedSnapshot=null;box.innerHTML="";
          updateStaleBadge();
          $("btnFinalPreview")?.click();
        };
      }finally{btn.disabled=false;btn.textContent="Editar texto do contrato"}
    };
  }
  /* Prévia e envio usam o texto editado quando ele existe. */
  const originalPreview=$("btnFinalPreview")?.onclick;
  if(!CG_VIA_BI&&$("btnFinalPreview")){
    $("btnFinalPreview").onclick=async()=>{
      if(!window.__cgEditedText)return originalPreview&&originalPreview();
      const btn=$("btnFinalPreview"),box=$("finalPreviewBox");
      btn.disabled=true;btn.textContent="Gerando prévia…";
      try{
        const blob=await pdfFromText(window.__cgEditedText);
        box.innerHTML='<iframe src="'+URL.createObjectURL(blob)+'" title="Prévia do contrato editado" style="width:100%;height:640px;border:1px solid var(--theme-line);border-radius:12px;background:#fff"></iframe>';
      }finally{btn.disabled=false;btn.textContent="Atualizar prévia"}
    };
  }
  /* Texto editado x formulário: se o formulário mudar depois de salvar a
     edição, avisa que o texto guardado pode estar desatualizado. */
  function formSnapshot(){
    const parts=[];
    document.querySelectorAll("#contratoForm input,#contratoForm select,#contratoForm textarea").forEach(el=>{
      if(el.id==="contractTextEditor")return;
      parts.push((el.id||el.name||"")+"="+(el.type==="checkbox"||el.type==="radio"?el.checked:el.value));
    });
    return parts.join("|");
  }
  function editedStale(){
    return !!(window.__cgEditedText&&window.__cgEditedSnapshot!=null&&formSnapshot()!==window.__cgEditedSnapshot);
  }
  function updateStaleBadge(){
    let badge=$("editedStaleBadge");
    if(!editedStale()){if(badge)badge.remove();return}
    const anchor=$("btnEditText")||$("editedTextStatus");
    if(!badge&&anchor){
      badge=document.createElement("p");
      badge.id="editedStaleBadge";badge.className="hint";
      badge.style.cssText="color:#b45309;font-weight:600";
      anchor.insertAdjacentElement("afterend",badge);
    }
    if(badge)badge.textContent="⚠️ O formulário mudou depois da edição do texto — o texto guardado pode estar desatualizado. Confira a prévia ou volte ao texto do formulário.";
  }
  document.addEventListener("input",updateStaleBadge,true);
  document.addEventListener("change",updateStaleBadge,true);
  /* Antes de gerar/enviar com texto desatualizado, confirma. */
  document.addEventListener("click",e=>{
    if(!e.target.closest("#btnGerarTop,#btnGerarBottom,#btnGerarDocx,#btnGerarDocxTop,#btnFinalPreview,#btnSendClicksign,#btnDraftClicksign"))return;
    if(editedStale()&&!confirm("O formulário mudou depois que você editou o texto do contrato.\n\nO documento vai sair com o texto editado guardado, sem as mudanças novas do formulário.\n\nContinuar mesmo assim?")){
      e.stopImmediatePropagation();e.preventDefault();
    }
  },true);
  /* Gerar PDF e Salvar como DOCX também usam o texto editado. */
  function downloadBlob(blob,name){
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  }
  function editedFileName(ext){
    return "Contrato_Temporada_"+(v("tenantName").replace(/\s+/g,"_")||"EBIMOB")+"."+ext;
  }
  async function docxFromText(text){
    text=normalizeEditedText(text);
    if(!window.docx)return alert("O motor de DOCX não foi carregado. Permita o script externo usado pelo gerador.");
    const D=window.docx;
    const children=text.split(/\n\n+/).map(p=>p.trim()).filter(Boolean).map((para,i)=>{
      if(i===0&&para.length<80)return new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:180},
        children:[new D.TextRun({text:para.replace(/\*\*/g,""),bold:true,font:"Arial",size:28})]});
      const runs=para.split(/\*\*/).map((chunk,ci)=>new D.TextRun({text:chunk.replace(/\n/g," "),bold:ci%2===1,font:"Arial",size:21}));
      return new D.Paragraph({children:runs,spacing:{after:120,line:276}});
    });
    let headerChildren=[new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.TextRun({text:"Erica Bronca",bold:true,font:"Arial",size:16})]}),new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:60},children:[new D.TextRun({text:"CRECI: 199.167-F",bold:true,font:"Arial",size:16})]})];
    try{const img=await fetch("8cfe7577-9f1e-4c6e-b5e7-e9bb65569ef7.png").then(r=>r.arrayBuffer());headerChildren.unshift(new D.Paragraph({alignment:D.AlignmentType.CENTER,children:[new D.ImageRun({data:img,type:"png",transformation:{width:74,height:57}})]}))}catch(e){}
    const footerChildren=[
      new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"E. Bronca Corretora de Imóveis",font:"Arial",size:16})]}),
      new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"CRECI: 199.167-F",font:"Arial",size:16})]}),
      new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"Estrada Mario de Moraes 1033, casa 1, Juquehy, São Sebastião/SP",font:"Arial",size:14})]}),
      new D.Paragraph({alignment:D.AlignmentType.CENTER,spacing:{after:0},children:[new D.TextRun({text:"(12) 98123-5534",font:"Arial",size:16})]})
    ];
    const doc=new D.Document({creator:"EBIMOB",sections:[{headers:{default:new D.Header({children:headerChildren})},footers:{default:new D.Footer({children:footerChildren})},properties:{page:{margin:{top:1200,right:1134,bottom:1200,left:1134}}},children}]});
    downloadBlob(await D.Packer.toBlob(doc),editedFileName("docx"));
  }
  ["btnGerarTop","btnGerarBottom"].forEach(id=>{
    const b=$(id);if(!b)return;const orig=b.onclick;
    b.onclick=()=>{
      if(!window.__cgEditedText)return orig&&orig();
      saveOwnerAndRun(async()=>downloadBlob(await pdfFromText(window.__cgEditedText),editedFileName("pdf")));
    };
  });
  ["btnGerarDocx","btnGerarDocxTop"].forEach(id=>{
    const b=$(id);if(!b)return;const orig=b.onclick;
    b.onclick=()=>{
      if(!window.__cgEditedText)return orig&&orig();
      saveOwnerAndRun(()=>docxFromText(window.__cgEditedText));
    };
  });
})();


/* Campo faltando impede gerar/enviar: a página teleporta direto para
 * o primeiro campo que está bloqueando (sem deslizar) e lista o resto.
 * Campos de signatário (data-optional) não bloqueiam PDF/DOCX — só o
 * envio para assinatura confere signatário, na hora dele.
 * No fluxo pelo BI, a lista vira "Faltam:" agrupada por etapa
 * (Imóvel (3) / - CEP / - Número …), cada item tocável levando ao
 * campo exato, abrindo seção/dobra e balançando a caixinha. */
(function missingFieldsAlert(){
  const OPTIONAL=/complemento/i;
  const SECTIONS={"sec-clausulas":[1,"Cláusulas"],"sec-locador":[2,"Locador"],"sec-imovel":[3,"Imóvel"],"sec-datas":[4,"Datas"],"sec-valores":[5,"Valores"],"sec-locatario":[6,"Locatário"],"sec-assinatura":[7,"Assinatura"]};
  function sectionOf(el){
    const card=el.closest?.("section.card[id]");
    if(card&&SECTIONS[card.id])return{number:SECTIONS[card.id][0],name:SECTIONS[card.id][1]};
    const title=card?.querySelector(".card-title h2")?.textContent?.trim()||"";
    const m=title.match(/^(\d+)[.\s]+(.+)$/);
    return m?{number:Number(m[1]),name:m[2].trim()}:{number:99,name:title||"Contrato"};
  }
  function labelOf(el){
    let label=el.closest(".field")?.querySelector("label")?.textContent?.trim()||el.id||"campo";
    if(!CG_VIA_BI)return label;
    /* Rótulo igual ao da tela, com o contexto quando o mesmo nome se
     * repete (banco do locador x da imobiliária, parcelas, signatário). */
    if(el.id==="brokerPix")return "Pix da imobiliária";
    if(el.id==="ownerPfCpf"||el.id==="ownerCpf")return "CPF do locador";
    if(el.id==="tenantCpf")return "CPF do locatário";
    if(el.id==="brokerSignCpf")return "CPF de quem assina pela imobiliária";
    const bank=el.closest(".bank-card");
    if(bank){
      const who=/imobili/i.test(bank.querySelector("h3")?.textContent||"")?" da imobiliária":" do locador";
      return label+who;
    }
    const installment=el.closest(".installment");
    if(installment){
      const title=installment.querySelector(".installment-title b")?.textContent?.trim()||"Parcela";
      return title.charAt(0).toUpperCase()+title.slice(1).toLowerCase()+": "+label;
    }
    const signer=el.closest(".signer-card");
    if(signer){
      const title=signer.querySelector("[data-card-title]")?.textContent?.trim();
      if(title)return label+" ("+title+")";
    }
    return label;
  }
  function missing(){
    const out=[];
    document.querySelectorAll("#contratoForm input,#contratoForm select,#contratoForm textarea").forEach(el=>{
      if(el.type==="hidden"||el.type==="checkbox"||el.type==="radio"||el.type==="file")return;
      if(el.dataset.optional)return;
      if(CG_VIA_BI&&(CG_BI_OPTIONAL_FIELDS.includes(el.id)||el.hasAttribute("data-extra-rg")))return;
      /* Campo só de leitura (Diárias) é calculado: quem bloqueia são
       * as datas, não ele — não entra na lista do BI. */
      if(CG_VIA_BI&&el.readOnly)return;
      /* Escondido de propósito (PF/PJ inativo, testemunhas antigas) não
       * bloqueia; seção recolhida bloqueia e o teleporte abre ela. */
      if(el.closest(".hidden"))return;
      if(el.closest(".field")?.style.display==="none")return;
      if(String(el.value||"").trim())return;
      const label=labelOf(el);
      if(OPTIONAL.test(label))return;
      /* BI: cada campo conta uma vez (CEP do imóvel e do locatário são
       * faltas diferentes). CG normal: como era, sem repetir rótulo. */
      if(CG_VIA_BI){if(!out.some(item=>item.el===el))out.push({label,el,...sectionOf(el)})}
      else if(!out.some(item=>item.label===label))out.push({label,el});
    });
    return out;
  }
  /* Agrupa por etapa em ordem crescente; dentro do grupo fica a ordem
   * do formulário (a ordem em que os itens chegaram). */
  function groupMissing(list){
    const groups=new Map();
    list.forEach(item=>{
      const key=item.number+"|"+item.name;
      if(!groups.has(key))groups.set(key,{number:item.number,name:item.name,items:[]});
      groups.get(key).items.push(item);
    });
    return [...groups.values()].sort((a,b)=>a.number-b.number);
  }
  window.cgMissingGroups=()=>groupMissing(missing()).map(g=>({number:g.number,name:g.name,items:g.items.map(i=>i.label)}));
  window.cgShowMissingFor=el=>{if(el&&CG_VIA_BI)showMissingModal([{label:labelOf(el),el,...sectionOf(el)}])};
  function showMissingModal(list){
    document.querySelector(".cg-missing-overlay")?.remove();
    const overlay=document.createElement("div");
    overlay.className="cg-overlay cg-missing-overlay";
    const groups=groupMissing(list);
    overlay.innerHTML='<div class="cg-modal cg-missing-modal" role="dialog" aria-modal="true" aria-label="Faltam"><h2>Faltam:</h2>'
      +groups.map(g=>'<h3 class="cg-missing-group">'+esc(g.name)+" ("+g.number+")</h3>"
        +g.items.map(item=>'<button type="button" class="cg-missing-item">- '+esc(item.label)+"</button>").join("")).join("")
      +'<div class="cg-actions" style="margin-top:14px"><button type="button" class="btn secondary" data-missing-close>Fechar</button></div></div>';
    const items=groups.flatMap(g=>g.items);
    const close=()=>{overlay.remove();document.body.style.overflow="";document.removeEventListener("keydown",onKey)};
    const onKey=e=>{if(e.key==="Escape")close()};
    overlay.querySelectorAll(".cg-missing-item").forEach((btn,i)=>{
      btn.onclick=()=>{
        const el=items[i]?.el;
        close();
        if(el){cgTeleportTo(el);setTimeout(()=>cgShake(el),60)}
      };
    });
    overlay.querySelector("[data-missing-close]").onclick=close;
    overlay.onclick=e=>{if(e.target===overlay)close()};
    document.addEventListener("keydown",onKey);
    document.body.appendChild(overlay);
    document.body.style.overflow="hidden";
  }
  document.addEventListener("click",e=>{
    if(!e.target.closest("#btnGerarTop,#btnGerarBottom,#btnGerarDocx,#btnGerarDocxTop,#btnSendClicksign,#btnDraftClicksign"))return;
    const list=missing();
    if(list.length){
      e.stopImmediatePropagation();e.preventDefault();
      if(CG_VIA_BI){showMissingModal(list);return}
      cgTeleportTo(list[0].el);
      alert("Falta preencher (a página já foi para o primeiro):\n\n• "+list.map(item=>item.label).join("\n• "));
      cgTeleportTo(list[0].el);
    }
  },true);
})();

/* ===== Página privada: login do BancoImob para abrir o contrato ===== */
/* Login social — flags SEPARADAS (2026-12-18):
 * - GOOGLE_LOGIN_ATIVO: fluxo OAuth via Supabase pronto abaixo, mas
 *   DESLIGADO até o provider Google ser ligado no Supabase
 *   (Authentication > Providers > Google) e a URL de retorno
 *   https://contrato-generator-bronca.vercel.app/locacao-temporada.html
 *   ser liberada lá. Ligar = trocar esta constante para true e
 *   publicar. Só isso.
 * - APPLE_LOGIN_ATIVO: Apple segue só visual, com aviso honesto
 *   (exigiria conta Apple Developer paga, fora do sempre-gratuito). */
const GOOGLE_LOGIN_ATIVO=true;
const APPLE_LOGIN_ATIVO=false;
const CG_SUPABASE_URL="https://ctfmuvtvjvlzjiapyrdh.supabase.co";
const CG_SUPABASE_KEY="sb_publishable_EpiB8s1RrbMW9_75MkF01w_7AdDhMhT";
/* TRAVA DE ACESSO (decisão do Andre, 2026-12-18): entram só os 3
 * e-mails da equipe ou corretor criado pelo admin (papel
 * app_metadata.bancoimob_role e/ou linha ativa em
 * mare_broker_profiles). Google de fora da equipe é barrado
 * pós-login, antes de abrir qualquer contrato. */
const CG_TEAM_EMAILS=["andrebronca@gmail.com","andrebronca60@gmail.com","ericabronca@gmail.com"];
async function cgVerifyAccess(user,accessToken){
  if(!user?.id)return false;
  if(CG_TEAM_EMAILS.includes(String(user.email||"").trim().toLowerCase()))return true;
  const hasRole=Boolean(user.app_metadata?.bancoimob_role);
  try{
    const r=await fetch(CG_SUPABASE_URL+"/rest/v1/mare_broker_profiles?user_id=eq."+encodeURIComponent(user.id)+"&select=user_id,is_active&limit=1",
      {headers:{apikey:CG_SUPABASE_KEY,Authorization:"Bearer "+accessToken}});
    if(!r.ok)return hasRole;
    const rows=await r.json().catch(()=>null);
    if(Array.isArray(rows)&&rows[0])return rows[0].is_active!==false;
    return hasRole;
  }catch(e){return hasRole}
}
/* Sessão persistida no domínio do CG (igual ao BancoImob faz no dele):
 * quem já entrou uma vez — passe do BI, Google ou e-mail/senha — não
 * loga de novo ao reabrir a página do contrato pelo link direto.
 * Guarda access+refresh token do Supabase, nunca a senha. Sem sessão
 * válida ou sem aprovação, continua pedindo login e nada do contrato
 * aparece; a trava de equipe/corretor e a conferência no backend
 * seguem valendo a cada abertura. */
const CG_SESSION_KEY="cgAuthSessionV1";
let cgRefreshTimer=null;
function cgReadSession(){
  try{
    const s=JSON.parse(localStorage.getItem(CG_SESSION_KEY)||"null");
    return s&&s.accessToken&&s.refreshToken?s:null;
  }catch(e){return null}
}
function cgClearSession(){
  try{localStorage.removeItem(CG_SESSION_KEY)}catch(e){}
  if(cgRefreshTimer){clearTimeout(cgRefreshTimer);cgRefreshTimer=null}
}
function cgScheduleRefresh(expiresAt,refreshToken){
  if(cgRefreshTimer)clearTimeout(cgRefreshTimer);
  const delay=Math.min(Math.max(5000,(expiresAt-Date.now()/1000-60)*1000),2147483647);
  cgRefreshTimer=setTimeout(async()=>{
    const data=await cgRefreshTokens(refreshToken);
    if(data&&window.__cgAuth)window.__cgAuth.accessToken=data.access_token;
  },delay);
}
function cgPersistSession({accessToken,refreshToken,expiresIn,expiresAt,email}){
  if(!accessToken||!refreshToken)return;
  const exp=Number(expiresAt)||(Date.now()/1000+(Number(expiresIn)||3600));
  try{localStorage.setItem(CG_SESSION_KEY,JSON.stringify({accessToken,refreshToken,expiresAt:exp,email:email||""}))}catch(e){}
  cgScheduleRefresh(exp,refreshToken);
}
async function cgRefreshTokens(refreshToken){
  try{
    const r=await fetch(CG_SUPABASE_URL+"/auth/v1/token?grant_type=refresh_token",{
      method:"POST",
      headers:{apikey:CG_SUPABASE_KEY,"Content-Type":"application/json"},
      body:JSON.stringify({refresh_token:refreshToken})
    });
    const data=await r.json().catch(()=>({}));
    if(!r.ok||!data.access_token||!data.refresh_token)return null;
    cgPersistSession({accessToken:data.access_token,refreshToken:data.refresh_token,expiresIn:data.expires_in,email:data.user?.email||""});
    return data;
  }catch(e){return null}
}
async function cgFetchUser(accessToken){
  const r=await fetch(CG_SUPABASE_URL+"/auth/v1/user",
    {headers:{apikey:CG_SUPABASE_KEY,Authorization:"Bearer "+accessToken}});
  if(!r.ok)return null;
  return r.json().catch(()=>null);
}
/* Reabre com a sessão guardada: valida (renovando se venceu) e aplica
 * a mesma trava de acesso. Conta admin/equipe é reconhecida pelo
 * e-mail, como no login normal. */
async function cgRestoreSession(){
  const saved=cgReadSession();
  if(!saved)return false;
  try{
    let accessToken=saved.accessToken,user=null;
    if(saved.expiresAt&&saved.expiresAt*1000>Date.now()+30000)user=await cgFetchUser(accessToken);
    if(!user?.id){
      const data=await cgRefreshTokens(saved.refreshToken);
      if(!data){cgClearSession();return false}
      accessToken=data.access_token;
      user=data.user?.id?data.user:await cgFetchUser(accessToken);
    }
    if(!user?.id){cgClearSession();return false}
    if(!await cgVerifyAccess(user,accessToken)){
      cgClearSession();
      try{sessionStorage.setItem("cgLoginFeedback","Esta conta não tem acesso ao Contract Generator. O acesso é só para a equipe e corretores cadastrados pelo administrador.")}catch(e){}
      return false;
    }
    window.__cgAuth={email:user.email||saved.email||"",accessToken};
    const current=cgReadSession();
    if(current)cgScheduleRefresh(current.expiresAt,current.refreshToken);
    window.cgLoadOwnerNames?.({accessToken});
    return true;
  }catch(e){return false}
}
function cgAccessBlocker(){
  const blocker=document.createElement("div");
  blocker.className="bronca-login";
  blocker.style.cssText="position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center";
  blocker.innerHTML='<div class="bronca-card"><p class="bronca-sub" style="margin:0">Conferindo seu acesso…</p></div>';
  document.body.appendChild(blocker);document.body.style.overflow="hidden";
  return blocker;
}
(function privatePage(){
  /* Volta do login do Google perde a query: repõe o destino
   * (?contrato=<slug>) guardado antes de sair, para cair direto na
   * página do contrato pedida. */
  try{
    const returnSlug=sessionStorage.getItem("cgReturnContrato");
    if(returnSlug&&!new URLSearchParams(location.search).get("contrato")){
      const params=new URLSearchParams(location.search);
      params.set("contrato",returnSlug);
      history.replaceState(null,"",location.pathname+"?"+params.toString());
    }
    if(returnSlug)sessionStorage.removeItem("cgReturnContrato");
  }catch(e){}
  /* Vindo do BancoImob já logado (link com handoff), passa direto:
     a senha já foi colocada lá. Acesso direto pede login. */
  const handoff=new URLSearchParams(location.search).get("handoff");
  if(handoff){
    window.__cgAuth={handoffToken:handoff};
    const renew=()=>fetch("https://bancoimob-bronca.vercel.app/api/contract-handoff?action=refresh",{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({token:handoff})}).catch(()=>{});
    setInterval(renew,10*60*1000);
    return;
  }
  /* Vindo do ADM do BancoImob (Contratos → Abrir no CG): passe de uso
   * único troca por sessão aqui, sem pedir senha de novo. O passe sai
   * da URL na hora; o ?contrato=<slug> fica para carregar preenchido. */
  const ssoPass=new URLSearchParams(location.search).get("sso");
  if(ssoPass){
    const cleanParams=new URLSearchParams(location.search);
    cleanParams.delete("sso");
    history.replaceState(null,"",location.pathname+(cleanParams.toString()?"?"+cleanParams.toString():""));
    const blocker=document.createElement("div");
    blocker.className="bronca-login";
    blocker.style.cssText="position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center";
    blocker.innerHTML='<div class="bronca-card"><p class="bronca-sub" style="margin:0">Conferindo seu acesso…</p></div>';
    document.body.appendChild(blocker);document.body.style.overflow="hidden";
    (async()=>{
      try{
        const r=await fetch(CG_SUPABASE_URL+"/auth/v1/verify",{
          method:"POST",
          headers:{apikey:CG_SUPABASE_KEY,"Content-Type":"application/json"},
          body:JSON.stringify({type:"magiclink",token_hash:ssoPass})
        });
        const data=await r.json().catch(()=>({}));
        const accessToken=data.access_token||"";
        const user=data.user||null;
        if(!r.ok||!accessToken||!user?.id)throw new Error("passe inválido");
        if(!await cgVerifyAccess(user,accessToken)){
          cgClearSession();
          sessionStorage.setItem("cgLoginFeedback","Esta conta não tem acesso ao Contract Generator. O acesso é só para a equipe e corretores cadastrados pelo administrador.");
          location.reload();return;
        }
        window.__cgAuth={email:user.email||"",accessToken};
        cgPersistSession({accessToken,refreshToken:data.refresh_token,expiresIn:data.expires_in,email:user.email||""});
        blocker.remove();document.body.style.overflow="";
        window.cgLoadOwnerNames?.({accessToken});
      }catch(e){
        /* Passe vencido, mas já há sessão guardada neste aparelho:
         * abre com ela, sem pedir login de novo. */
        if(await cgRestoreSession()){blocker.remove();document.body.style.overflow="";return}
        sessionStorage.setItem("cgLoginFeedback","Esse passe de entrada expirou. Entre com e-mail e senha.");
        location.reload();
      }
    })();
    return;
  }
  /* Volta do OAuth do Google: sessão vem no hash. Valida no Supabase
     e aplica a trava antes de liberar a página; token sai da URL. */
  const hashParams=new URLSearchParams(location.hash.replace(/^#/,""));
  const oauthToken=hashParams.get("access_token");
  if(oauthToken&&GOOGLE_LOGIN_ATIVO){
    history.replaceState(null,"",location.pathname+location.search);
    const blocker=document.createElement("div");
    blocker.className="bronca-login";
    blocker.style.cssText="position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center";
    blocker.innerHTML='<div class="bronca-card"><p class="bronca-sub" style="margin:0">Conferindo seu acesso…</p></div>';
    document.body.appendChild(blocker);document.body.style.overflow="hidden";
    (async()=>{
      try{
        const r=await fetch(CG_SUPABASE_URL+"/auth/v1/user",
          {headers:{apikey:CG_SUPABASE_KEY,Authorization:"Bearer "+oauthToken}});
        if(!r.ok)throw new Error("sessão inválida");
        const user=await r.json();
        if(!await cgVerifyAccess(user,oauthToken)){
          cgClearSession();
          sessionStorage.setItem("cgLoginFeedback","Esta conta não tem acesso ao Contract Generator. O acesso é só para a equipe e corretores cadastrados pelo administrador.");
          location.reload();return;
        }
        window.__cgAuth={email:user.email||"",accessToken:oauthToken};
        cgPersistSession({accessToken:oauthToken,refreshToken:hashParams.get("refresh_token")||"",expiresIn:hashParams.get("expires_in"),expiresAt:hashParams.get("expires_at"),email:user.email||""});
        blocker.remove();document.body.style.overflow="";
        window.cgLoadOwnerNames?.({accessToken:oauthToken});
      }catch(e){
        if(await cgRestoreSession()){blocker.remove();document.body.style.overflow="";return}
        location.reload();
      }
    })();
    return;
  }
  function showLogin(){
  const overlay=document.createElement("div");
  overlay.id="cgLoginOverlay";
  overlay.className="bronca-login";
  overlay.style.cssText="position:fixed;inset:0;z-index:9999;overflow:auto";
  /* Login social: Google pronto atrás de GOOGLE_LOGIN_ATIVO (provider
     ainda desligado no Supabase); Apple só visual. E-mail segue pelo
     login do BancoImob (api/cg-login, com a mesma trava). */
  const LEGAL={privacidade:`<h2>Política de privacidade</h2><p>O Contract Generator é um sistema interno de trabalho do corretor André Bronca, usado só pela equipe autorizada. Esta página explica, de forma simples, como os dados são tratados, seguindo a LGPD.</p>
<h3>Quais dados ficam aqui</h3><p>Dados de proprietários e locatários necessários para gerar o contrato (nome, documentos, endereço e dados bancários quando informados), dados do imóvel e do período da locação.</p>
<h3>Para que servem</h3><p>Só para o trabalho de corretagem e locação por temporada: atender clientes e proprietários, organizar imóveis, datas, valores e contratos. Nada é vendido nem usado para publicidade de terceiros.</p>
<h3>Com quem são compartilhados</h3><p>Com os serviços que fazem o sistema funcionar: Supabase (banco de dados e login), Vercel (hospedagem) e, quando a equipe usa, WhatsApp e Clicksign para atendimento e assinatura. Cada um trata os dados só para prestar o serviço.</p>
<h3>Segurança e acesso</h3><p>O acesso é restrito à equipe, com login individual. Quem não é da equipe não entra nem vê dados de clientes.</p>
<h3>Seus direitos</h3><p>Você pode pedir para ver, corrigir ou apagar seus dados falando direto com o André pelo WhatsApp ou e-mail que você já usa para falar com ele. O pedido é atendido no prazo da LGPD.</p>
<p>Última atualização: 18/12/2026.</p>`,termos:`<h2>Termos de uso</h2><p>O Contract Generator é uma ferramenta interna de trabalho do corretor André Bronca. Ao entrar, você concorda com o seguinte:</p>
<h3>Uso só da equipe</h3><p>O acesso é pessoal e só para quem foi autorizado. Não compartilhe seu login nem os dados que você vê aqui.</p>
<h3>Dados de clientes e proprietários</h3><p>Use as informações só para o atendimento e a locação. Não copie, divulgue ou use para outro fim.</p>
<h3>Valores e disponibilidade</h3><p>Preços e datas exibidos são referência de trabalho e podem mudar. Reserva só vale depois de confirmada pelo corretor com o proprietário e, quando for o caso, com contrato assinado.</p>
<h3>Disponibilidade do sistema</h3><p>O sistema pode ficar fora do ar para manutenção ou por falha dos serviços de hospedagem, sem aviso prévio.</p>
<p>Última atualização: 18/12/2026.</p>`};
  overlay.innerHTML=`<div class="bronca-card">
    <div class="bronca-brand"><span class="mark" aria-hidden="true">≈</span><span><b>Contract Generator</b><small>LOCAÇÃO DE TEMPORADA</small></span></div>
    <p class="bronca-sub">Área privada da equipe. Entre com o mesmo acesso do BancoImob para ver e preencher contratos.</p>
    <button type="button" class="soc-btn soc-apple" data-oauth="Apple"><svg viewBox="0 0 384 512" aria-hidden="true"><path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>Continuar com Apple</button>
    <button type="button" class="soc-btn soc-google" data-oauth="Google"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.3 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>Continuar com Google</button>
    <button type="button" class="bronca-email-toggle" id="cgEmailToggle" aria-expanded="false">Continuar com e-mail</button>
    <div class="bronca-form-wrap" id="cgEmailWrap">
    <form id="cgLoginForm">
    <div class="field" style="margin-bottom:12px"><label for="cgLoginEmail">E-mail do BancoImob</label>
      <input id="cgLoginEmail" type="email" autocomplete="username" required></div>
    <div class="field" style="margin-bottom:16px"><label for="cgLoginPassword">Senha</label>
      <input id="cgLoginPassword" type="password" autocomplete="current-password" required></div>
    <button class="btn primary" type="submit" id="cgLoginBtn" style="width:100%;min-height:50px">Entrar</button>
    </form>
    </div>
    <p id="cgLoginError" class="bronca-feedback" aria-live="polite"></p>
    <p class="bronca-note">Acesso restrito à equipe autorizada.</p>
    <div class="bronca-legal"><button type="button" data-legal="privacidade">Política de privacidade</button><span aria-hidden="true">·</span><button type="button" data-legal="termos">Termos de uso</button></div>
  </div>`;
  overlay.querySelectorAll("[data-oauth]").forEach(b=>b.onclick=()=>{
    const err=document.getElementById("cgLoginError");
    if(b.dataset.oauth==="Apple"){
      err.textContent="Login com Apple ainda não está disponível — usa e-mail por enquanto.";
      err.className="bronca-feedback";return;
    }
    if(!GOOGLE_LOGIN_ATIVO){
      err.textContent="Login com Google ainda não ativado — usa e-mail por enquanto.";
      err.className="bronca-feedback";return;
    }
    /* OAuth via Supabase: volta pra esta página com a sessão no hash,
       validada e travada no retorno (cgVerifyAccess).
       prompt=select_account deixa escolher a conta Google. */
    err.textContent="Abrindo o Google…";err.className="bronca-feedback";
    try{
      const slug=new URLSearchParams(location.search).get("contrato");
      if(slug)sessionStorage.setItem("cgReturnContrato",slug);
    }catch(e2){}
    const redirectTo=location.origin+location.pathname;
    location.href=CG_SUPABASE_URL+"/auth/v1/authorize?provider=google"
      +"&redirect_to="+encodeURIComponent(redirectTo)
      +"&query_params="+encodeURIComponent(JSON.stringify({prompt:"select_account"}));
  });
  try{
    const fb=sessionStorage.getItem("cgLoginFeedback");
    if(fb){sessionStorage.removeItem("cgLoginFeedback");
      const err=document.getElementById("cgLoginError");
      err.textContent=fb;err.className="bronca-feedback error";}
  }catch(e){}
  overlay.querySelector("#cgEmailToggle").onclick=e=>{
    const w=overlay.querySelector("#cgEmailWrap"),open=w.classList.toggle("open");
    e.currentTarget.setAttribute("aria-expanded",String(open));
    if(open)setTimeout(()=>document.getElementById("cgLoginEmail")?.focus(),350);
  };
  overlay.querySelectorAll("[data-legal]").forEach(b=>b.onclick=()=>{
    const m=document.createElement("div");m.className="bronca-legal-modal";m.setAttribute("role","dialog");m.setAttribute("aria-modal","true");
    m.innerHTML='<div class="bronca-legal-panel">'+LEGAL[b.dataset.legal]+'<button type="button" class="bronca-legal-close">Fechar</button></div>';
    m.onclick=e=>{if(e.target===m||e.target.closest(".bronca-legal-close"))m.remove()};
    document.body.appendChild(m);
  });
  document.body.appendChild(overlay);
  document.body.style.overflow="hidden";
  try{const saved=localStorage.getItem("cgLoginEmail");if(saved)$("cgLoginEmail").value=saved}catch(e){}
  $("cgLoginForm").addEventListener("submit",async e=>{
    e.preventDefault();
    const email=$("cgLoginEmail").value.trim(),password=$("cgLoginPassword").value;
    const btn=$("cgLoginBtn"),err=$("cgLoginError");
    btn.disabled=true;btn.textContent="Entrando…";err.textContent="";
    try{
      /* Login direto no Supabase (mesmo do BancoImob) para guardar a
       * sessão neste aparelho e não pedir senha de novo na próxima
       * abertura. A trava de acesso é a mesma; se a conferência aqui
       * não confirmar, o servidor do BI decide (api/cg-login). */
      let session=null;
      try{
        const r=await fetch(CG_SUPABASE_URL+"/auth/v1/token?grant_type=password",{
          method:"POST",
          headers:{apikey:CG_SUPABASE_KEY,"Content-Type":"application/json"},
          body:JSON.stringify({email,password})});
        const data=await r.json().catch(()=>({}));
        if(r.ok&&data.access_token&&data.user?.id)session=data;
        else if(r.status===400||r.status===401)throw new Error("E-mail ou senha não conferem. Use o mesmo login do BancoImob.");
      }catch(ex){
        if(ex.message&&ex.message.includes("não conferem"))throw ex;
        session=null;
      }
      if(session&&!await cgVerifyAccess(session.user,session.access_token)){
        const r=await fetch("https://bancoimob-bronca.vercel.app/api/cg-login",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({email,password})});
        const data=await r.json().catch(()=>({}));
        if(!r.ok){cgClearSession();throw new Error(data.error||"Não foi possível entrar.")}
      }
      if(session){
        window.__cgAuth={email:session.user.email||email,accessToken:session.access_token};
        cgPersistSession({accessToken:session.access_token,refreshToken:session.refresh_token,expiresIn:session.expires_in,email:session.user.email||email});
      }else{
        const r=await fetch("https://bancoimob-bronca.vercel.app/api/cg-login",{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({email,password})});
        const data=await r.json().catch(()=>({}));
        if(!r.ok)throw new Error(data.error||"Não foi possível entrar.");
        window.__cgAuth={email,password};
      }
      try{localStorage.setItem("cgLoginEmail",email)}catch(e2){}
      overlay.remove();document.body.style.overflow="";
      window.cgLoadOwnerNames?.(window.__cgAuth);
    }catch(ex){
      err.textContent=ex.message;err.className="bronca-feedback error";
      btn.disabled=false;btn.textContent="Entrar";
    }
  });
  }
  /* Já logado neste aparelho (sessão guardada): confere e abre direto,
   * inclusive a página do contrato pelo link. Sem sessão válida,
   * login uma vez aqui mesmo — o destino (?contrato=) não se perde e
   * a sessão passa a ficar guardada para as próximas aberturas. */
  if(cgReadSession()){
    const blocker=cgAccessBlocker();
    cgRestoreSession().then(ok=>{
      blocker.remove();document.body.style.overflow="";
      if(!ok)showLogin();
    });
  }else showLogin();
})();

/* ===== UI/UX CG (2026-12-18): movimento leve, sem tocar na lógica =====
 * Expandir a partir do toque, glide nas pílulas, elástico nas listas,
 * seções recolhíveis, pulso de confirmação, swipe nas parcelas/signatários.
 * Tudo interrompível (WAAPI cancelável) e respeitando reduced-motion. */
(function cgUx(){
  const reduced=matchMedia("(prefers-reduced-motion: reduce)").matches;
  const spring="cubic-bezier(.22,1.36,.36,1)",ease="cubic-bezier(.22,.9,.28,1)";
  let lastTap={x:innerWidth/2,y:120};

  /* Origem do toque: modal e formulário nascem de onde ele tocou. */
  document.addEventListener("pointerdown",e=>{
    lastTap={x:e.clientX,y:e.clientY};
    document.documentElement.style.setProperty("--cg-ox",e.clientX+"px");
    document.documentElement.style.setProperty("--cg-oy",e.clientY+"px");
  },{passive:true,capture:true});

  /* Ao abrir o contrato (cartão ou em branco), seções expandem do toque. */
  let wasStart=document.body.classList.contains("cg-start");
  new MutationObserver(()=>{
    const isStart=document.body.classList.contains("cg-start");
    if(wasStart&&!isStart&&!reduced){
      document.querySelectorAll("#contratoForm>.card,#contratoForm>.bottom").forEach((card,i)=>{
        const r=card.getBoundingClientRect();
        const ox=Math.min(100,Math.max(0,(lastTap.x-r.left)/Math.max(1,r.width)*100));
        card.getAnimations().forEach(a=>a.cancel());
        card.animate([
          {opacity:0,transform:"translateY(18px) scale(.965)",transformOrigin:ox+"% 0%"},
          {opacity:1,transform:"none",transformOrigin:ox+"% 0%"}
        ],{duration:520,delay:Math.min(i*55,330),easing:spring,fill:"backwards"});
      });
    }
    wasStart=isStart;
  }).observe(document.body,{attributes:true,attributeFilter:["class"]});

  /* Seções recolhíveis pelo título (interrompível: tocar de novo reverte). */
  document.querySelectorAll("#contratoForm>.card>.card-title").forEach(title=>{
    const card=title.parentElement,body=card.querySelector(".card-body");
    if(!body)return;
    title.classList.add("cg-collapsible");
    title.setAttribute("role","button");title.setAttribute("tabindex","0");
    title.setAttribute("aria-expanded","true");
    title.title="Toque para recolher ou abrir esta seção";
    const chev=document.createElement("span");
    chev.className="cg-chevron";chev.setAttribute("aria-hidden","true");chev.textContent="⌄";
    title.appendChild(chev);
    let anim=null;
    const toggle=()=>{
      const collapsed=card.classList.toggle("cg-collapsed");
      title.setAttribute("aria-expanded",String(!collapsed));
      if(reduced){body.style.display=collapsed?"none":"";return}
      if(anim)anim.cancel();
      body.style.display="";
      const h=body.scrollHeight;
      anim=body.animate(
        collapsed?[{height:h+"px",opacity:1},{height:"0px",opacity:0}]
                 :[{height:"0px",opacity:0},{height:h+"px",opacity:1}],
        {duration:380,easing:spring});
      anim.onfinish=()=>{body.style.display=collapsed?"none":"";anim=null};
      anim.oncancel=()=>{anim=null};
    };
    title.addEventListener("click",e=>{if(!e.target.closest("button,a,input,select"))toggle()});
    title.addEventListener("keydown",e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();toggle()}
    });
    /* Navegar pela barra de seções abre a seção se estiver recolhida. */
    document.querySelector('.section-nav a[href="#'+card.id+'"]')
      ?.addEventListener("click",()=>{if(card.classList.contains("cg-collapsed"))toggle()});
  });

  /* Glide nas pílulas (PF/PJ, canal de assinatura) — segue a ativa. */
  function glideRow(row){
    if(!row||row.dataset.cgGlide)return;row.dataset.cgGlide="1";
    const glide=document.createElement("span");
    glide.className="cg-pill-glide";glide.setAttribute("aria-hidden","true");
    row.prepend(glide);row.classList.add("cg-glide");
    const move=()=>{
      const active=row.querySelector(".pill.active");
      if(!active){glide.style.opacity="0";return}
      glide.style.opacity="1";
      glide.style.width=active.offsetWidth+"px";
      glide.style.transform="translateX("+active.offsetLeft+"px)";
    };
    row._cgMove=move;
    row.addEventListener("click",()=>requestAnimationFrame(move));
    new MutationObserver(move).observe(row,{subtree:true,attributes:true,attributeFilter:["class"]});
    addEventListener("resize",move);
    requestAnimationFrame(move);setTimeout(move,350);
  }
  const scanPills=()=>document.querySelectorAll(".toggle-row").forEach(glideRow);
  scanPills();
  new MutationObserver(scanPills).observe(document.body,{childList:true,subtree:true});

  /* Elástico: motor novo no fim do arquivo (cgElastico). */

  /* Seção atual destacada na barra (indicador acompanha a rolagem). */
  const navLinks=[...document.querySelectorAll(".section-nav a")];
  if(navLinks.length&&"IntersectionObserver"in window){
    const byId=new Map(navLinks.map(a=>[a.getAttribute("href").slice(1),a]));
    const spy=new IntersectionObserver(entries=>{
      entries.forEach(en=>{
        if(!en.isIntersecting)return;
        navLinks.forEach(a=>{const cur=a===byId.get(en.target.id);a.classList.toggle("cg-current",cur);if(cur)a.setAttribute("aria-current","true");else a.removeAttribute("aria-current")});
        const link=byId.get(en.target.id),nav=link?.closest(".section-nav");
        if(link&&nav)nav.scrollTo({left:link.offsetLeft-nav.clientWidth/2+link.offsetWidth/2,behavior:reduced?"auto":"smooth"});
      });
    },{rootMargin:"-18% 0px -68% 0px"});
    byId.forEach((a,id)=>{const sec=document.getElementById(id);if(sec)spy.observe(sec)});
  }

  /* Pulsar para confirmar nas ações principais. */
  document.addEventListener("click",e=>{
    const btn=e.target.closest(".btn.primary,#btnAddInstallment,#btnAddSigner,#btnSaveEditedText,.cg-owner-btn");
    if(!btn||reduced)return;
    btn.classList.remove("cg-pulse");void btn.offsetWidth;btn.classList.add("cg-pulse");
    setTimeout(()=>btn.classList.remove("cg-pulse"),1200);
  });

  /* Ícone do tema desfoca antes de virar outro. */
  document.addEventListener("click",e=>{
    const t=e.target.closest(".theme-toggle");
    if(!t||reduced)return;
    t.classList.add("cg-morph");
    setTimeout(()=>t.classList.remove("cg-morph"),190);
  },true);

  /* Swipe horizontal em parcela/signatário revela o Remover;
   * vertical rola a página sempre (touch-action:pan-y no CSS). */
  document.addEventListener("pointerdown",e=>{
    const row=e.target.closest(".installment,.signer-extra");
    if(!row||e.target.closest("input,select,textarea,button"))return;
    const x0=e.clientX,y0=e.clientY;let dx=0,locked=false;
    const move=ev=>{
      dx=ev.clientX-x0;const dy=ev.clientY-y0;
      if(!locked&&Math.abs(dx)>14&&Math.abs(dx)>Math.abs(dy)*1.6)locked=true;
      if(!locked)return;
      const pull=Math.max(-84,Math.min(0,dx*.55));
      row.style.transform="translateX("+pull+"px)";
      row.classList.toggle("cg-swiped",pull<-34);
    };
    const up=()=>{
      removeEventListener("pointermove",move);removeEventListener("pointerup",up);
      const from=row.style.transform;row.style.transform="";
      if(from&&!reduced)row.animate([{transform:from},{transform:"none"}],{duration:420,easing:spring});
      if(!row.classList.contains("cg-swiped"))return;
      setTimeout(()=>row.classList.remove("cg-swiped"),1600);
    };
    addEventListener("pointermove",move,{passive:true});
    addEventListener("pointerup",up,{passive:true});
  });
})();

/* ===== Elástico abençoado + melhorias (2026-12-18) =====
 * Overscroll tipo iOS de verdade: resistência progressiva (quanto mais
 * puxa, menos anda), spring suave na volta com um respiro de overshoot,
 * interrompível (segurar no meio da volta retoma de onde está).
 * Onde: slider de proprietários e barra de seções (horizontal, nas duas
 * pontas), página do formulário (vertical), modais com rolagem
 * (salvar locador, termos/privacidade, login, configurações, gaveta).
 * A prévia do contrato é um iframe de PDF: o dedo dentro dele rola o
 * próprio PDF (nativo); ao redor dele a página continua elástica.
 * Rolagem normal não é tocada: só chamamos preventDefault quando já
 * passou da ponta (senão, na volta, o navegador rolaria junto e daria
 * o dobro da velocidade). Por isso o touchmove dos contêineres não é
 * passive; touchstart é. Só transform, via rAF, will-change só durante
 * o gesto. prefers-reduced-motion: sem elástico. */

/*CG_ELASTIC_MATH_START*/
const CG_ELASTIC_MATH=(()=>{
  /* Resistência progressiva: derivada cai exponencialmente.
     Puxar 50px rende ~35px de tela; 120px rende ~62px; teto macio. */
  function resist(raw,maxPull){
    if(!raw)return 0;
    const a=Math.abs(raw);
    return Math.sign(raw)*maxPull*(1-Math.exp(-a/(maxPull*1.15)));
  }
  function inverseResist(visual,maxPull){
    if(!visual)return 0;
    const ratio=Math.min(.985,Math.abs(visual)/maxPull);
    return Math.sign(visual)*(-maxPull*1.15*Math.log(1-ratio));
  }
  /* Um passo do gesto. state={raw,scroll,maxScroll,manual}
     raw = quanto já passou da ponta (px de dedo, com sinal);
     manual = nós estamos rolando na mão (depois de voltar do elástico,
     o navegador não retoma a rolagem sozinho neste toque).
     Devolve novo estado + se devemos segurar o gesto (preventDefault). */
  function pullStep(state,delta){
    let {raw,scroll,maxScroll,manual}=state;
    const clampScroll=v=>Math.max(0,Math.min(maxScroll,v));
    function scrollStep(d){
      const desired=-d;
      const next=clampScroll(scroll+desired);
      const actual=next-scroll;
      scroll=next;
      const leftover=-(desired-actual);
      if(leftover)raw=leftover;
      return true;
    }
    let prevent=false;
    if(raw!==0){
      const nextRaw=raw+delta;
      if((raw>0&&nextRaw<=0)||(raw<0&&nextRaw>=0)){
        raw=0;manual=true;
        prevent=scrollStep(nextRaw);
      }else{raw=nextRaw;prevent=true}
    }else if(manual){
      prevent=scrollStep(delta);
    }else if((scroll<=0&&delta>0)||(scroll>=maxScroll-.5&&delta<0)){
      raw=delta;prevent=true;
    }
    return {raw,scroll,maxScroll,manual,prevent};
  }
  /* Spring da volta: amortecimento um tiquinho abaixo do crítico
     (zeta ~0.69) — passa uns px do zero e assenta, sem quicar. */
  function springStep(state,dtMs){
    const k=180,c=18.5;
    let {x,v}=state;
    const steps=4,dt=Math.min(32,Math.max(1,dtMs))/1000/steps;
    for(let i=0;i<steps;i++){
      const a=-k*x-c*v;
      v+=a*dt;x+=v*dt;
    }
    return {x,v,done:Math.abs(x)<.4&&Math.abs(v)<14};
  }
  return {resist,inverseResist,pullStep,springStep};
})();
/*CG_ELASTIC_MATH_END*/

(function cgElastico(){
  const reducedMq=matchMedia("(prefers-reduced-motion: reduce)");
  const haptic=pattern=>{try{if(navigator.vibrate)navigator.vibrate(pattern)}catch(e){}};
  window.cgHaptic=haptic;

  /* ---------- Toast com Desfazer (parcela / signatário) ---------- */
  let toastEl=null,toastTimer=null,toastUndo=null;
  function hideToast(){
    if(toastEl){toastEl.classList.remove("show");const el=toastEl;setTimeout(()=>el.remove(),240)}
    toastEl=null;toastUndo=null;clearTimeout(toastTimer);
  }
  window.cgHideUndo=hideToast;
  window.cgShowUndo=(message,onUndo)=>{
    hideToast();
    const el=document.createElement("div");
    el.className="cg-toast";el.setAttribute("role","status");el.setAttribute("aria-live","polite");
    const text=document.createElement("span");text.textContent=message;
    const btn=document.createElement("button");btn.type="button";btn.textContent="Desfazer";
    btn.onclick=()=>{const fn=toastUndo;hideToast();if(fn)fn();haptic(10)};
    el.append(text,btn);document.body.appendChild(el);
    toastEl=el;toastUndo=onUndo;
    requestAnimationFrame(()=>el.classList.add("show"));
    toastTimer=setTimeout(hideToast,6500);
  };
  document.addEventListener("keydown",e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&toastUndo&&
       !e.target.closest("input,textarea,select,[contenteditable='true']")){
      e.preventDefault();const fn=toastUndo;hideToast();fn();
    }
  });

  /* ---------- Motor elástico ---------- */
  let spring=null;      /* {apply,clear,x,v,raf,target} */
  let momentum=null;    /* {raf} */
  let suppressClickUntil=0;
  document.addEventListener("click",e=>{
    if(Date.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();suppressClickUntil=0}
  },true);

  function cancelSpring(clearIt){
    if(!spring)return null;
    cancelAnimationFrame(spring.raf);
    const s=spring;spring=null;
    if(clearIt)s.clear();
    return s;
  }
  function cancelMomentum(){
    if(momentum){cancelAnimationFrame(momentum.raf);momentum=null}
  }
  function startSpring(apply,clear,x,v,target){
    cancelSpring(true);
    const s={apply,clear,x,v,target,raf:0,last:performance.now()};
    spring=s;
    const frame=now=>{
      if(spring!==s)return;
      const next=CG_ELASTIC_MATH.springStep(s,now-s.last);
      s.last=now;s.x=next.x;s.v=next.v;
      if(next.done){spring=null;clear();return}
      apply(s.x);
      s.raf=requestAnimationFrame(frame);
    };
    s.raf=requestAnimationFrame(frame);
  }

  function resolveScroller(target){
    if(!target||!target.closest)return null;
    if(target.closest("input,select,textarea,iframe,[contenteditable='true']"))return null;
    const overlay=target.closest(".cg-overlay");
    if(overlay)return {el:overlay,axis:"y",target:overlay.querySelector(".cg-modal")||overlay,maxPull:96,modal:true};
    const legal=target.closest(".bronca-legal-modal");
    if(legal){const panel=legal.querySelector(".bronca-legal-panel");
      return {el:panel,axis:"y",target:panel,maxPull:96,modal:true}}
    const login=target.closest("#cgLoginOverlay");
    if(login)return {el:login,axis:"y",target:login.querySelector(".bronca-card")||login,maxPull:80,modal:true};
    const settings=target.closest("#unifiedSettingsPage");
    if(settings)return {el:settings,axis:"y",target:settings.querySelector(".usp-inner")||settings,maxPull:96,modal:true};
    const drawer=target.closest("#unifiedSettingsDrawer");
    if(drawer&&drawer.classList.contains("open"))
      return {el:drawer,axis:"y",target:drawer,maxPull:80,modal:true};
    const owners=target.closest(".owner-cards");
    if(owners)return {el:owners,axis:"x",target:owners,maxPull:84};
    const nav=target.closest(".section-nav");
    if(nav)return {el:nav,axis:"x",target:nav,varPull:true,maxPull:72};
    if(document.body.style.overflow==="hidden")return null;
    const main=document.querySelector("main.app");
    if(main&&main.contains(target))
      return {el:document.scrollingElement||document.documentElement,axis:"y",target:main,maxPull:104,page:true};
    return null;
  }
  function pageConfig(){
    const main=document.querySelector("main.app");
    if(!main||document.body.style.overflow==="hidden")return null;
    return {el:document.scrollingElement||document.documentElement,axis:"y",target:main,maxPull:104,page:true};
  }
  function metrics(cfg){
    if(cfg.axis==="x")return {scroll:cfg.el.scrollLeft,max:Math.max(0,cfg.el.scrollWidth-cfg.el.clientWidth)};
    const max=cfg.page?Math.max(0,cfg.el.scrollHeight-innerHeight)
                      :Math.max(0,cfg.el.scrollHeight-cfg.el.clientHeight);
    return {scroll:cfg.el.scrollTop,max};
  }
  function setScroll(cfg,value){
    if(cfg.axis==="x")cfg.el.scrollLeft=value;else cfg.el.scrollTop=value;
  }

  function attachElastic(root){
    if(!root||root.dataset.cgElastic)return;
    root.dataset.cgElastic="1";
    let g=null; /* gesto atual */

    root.addEventListener("touchstart",e=>{
      if(reducedMq.matches||e.touches.length!==1){g=null;return}
      cancelMomentum();
      const cfg=resolveScroller(e.target);
      if(!cfg){g=null;return}
      /* Interromper a volta: segurar no meio retoma da posição atual. */
      let startRaw=0;
      if(spring&&spring.target===cfg.target){
        const s=cancelSpring(false);
        startRaw=CG_ELASTIC_MATH.inverseResist(s.x,cfg.maxPull);
      }else cancelSpring(true);
      const t=e.touches[0],m=metrics(cfg);
      g={cfg,startX:t.clientX,startY:t.clientY,lastX:t.clientX,lastY:t.clientY,
         lastT:performance.now(),axisLocked:false,dead:false,
         state:{raw:startRaw,scroll:m.scroll,maxScroll:m.max,manual:false},
         visual:CG_ELASTIC_MATH.resist(startRaw,cfg.maxPull),
         maxVisual:Math.abs(CG_ELASTIC_MATH.resist(startRaw,cfg.maxPull)),
         velocity:0,raf:0,pending:null,hapticEdge:false};
      if(startRaw)applyVisual(g,g.visual);
    },{passive:true});

    function applyVisual(gesture,visual){
      const {cfg}=gesture;
      cfg.target.classList.add("cg-elastic-active");
      if(cfg.varPull){
        cfg.target.style.setProperty("--cg-pull-x",visual.toFixed(1)+"px");
      }else{
        cfg.target.style.transform=cfg.axis==="x"
          ?"translate3d("+visual.toFixed(1)+"px,0,0)"
          :"translate3d(0,"+visual.toFixed(1)+"px,0)";
      }
    }
    function clearVisual(cfg){
      cfg.target.classList.remove("cg-elastic-active");
      if(cfg.varPull)cfg.target.style.removeProperty("--cg-pull-x");
      else cfg.target.style.transform="";
    }
    function scheduleApply(gesture,visual){
      gesture.pending=visual;
      if(gesture.raf)return;
      gesture.raf=requestAnimationFrame(()=>{
        gesture.raf=0;
        if(gesture.pending!==null)applyVisual(gesture,gesture.pending);
        gesture.pending=null;
      });
    }

    root.addEventListener("touchmove",e=>{
      if(!g||g.dead||e.touches.length!==1)return;
      const t=e.touches[0];
      const dxTotal=t.clientX-g.startX,dyTotal=t.clientY-g.startY;
      if(!g.axisLocked){
        if(Math.max(Math.abs(dxTotal),Math.abs(dyTotal))<7)return;
        const horizontal=Math.abs(dxTotal)>Math.abs(dyTotal)*1.15;
        const vertical=Math.abs(dyTotal)>Math.abs(dxTotal)*1.15;
        if(g.cfg.axis==="x"&&vertical){
          /* Dedo foi pra cima/baixo numa lista horizontal: quem rola
             (e estica) é a página. */
          const page=pageConfig();
          if(!page){g.dead=true;return}
          clearVisual(g.cfg);g.cfg=page;
          const m=metrics(page);
          g.state={raw:0,scroll:m.scroll,maxScroll:m.max,manual:false};
          g.axisLocked=true;
        }else if(g.cfg.axis==="y"&&horizontal){g.dead=true;return}
        else if(horizontal||vertical)g.axisLocked=true;
        else return;
        g.lastX=t.clientX;g.lastY=t.clientY;g.lastT=performance.now();
        return;
      }
      const now=performance.now(),dt=Math.max(1,now-g.lastT);
      const delta=g.cfg.axis==="x"?t.clientX-g.lastX:t.clientY-g.lastY;
      g.lastX=t.clientX;g.lastY=t.clientY;g.lastT=now;
      if(!delta)return;
      g.velocity=g.velocity*.65+(delta/dt)*.35;
      /* Rolagem nativa em andamento: sincroniza a posição real antes
         de decidir se já bateu na ponta. */
      if(!g.state.manual&&g.state.raw===0){
        const m=metrics(g.cfg);
        g.state.scroll=m.scroll;g.state.maxScroll=m.max;
      }
      const next=CG_ELASTIC_MATH.pullStep(g.state,delta);
      g.state=next;
      if(next.prevent){
        e.preventDefault();
        if(next.manual||next.raw!==0)setScroll(g.cfg,next.scroll);
      }
      g.visual=CG_ELASTIC_MATH.resist(next.raw,g.cfg.maxPull);
      g.maxVisual=Math.max(g.maxVisual,Math.abs(g.visual));
      if(Math.abs(g.visual)>36&&!g.hapticEdge){g.hapticEdge=true;haptic(6)}
      if(next.raw!==0||g.visual!==0)scheduleApply(g,g.visual);
      else if(g.pending!==null||g.cfg.target.classList.contains("cg-elastic-active")){
        scheduleApply(g,0);
      }
    },{passive:false});

    function release(cancelled){
      if(!g)return;
      const gesture=g;g=null;
      if(gesture.raf)cancelAnimationFrame(gesture.raf);
      const {cfg,state}=gesture;
      if(gesture.maxVisual>14)suppressClickUntil=Date.now()+420;
      if(reducedMq.matches){clearVisual(cfg);return}
      if(state.raw!==0||gesture.visual!==0){
        const x=CG_ELASTIC_MATH.resist(state.raw,cfg.maxPull);
        const v=cancelled?0:Math.max(-900,Math.min(900,gesture.velocity*1000*.42));
        startSpring(val=>applyVisual(gesture,val),()=>clearVisual(cfg),x,v,cfg.target);
        return;
      }
      clearVisual(cfg);
      /* Voltou do elástico e soltou com embalo: continua rolando e,
         se bater na outra ponta com força, estica um pouquinho. */
      if(!cancelled&&state.manual&&Math.abs(gesture.velocity)>.32){
        let scrollV=-gesture.velocity,last=performance.now();
        const m={raf:0};momentum=m;
        const frame=now=>{
          if(momentum!==m)return;
          const dt=Math.min(32,now-last);last=now;
          scrollV*=Math.exp(-dt/300);
          const cur=metrics(cfg);
          const wanted=cur.scroll+scrollV*dt;
          const clamped=Math.max(0,Math.min(cur.max,wanted));
          setScroll(cfg,clamped);
          if(clamped!==wanted&&Math.abs(scrollV)>.25){
            momentum=null;
            const pull=-Math.sign(scrollV)*Math.min(34,Math.abs(scrollV)*16);
            startSpring(val=>applyVisual(gesture,val),()=>clearVisual(cfg),pull,0,cfg.target);
            return;
          }
          if(Math.abs(scrollV)<.02){momentum=null;return}
          m.raf=requestAnimationFrame(frame);
        };
        m.raf=requestAnimationFrame(frame);
      }
    }
    root.addEventListener("touchend",()=>release(false),{passive:true});
    root.addEventListener("touchcancel",()=>release(true),{passive:true});
  }

  const main=document.querySelector("main.app");
  if(main)attachElastic(main);
  const attachModals=()=>{
    document.querySelectorAll(".cg-overlay,.bronca-legal-modal,#cgLoginOverlay,#unifiedSettingsPage,#unifiedSettingsDrawer")
      .forEach(attachElastic);
  };
  attachModals();
  new MutationObserver(attachModals).observe(document.body,{childList:true,subtree:false});
  reducedMq.addEventListener?.("change",()=>{if(reducedMq.matches){cancelSpring(true);cancelMomentum()}});

  /* ---------- Busca de proprietário: limpar rápido ---------- */
  const search=$("ownerSearch");
  if(search&&!search.closest(".owner-search-wrap")){
    const wrap=document.createElement("div");wrap.className="owner-search-wrap";
    search.parentNode.insertBefore(wrap,search);wrap.appendChild(search);
    const clear=document.createElement("button");
    clear.type="button";clear.className="owner-search-clear";
    clear.setAttribute("aria-label","Limpar busca");clear.textContent="×";clear.hidden=true;
    wrap.appendChild(clear);
    const sync=()=>{clear.hidden=!search.value};
    search.addEventListener("input",sync);sync();
    clear.onclick=()=>{
      search.value="";sync();
      search.dispatchEvent(new Event("input",{bubbles:true}));
      search.focus();haptic(8);
    };
    search.addEventListener("keydown",e=>{
      if(e.key==="Enter"){
        e.preventDefault();
        document.querySelector("#ownerCards [data-owner-card]")?.focus();
      }
      if(e.key==="Escape"&&search.value){e.preventDefault();clear.onclick()}
    });
  }

  /* ---------- Teclado certo + Enter avança o campo ---------- */
  function enhanceFields(scope){
    const scopeEl=scope||document;
    const found=scopeEl.querySelectorAll?[...scopeEl.querySelectorAll("input,select,textarea")]:[];
    if(scopeEl.matches?.("input,select,textarea"))found.unshift(scopeEl);
    found.forEach(el=>{
      if(el.dataset.cgEnhanced)return;el.dataset.cgEnhanced="1";
      const id=el.id||"";
      if(el.classList.contains("cpf")||el.classList.contains("cep")||id==="ownerCnpj"||el.hasAttribute("data-extra-cpf"))
        el.inputMode="numeric";
      if(el.classList.contains("cep"))el.autocomplete="postal-code";
      if(/Pct$/.test(id))el.inputMode="decimal";
      if(id==="capacity")el.inputMode="numeric";
      if(/Uf$/.test(id)){el.autocomplete="address-level1";el.autocapitalize="characters"}
      if(/City$/.test(id))el.autocomplete="address-level2";
      if(/Street$/.test(id))el.autocomplete="address-line1";
      if(/Bairro$/.test(id))el.autocomplete="address-level3";
      if(/Name$/.test(id)||el.hasAttribute("data-extra-name")){
        el.autocomplete="name";el.autocapitalize="words";
      }
      if(/Agency$|Account$|Pix$/.test(id)){el.autocomplete="off";el.spellcheck=false}
      if(el.closest("#contratoForm")&&el.tagName==="INPUT"&&
         !["date","time","checkbox","radio","file","hidden"].includes(el.type))
        el.enterKeyHint="next";
    });
  }
  enhanceFields(document);
  new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(n=>{
    if(n.nodeType===1)enhanceFields(n);
  }))).observe(document.body,{childList:true,subtree:true});

  document.querySelector("#contratoForm")?.addEventListener("keydown",e=>{
    if(e.key!=="Enter")return;
    const el=e.target;
    if(!el.matches("input")||["date","time","checkbox","radio","file","hidden"].includes(el.type))return;
    e.preventDefault();
    const fields=[...document.querySelectorAll("#contratoForm input,#contratoForm select,#contratoForm textarea")]
      .filter(f=>!f.disabled&&!f.readOnly&&f.type!=="hidden"&&f.offsetParent!==null);
    const next=fields[fields.indexOf(el)+1];
    if(next){
      next.focus({preventScroll:true});
      next.scrollIntoView({block:"center",behavior:reducedMq.matches?"auto":"smooth"});
      if(next.select&&next.type==="text")setTimeout(()=>next.select(),60);
    }else el.blur();
  });

  /* ---------- Gerar/enviar: trava de duplo clique + estado real ---------- */
  let lastGenerateBtn=null,lastGenerateAt=0;
  document.addEventListener("click",e=>{
    const btn=e.target.closest("#btnGerarTop,#btnGerarBottom,#btnGerarDocx,#btnGerarDocxTop");
    if(btn){lastGenerateBtn=btn;lastGenerateAt=Date.now()}
    const busyBtn=e.target.closest("#btnFinalPreview,#btnSendClicksign,#btnDraftClicksign,#btnEditText");
    if(busyBtn){
      haptic(10);
      setTimeout(()=>{
        if(!busyBtn.disabled)return;
        busyBtn.classList.add("cg-busy");busyBtn.setAttribute("aria-busy","true");
        const poll=setInterval(()=>{
          if(!busyBtn.disabled){
            clearInterval(poll);busyBtn.classList.remove("cg-busy");
            busyBtn.removeAttribute("aria-busy");
          }
        },220);
      },30);
    }
  },true);
  const generateBtns=()=>[...document.querySelectorAll("#btnGerarTop,#btnGerarBottom,#btnGerarDocx,#btnGerarDocxTop")];
  document.addEventListener("cg-generate-start",()=>{
    generateBtns().forEach(b=>{
      b.disabled=true;b.setAttribute("aria-busy","true");
      if(b===lastGenerateBtn&&Date.now()-lastGenerateAt<2500){
        b.dataset.cgLabel=b.textContent;b.textContent="Gerando…";b.classList.add("cg-busy");
      }
    });
  });
  document.addEventListener("cg-generate-end",()=>{
    generateBtns().forEach(b=>{
      b.disabled=false;b.removeAttribute("aria-busy");b.classList.remove("cg-busy");
      if(b.dataset.cgLabel){b.textContent=b.dataset.cgLabel;delete b.dataset.cgLabel}
    });
    haptic(12);
  });
  const clicksignResult=$("clicksignResult");
  if(clicksignResult){
    new MutationObserver(()=>{
      const text=clicksignResult.textContent||"";
      if(/Enviado para assinatura/.test(text))haptic([14,50,14]);
      else if(/Não foi possível enviar/.test(text))haptic(28);
    }).observe(clicksignResult,{childList:true,subtree:true});
  }

  /* ---------- Rascunho: confirma que salvou neste aparelho ---------- */
  let draftNoteTimer=null;
  document.querySelector("#contratoForm")?.addEventListener("input",()=>{
    clearTimeout(draftNoteTimer);
    draftNoteTimer=setTimeout(()=>{
      const note=$("draftNote");if(!note)return;
      const hasContent=[...document.querySelectorAll("#contratoForm input,#contratoForm select")]
        .some(el=>String(el.value||"").trim());
      if(hasContent)note.textContent="Rascunho salvo neste aparelho às "+
        new Date().toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"})+".";
    },650);
  });

  /* ---------- Offline discreto ---------- */
  const offlinePill=document.createElement("div");
  offlinePill.className="cg-offline";offlinePill.setAttribute("role","status");
  offlinePill.textContent="Sem conexão — o rascunho fica neste aparelho; gerar e enviar podem falhar.";
  offlinePill.hidden=navigator.onLine;
  document.body.appendChild(offlinePill);
  addEventListener("offline",()=>{offlinePill.hidden=false});
  addEventListener("online",()=>{
    offlinePill.hidden=true;
    window.cgShowUndo("Conexão voltou ✓",null);
    const btn=document.querySelector(".cg-toast button");if(btn)btn.hidden=true;
  });
})();

/* ===== Calendário grande + guardião de modais focais =====
 * Intercepta todo input[type=date] (check-in/check-out viram período
 * com chips e faixa; data do contrato e parcelas são individuais) e
 * abre um calendário grande no lugar do seletor nativo. Grava com
 * input+change, então diárias, validações e rascunho seguem valendo.
 * O min do check-out não trava a escolha nova: o calendário ignora
 * min/max e a faixa é sempre normalizada (invertidas são trocadas).
 *
 * O guardião dá trava de rolagem (contador compartilhado com o
 * calendário, destrava sempre), foco que entra e volta, Esc só no
 * modal do topo e Tab preso dentro: salvar locador (.cg-overlay) e
 * Privacidade/Termos fecham no Esc; o login ganha foco inicial e Tab
 * preso, mas Esc/fora NÃO fecham; menu/configurações ganham foco e
 * Tab mantendo o Esc deles. */
(function () {
  "use strict";

  var lockCount = 0;
  function lockScroll() {
    lockCount += 1;
    document.body.style.overflow = "hidden";
  }
  function unlockScroll() {
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) document.body.style.overflow = "";
  }

  var calendarOpen = false;
  var suppressFocusUntil = 0;

  var MONTHS = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
  ];
  var DOW = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

  function pad(n) { return String(n).padStart(2, "0"); }
  function toISO(y, m, d) { return y + "-" + pad(m + 1) + "-" + pad(d); }
  function parseISO(v) {
    var match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
    if (!match) return null;
    return { y: Number(match[1]), m: Number(match[2]) - 1, d: Number(match[3]) };
  }
  function todayISO() {
    var t = new Date();
    return toISO(t.getFullYear(), t.getMonth(), t.getDate());
  }
  function fmtBR(v) {
    var p = parseISO(v);
    return p ? pad(p.d) + "/" + pad(p.m + 1) + "/" + p.y : "—";
  }
  function shiftISO(v, days) {
    var p = parseISO(v) || parseISO(todayISO());
    var dt = new Date(p.y, p.m, p.d + days);
    return toISO(dt.getFullYear(), dt.getMonth(), dt.getDate());
  }
  function writeValue(input, value) {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function labelOf(input) {
    if (input.id) {
      var lab = document.querySelector('label[for="' + input.id + '"]');
      if (lab && lab.textContent.trim()) return lab.textContent.trim();
    }
    var field = input.closest(".field");
    var inner = field && field.querySelector("label");
    if (inner && inner.textContent.trim()) return inner.textContent.trim();
    return input.getAttribute("aria-label") || "Data";
  }

  /* ---------- Calendário ---------- */
  var state = null;
  var backdrop = null;
  var panel = null;
  var els = {};
  var touchStart = null;

  function build() {
    backdrop = document.createElement("div");
    backdrop.className = "cg-date-backdrop";
    backdrop.innerHTML =
      '<div class="cg-date-panel" role="dialog" aria-modal="true" tabindex="-1">' +
      '<div class="cg-date-head"><strong class="cg-date-title"></strong>' +
      '<button type="button" class="cg-date-x" aria-label="Fechar calendário">×</button></div>' +
      '<div class="cg-date-chips" role="group" aria-label="Período">' +
      '<button type="button" class="cg-date-chip" data-end="start"><small>Check-in</small><span></span></button>' +
      '<span class="cg-date-arrow" aria-hidden="true">→</span>' +
      '<button type="button" class="cg-date-chip" data-end="end"><small>Check-out</small><span></span></button></div>' +
      '<div class="cg-date-nav">' +
      '<button type="button" class="cg-date-nav-btn" data-dir="-1" aria-label="Mês anterior">‹</button>' +
      '<strong class="cg-date-month"></strong>' +
      '<button type="button" class="cg-date-nav-btn" data-dir="1" aria-label="Próximo mês">›</button></div>' +
      '<div class="cg-date-dow" aria-hidden="true">' +
      DOW.map(function (d) { return "<span>" + d + "</span>"; }).join("") +
      "</div>" +
      '<div class="cg-date-grid"></div>' +
      '<div class="cg-date-actions">' +
      '<button type="button" class="cg-date-btn ghost" data-act="clear">Limpar</button>' +
      '<button type="button" class="cg-date-btn ghost" data-act="cancel">Cancelar</button>' +
      '<button type="button" class="cg-date-btn primary" data-act="save">Pronto</button>' +
      "</div></div>";
    panel = backdrop.querySelector(".cg-date-panel");
    els = {
      title: backdrop.querySelector(".cg-date-title"),
      chips: backdrop.querySelector(".cg-date-chips"),
      chipStart: backdrop.querySelector('[data-end="start"]'),
      chipEnd: backdrop.querySelector('[data-end="end"]'),
      month: backdrop.querySelector(".cg-date-month"),
      grid: backdrop.querySelector(".cg-date-grid"),
    };
    backdrop.addEventListener("click", function (e) {
      if (e.target === backdrop) close("cancel");
    });
    panel.addEventListener("click", function (e) {
      var day = e.target.closest(".cg-date-day");
      if (day) { pick(day.dataset.iso); return; }
      var chip = e.target.closest(".cg-date-chip");
      if (chip && state) { state.active = chip.dataset.end; render(); return; }
      var nav = e.target.closest(".cg-date-nav-btn");
      if (nav) { moveMonth(Number(nav.dataset.dir)); return; }
      if (e.target.closest(".cg-date-x")) { close("cancel"); return; }
      var act = e.target.closest("[data-act]");
      if (act) close(act.dataset.act);
    });
    panel.addEventListener("mousedown", function (e) {
      if (e.target.closest(".cg-date-day")) e.preventDefault();
    });
    panel.addEventListener("touchstart", function (e) {
      var t = e.touches[0];
      touchStart = { x: t.clientX, y: t.clientY };
    }, { passive: true });
    panel.addEventListener("touchend", function (e) {
      if (!touchStart) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - touchStart.x;
      var dy = t.clientY - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        moveMonth(dx < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  function render() {
    if (!state) return;
    els.title.textContent = state.title;
    panel.setAttribute("aria-label", state.title);
    els.chips.style.display = state.endInput ? "" : "none";
    if (state.endInput) {
      els.chipStart.classList.toggle("is-active", state.active === "start");
      els.chipEnd.classList.toggle("is-active", state.active === "end");
      els.chipStart.querySelector("span").textContent = fmtBR(state.selStart);
      els.chipEnd.querySelector("span").textContent = fmtBR(state.selEnd);
    }
    els.month.textContent = MONTHS[state.viewM] + " de " + state.viewY;
    var first = new Date(state.viewY, state.viewM, 1);
    var start = new Date(state.viewY, state.viewM, 1 - first.getDay());
    var today = todayISO();
    var html = "";
    for (var i = 0; i < 42; i += 1) {
      var dt = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var iso = toISO(dt.getFullYear(), dt.getMonth(), dt.getDate());
      var isStart = iso === state.selStart;
      var isEnd = !!state.endInput && iso === state.selEnd;
      var inRange = !!state.endInput && !!state.selStart && !!state.selEnd &&
        iso > state.selStart && iso < state.selEnd;
      var cls = "cg-date-day" +
        (dt.getMonth() === state.viewM ? "" : " is-out") +
        (iso === today ? " is-today" : "") +
        (isStart || isEnd ? " is-endpoint" : "") +
        (inRange ? " is-range" : "") +
        (iso === state.cursor ? " is-cursor" : "");
      html += '<button type="button" tabindex="-1" class="' + cls +
        '" data-iso="' + iso + '" aria-label="' + fmtBR(iso) +
        '" aria-pressed="' + (isStart || isEnd) + '"><span>' + dt.getDate() +
        "</span>" + (iso === today ? "<small>hoje</small>" : "") + "</button>";
    }
    els.grid.innerHTML = html;
  }

  function moveMonth(dir) {
    if (!state) return;
    var dt = new Date(state.viewY, state.viewM + dir, 1);
    state.viewY = dt.getFullYear();
    state.viewM = dt.getMonth();
    render();
  }

  function pick(day) {
    if (!state) return;
    var p = parseISO(day);
    state.cursor = day;
    state.viewY = p.y;
    state.viewM = p.m;
    if (!state.endInput) {
      state.selStart = day;
    } else if (state.active === "start") {
      if (state.selEnd && day === state.selEnd) {
        /* Mesmo dia recomeça a seleção. */
        state.selStart = day; state.selEnd = ""; state.active = "end";
      } else if (state.selEnd && day > state.selEnd) {
        /* Pontas invertidas são trocadas. */
        state.selStart = state.selEnd; state.selEnd = day; state.active = "end";
      } else {
        state.selStart = day;
        state.active = state.selEnd ? "start" : "end";
      }
    } else if (state.selStart && day === state.selStart) {
      state.selStart = day; state.selEnd = ""; state.active = "end";
    } else if (state.selStart && day < state.selStart) {
      state.selEnd = state.selStart; state.selStart = day; state.active = "end";
    } else {
      state.selEnd = day;
      state.active = state.selStart ? "end" : "start";
    }
    render();
  }

  function open(input) {
    if (calendarOpen || input.disabled || input.readOnly) return;
    var checkin = document.getElementById("checkin");
    var checkout = document.getElementById("checkout");
    var pair = (input === checkin || input === checkout) && checkin && checkout;
    var startInput = pair ? checkin : input;
    var endInput = pair ? checkout : null;
    var anchor = parseISO(input.value) || parseISO(startInput.value) ||
      (endInput ? parseISO(endInput.value) : null) || parseISO(todayISO());
    if (!backdrop) build();
    state = {
      origin: input,
      startInput: startInput,
      endInput: endInput,
      active: pair && input === checkout ? "end" : "start",
      selStart: startInput.value || "",
      selEnd: endInput ? endInput.value || "" : "",
      viewY: anchor.y,
      viewM: anchor.m,
      cursor: input.value || todayISO(),
      title: pair ? "Período" : labelOf(input),
    };
    calendarOpen = true;
    lockScroll();
    render();
    document.body.appendChild(backdrop);
    panel.focus({ preventScroll: true });
  }

  function close(mode) {
    if (!state) return;
    var current = state;
    state = null;
    if (mode === "save" || mode === "clear") {
      var startValue = mode === "save" ? current.selStart : "";
      var endValue = mode === "save" ? current.selEnd : "";
      /* Check-out primeiro: o min dele não trava a escolha nova. */
      if (current.endInput) writeValue(current.endInput, endValue);
      writeValue(current.startInput, startValue);
    }
    calendarOpen = false;
    unlockScroll();
    if (backdrop && backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    suppressFocusUntil = Date.now() + 500;
    if (current.origin.isConnected) {
      current.origin.focus({ preventScroll: true });
    }
  }

  function dateInputOf(e) {
    var t = e.target;
    var input = t && t.closest ? t.closest('input[type="date"]') : null;
    return input && !input.disabled && !input.readOnly ? input : null;
  }

  document.addEventListener("mousedown", function (e) {
    if (dateInputOf(e)) e.preventDefault();
  }, true);
  document.addEventListener("click", function (e) {
    var input = dateInputOf(e);
    if (!input) return;
    e.preventDefault();
    e.stopPropagation();
    open(input);
  }, true);
  document.addEventListener("focusin", function (e) {
    var input = dateInputOf(e);
    if (!input || Date.now() < suppressFocusUntil) return;
    open(input);
  }, true);

  var FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),' +
    'select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
  function focusablesIn(root) {
    return Array.from(root.querySelectorAll(FOCUSABLE)).filter(function (el) {
      if (el.getClientRects().length === 0) return false;
      if (el.checkVisibility) {
        return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      }
      return true;
    });
  }
  function trapTab(e, root) {
    var focusables = focusablesIn(root);
    if (!focusables.length) {
      e.preventDefault();
      root.focus({ preventScroll: true });
      return;
    }
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    var current = document.activeElement;
    if (e.shiftKey && (current === first || !root.contains(current))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (current === last || !root.contains(current))) {
      e.preventDefault();
      first.focus();
    }
  }

  document.addEventListener("keydown", function (e) {
    if (state) {
      if (e.key === "Escape") {
        /* Só o calendário fecha; nada embaixo recebe o Esc. */
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        close("cancel");
        return;
      }
      if (e.key === "Tab") { trapTab(e, panel); return; }
      var move = function (days) {
        e.preventDefault();
        state.cursor = shiftISO(state.cursor, days);
        var p = parseISO(state.cursor);
        state.viewY = p.y;
        state.viewM = p.m;
        render();
      };
      if (e.key === "ArrowLeft") move(-1);
      else if (e.key === "ArrowRight") move(1);
      else if (e.key === "ArrowUp") move(-7);
      else if (e.key === "ArrowDown") move(7);
      else if (e.key === "PageUp") { e.preventDefault(); moveMonth(-1); }
      else if (e.key === "PageDown") { e.preventDefault(); moveMonth(1); }
      else if ((e.key === "Enter" || e.key === " ") &&
        !(e.target.closest && e.target.closest("button"))) {
        e.preventDefault();
        pick(state.cursor);
      }
      return;
    }
    var input = dateInputOf(e);
    if (input && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      open(input);
    }
  }, true);

  /* ---------- Guardião de modais ---------- */
  var tracked = new Map();

  function rootsNow() {
    var list = [];
    document.querySelectorAll(".cg-overlay").forEach(function (root) {
      list.push({
        root: root,
        panel: root.querySelector(".cg-modal") || root,
        esc: function () { root.click(); },
      });
    });
    document.querySelectorAll(".bronca-legal-modal").forEach(function (root) {
      list.push({
        root: root,
        panel: root.querySelector(".bronca-legal-panel") || root,
        esc: function () {
          var btn = root.querySelector(".bronca-legal-close");
          if (btn) btn.click(); else root.remove();
        },
      });
    });
    var login = document.getElementById("cgLoginOverlay");
    if (login) {
      list.push({
        root: login,
        panel: login.querySelector(".bronca-card") || login,
        esc: null, /* Login não fecha no Esc nem fora. */
      });
    }
    var drawer = document.getElementById("unifiedSettingsDrawer");
    if (drawer && drawer.classList.contains("open")) {
      list.push({ root: drawer, panel: drawer, esc: null });
    }
    var settings = document.getElementById("unifiedSettingsPage");
    if (settings && !settings.hidden) {
      list.push({ root: settings, panel: settings, esc: null });
    }
    return list;
  }

  function topEntry() {
    var best = null;
    var bestZ = -Infinity;
    tracked.forEach(function (info, root) {
      if (!root.isConnected) return;
      var z = parseInt(window.getComputedStyle(root).zIndex, 10) || 0;
      if (z >= bestZ) { bestZ = z; best = { root: root, info: info }; }
    });
    return best;
  }

  function scan() {
    var current = rootsNow();
    var currentRoots = new Set(current.map(function (item) { return item.root; }));
    current.forEach(function (item) {
      if (tracked.has(item.root)) return;
      tracked.set(item.root, {
        panel: item.panel,
        prev: document.activeElement,
        esc: item.esc,
      });
      lockScroll();
      if (!item.panel.hasAttribute("tabindex")) {
        item.panel.setAttribute("tabindex", "-1");
      }
      item.panel.focus({ preventScroll: true });
    });
    Array.from(tracked.entries()).forEach(function (entry) {
      var root = entry[0];
      var info = entry[1];
      if (currentRoots.has(root) && root.isConnected) return;
      tracked.delete(root);
      unlockScroll();
      var prev = info.prev;
      var drawer = document.getElementById("unifiedSettingsDrawer");
      var settings = document.getElementById("unifiedSettingsPage");
      var prevUsable = prev && prev.isConnected && prev !== document.body &&
        !(drawer && !drawer.classList.contains("open") && drawer.contains(prev)) &&
        !(settings && settings.hidden && settings.contains(prev));
      if (prevUsable) {
        prev.focus({ preventScroll: true });
      } else {
        var top = topEntry();
        if (top) top.info.panel.focus({ preventScroll: true });
        else {
          var brand = document.querySelector(".settings-brand-trigger");
          if (brand && prev && prev !== document.body) {
            brand.focus({ preventScroll: true });
          }
        }
      }
    });
    /* Reafirma a trava se outro código mexeu no overflow do body. */
    if (lockCount > 0 && document.body.style.overflow !== "hidden") {
      document.body.style.overflow = "hidden";
    }
  }

  document.addEventListener("keydown", function (e) {
    if (calendarOpen || e.defaultPrevented) return;
    var top = topEntry();
    if (!top) return;
    if (e.key === "Escape") {
      /* Menu/configurações mantêm o Esc deles; login não fecha. */
      if (!top.info.esc) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      top.info.esc();
      return;
    }
    if (e.key === "Tab") trapTab(e, top.info.panel);
  }, true);

  scan();
  new MutationObserver(scan).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class", "hidden"],
  });
})();

/* ===== Locatário a partir de lead + Érica/André quase prontos =====
 * Botão "Locatário" (etapa 6): abre os leads do BancoLead com dados
 * contratuais salvos (dobra "Dados contratuais" no BL) e tocar no
 * card preenche locatário + signatário locatário de uma vez. Leitura
 * com a sessão guardada do CG e a mesma regra de dono do BL: admin
 * vê todos, cada corretor só os próprios leads (RLS por cima).
 * Quem assina pela imobiliária e a testemunha nascem quase prontos:
 * quem gera como corretor assina, o outro (Érica/André) já entra de
 * testemunha; trocar quem assina troca a testemunha junto. Contato/
 * CPF/RG preenchidos uma vez ficam salvos neste aparelho. */
(function leadTenantAndBrokerPair(){
  if(!CG_VIA_BI)return;
  const WITNESS_UID="cg-testemunha-imobiliaria";
  const PEOPLE={
    andre:{key:"andre",label:"André Bronca",other:"erica"},
    erica:{key:"erica",label:"Érica Bronca",other:"andre"},
  };
  const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
  const personByName=name=>{
    const n=norm(name);
    if(n.startsWith("andre"))return "andre";
    if(n.startsWith("erica"))return "erica";
    return null;
  };
  const personByEmail=email=>{
    const e=norm(email);
    if(e.startsWith("erica"))return "erica";
    if(e.startsWith("andre"))return "andre";
    return null;
  };
  window.cgBrokerWitnessPair=person=>PEOPLE[person]
    ?{broker:PEOPLE[person].label,witness:PEOPLE[PEOPLE[person].other].label}:null;

  /* Perfis salvos neste aparelho (preencher uma vez, vale nas próximas). */
  const PROFILES_KEY="cgSignerProfilesV1";
  let profiles={};
  try{profiles=JSON.parse(localStorage.getItem(PROFILES_KEY)||"{}")||{}}catch(e){profiles={}}
  const saveProfiles=()=>{try{localStorage.setItem(PROFILES_KEY,JSON.stringify(profiles))}catch(e){}};
  const profileOf=person=>profiles[person]||{};
  function rememberProfile(person,patch){
    if(!PEOPLE[person])return;
    const next={...profileOf(person)};
    Object.entries(patch||{}).forEach(([k,val])=>{if(val)next[k]=val});
    profiles[person]=next;saveProfiles();
  }
  /* Telefone do perfil de corretor salvo no banco (mare_broker_profiles),
   * quando há sessão: só preenche o que ainda não foi salvo aqui. */
  let brokerProfilesFetched=false;
  async function fetchBrokerProfiles(token){
    if(brokerProfilesFetched||!token)return;
    brokerProfilesFetched=true;
    try{
      const r=await fetch(CG_SUPABASE_URL+"/rest/v1/mare_broker_profiles?select=display_name,whatsapp,telefone,slug,is_active",
        {headers:{apikey:CG_SUPABASE_KEY,Authorization:"Bearer "+token}});
      if(!r.ok)return;
      const rows=await r.json().catch(()=>[]);
      (Array.isArray(rows)?rows:[]).forEach(row=>{
        if(row.is_active===false)return;
        const person=personByName(row.slug)||personByName(row.display_name);
        const phone=row.whatsapp||row.telefone||"";
        if(person&&phone&&!profileOf(person).phone&&!profileOf(person).email){
          rememberProfile(person,{phone,channel:"whatsapp"});
        }
      });
    }catch(e){}
  }

  function setField(id,value){
    const el=$(id);if(!el)return;
    el.value=value||"";
    el.dispatchEvent(new Event("input",{bubbles:true}));
    el.dispatchEvent(new Event("change",{bubbles:true}));
  }
  function setSignerChannel(prefix,profile){
    const channel=profile.channel==="whatsapp"||(!profile.email&&profile.phone)?"whatsapp":"email";
    const block=document.querySelector('[data-signer-block="'+prefix+'"]');
    if(block)block.dataset.activeChannel=channel;
    setField(prefix+"SignAuth",channel);
    setField(prefix+"SignEmail",channel==="email"?(profile.email||""):"");
    setField(prefix+"SignPhone",channel==="whatsapp"?(profile.phone||""):"");
    if(block&&block._cgSyncChannel)block._cgSyncChannel();
  }
  function applyWitness(person,keepGroup){
    const profile=profileOf(person);
    const channel=profile.channel==="whatsapp"||(!profile.email&&profile.phone)?"whatsapp":"email";
    const extras=(window.cgExtraSigners?window.cgExtraSigners():[]).slice();
    const idx=extras.findIndex(s=>s.uid===WITNESS_UID);
    const previous=idx>=0?extras[idx]:null;
    const witness={
      uid:WITNESS_UID,
      name:profile.name||PEOPLE[person].label,
      rg:profile.rg||"",cpf:profile.cpf||"",
      email:channel==="email"?(profile.email||""):"",
      phone:channel==="whatsapp"?(profile.phone||""):"",
      type:"witness",auth:channel,
      group:keepGroup&&previous?previous.group||1:1,
      refusable:false,evidences:{},
    };
    if(idx>=0)extras[idx]=witness;else extras.push(witness);
    if(window.cgSetExtraSigners)window.cgSetExtraSigners(extras);
  }
  function applyBroker(person,opts){
    if(!PEOPLE[person])return;
    const profile=profileOf(person);
    if($("brokerResponsible"))$("brokerResponsible").value=PEOPLE[person].label;
    setField("brokerSignName",profile.name||PEOPLE[person].label);
    setField("brokerSignCpf",profile.cpf?cpfMask(profile.cpf):"");
    setSignerChannel("broker",profile);
    applyWitness(PEOPLE[person].other,!(opts&&opts.defaultOrder));
    if(opts&&opts.defaultOrder&&window.cgApplySignerOrderState){
      /* Padrão de uso: locatário, imobiliária e testemunha juntos;
       * locador depois. Página salva mantém a ordem dela. */
      window.cgApplySignerOrderState({orderEnabled:true,
        groups:[["tenant","broker",WITNESS_UID],["owner"]]});
    }
    document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    if(window.cgRenderSignersSummary)window.cgRenderSignersSummary();
  }
  window.cgApplyBrokerPerson=applyBroker;

  /* Guardar o que ele preencher uma vez (contato/CPF/RG dos dois). */
  document.addEventListener("input",e=>{
    const id=e.target.id||"";
    const brokerPerson=personByName(v("brokerResponsible"))||personByName(v("brokerSignName"));
    if(brokerPerson&&["brokerSignName","brokerSignCpf","brokerSignEmail","brokerSignPhone"].includes(id)){
      rememberProfile(brokerPerson,{
        name:v("brokerSignName"),cpf:v("brokerSignCpf"),
        email:v("brokerSignEmail"),phone:v("brokerSignPhone"),
        channel:v("brokerSignPhone")&&!v("brokerSignEmail")?"whatsapp":"email",
      });
    }
    const witnessBox=document.querySelector('[data-signer-key="'+WITNESS_UID+'"]');
    if(witnessBox&&witnessBox.contains(e.target)){
      const witnessPerson=brokerPerson?PEOPLE[brokerPerson].other:null;
      if(witnessPerson){
        const i=witnessBox.dataset.extra;
        rememberProfile(witnessPerson,{
          name:v("extra"+i+"Name"),rg:v("extra"+i+"Rg"),cpf:v("extra"+i+"Cpf"),
          email:v("extra"+i+"SignEmail"),phone:v("extra"+i+"SignPhone"),
          channel:v("extra"+i+"SignPhone")&&!v("extra"+i+"SignEmail")?"whatsapp":"email",
        });
      }
    }
  });

  /* Trocar quem está preenchendo/assinando troca a testemunha junto. */
  document.addEventListener("change",e=>{
    if(e.target.id==="brokerResponsible"){
      const person=personByName(e.target.value);
      if(person)applyBroker(person);
    }
    if(e.target.id==="brokerSignName"){
      const person=personByName(e.target.value);
      const current=personByName(v("brokerResponsible"));
      if(person&&person!==current)applyBroker(person);
    }
  });

  /* Contrato novo: nasce quase pronto com quem está gerando.
   * Página salva (?contrato=) nunca é reescrita por cima. */
  const isSavedPage=Boolean(new URLSearchParams(location.search).get("contrato"));
  if(!isSavedPage){
    let tries=0;
    const wait=setInterval(()=>{
      tries++;
      const email=window.__cgAuth?.email||cgReadSession()?.email||"";
      if(email||tries>=6){
        clearInterval(wait);
        if(v("brokerSignName")||v("brokerResponsible"))return;
        const extras=window.cgExtraSigners?window.cgExtraSigners():[];
        if(extras.some(s=>s.uid===WITNESS_UID))return;
        applyBroker(personByEmail(email)||"andre",{defaultOrder:true});
        const token=window.__cgAuth?.accessToken||cgReadSession()?.accessToken||"";
        fetchBrokerProfiles(token).then(()=>{
          /* Se o telefone veio do perfil do banco e o canal ainda está
           * vazio, completa sem apagar edição nenhuma. */
          const person=personByName(v("brokerResponsible"))||"andre";
          if(!v("brokerSignEmail")&&!v("brokerSignPhone"))setSignerChannel("broker",profileOf(person));
          const witnessPerson=PEOPLE[person].other;
          const witness=(window.cgExtraSigners?window.cgExtraSigners():[]).find(s=>s.uid===WITNESS_UID);
          if(witness&&!witness.email&&!witness.phone)applyWitness(witnessPerson,true);
        });
      }
    },500);
  }

  /* ===== Botão Locatário: leads com dados contratuais do BL ===== */
  const temDados=d=>Boolean(d&&(d.estadoCivil||d.profissao||d.endereco||d.rg||d.cpf||d.bairro||d.cep));
  /* Mapeamento lead -> campos do locatário + signatário (puro, testável). */
  window.cgLeadToTenant=function(dados){
    const d=dados||{};
    return {
      tenantName:d.nome||"",tenantCivil:d.estadoCivil||"",tenantJob:d.profissao||"",
      tenantStreet:d.endereco||"",tenantRg:d.rg||"",
      tenantCpf:d.cpf?cpfMask(d.cpf):"",tenantBairro:d.bairro||"",
      tenantCep:d.cep?cepMask(d.cep):"",
      tenantSignEmail:d.email||"",
    };
  };
  function applyLead(lead){
    const fields=window.cgLeadToTenant(lead.dados);
    Object.entries(fields).forEach(([id,value])=>{
      if(id==="tenantSignEmail")return;
      /* Campo que o lead não tem fica como está; o "Faltam:" cobra. */
      if(value)setField(id,value);
    });
    if(fields.tenantSignEmail){
      const block=document.querySelector('[data-signer-block="tenant"]');
      if(block)block.dataset.activeChannel="email";
      setField("tenantSignAuth","email");
      setField("tenantSignEmail",fields.tenantSignEmail);
      setField("tenantSignPhone","");
      if(block&&block._cgSyncChannel)block._cgSyncChannel();
    }
    /* CEP completo busca cidade/UF (só preenche campo vazio). */
    if(fields.tenantCep&&$("tenantCep"))$("tenantCep").dispatchEvent(new Event("blur",{bubbles:true}));
    document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    if(window.cgRenderSignersSummary)window.cgRenderSignersSummary();
  }
  async function sessionToken(){
    if(window.__cgAuth?.accessToken)return window.__cgAuth.accessToken;
    const saved=cgReadSession();
    if(!saved)return "";
    if(saved.expiresAt&&saved.expiresAt*1000>Date.now()+30000)return saved.accessToken;
    const data=await cgRefreshTokens(saved.refreshToken);
    return data?.access_token||"";
  }
  async function fetchLeads(){
    const token=await sessionToken();
    if(!token)throw new Error("sem-sessao");
    fetchBrokerProfiles(token);
    const user=await cgFetchUser(token);
    if(!user?.id)throw new Error("sem-sessao");
    const r=await fetch(CG_SUPABASE_URL+"/rest/v1/bancolead_leads"
      +"?select=id,name,created_by,dados_contratuais&dados_contratuais=not.is.null&order=name.asc&limit=500",
      {headers:{apikey:CG_SUPABASE_KEY,Authorization:"Bearer "+token},cache:"no-store"});
    if(!r.ok)throw new Error("falha");
    const rows=await r.json().catch(()=>[]);
    const isAdmin=norm(user.email)==="andrebronca60@gmail.com";
    return (Array.isArray(rows)?rows:[])
      .filter(row=>isAdmin||row.created_by===user.id)
      .map(row=>({id:row.id,name:row.name||"",dados:row.dados_contratuais||{}}))
      .filter(lead=>temDados(lead.dados));
  }
  function openLeadPicker(){
    const ov=document.createElement("div");
    ov.className="cg-overlay";
    ov.innerHTML='<div class="cg-modal" role="dialog" aria-modal="true" aria-label="Locatário">'
      +'<h2>Locatário</h2>'
      +'<div class="field"><label for="cgLeadSearch">Buscar lead</label>'
      +'<input id="cgLeadSearch" type="search" autocomplete="off"></div>'
      +'<div class="cg-owner-list" id="cgLeadList" style="margin-top:12px"><p class="hint">Carregando…</p></div>'
      +'<div class="cg-actions"><button type="button" class="btn secondary" data-act="close">Fechar</button></div></div>';
    document.body.appendChild(ov);
    const list=ov.querySelector("#cgLeadList"),search=ov.querySelector("#cgLeadSearch");
    let leads=[];
    const render=()=>{
      const q=norm(search.value);
      const visible=leads.filter(l=>!q||norm(l.dados.nome||l.name).includes(q));
      list.innerHTML=visible.length?visible.map(l=>{
        const nome=l.dados.nome||l.name;
        const sub=[l.dados.bairro,l.dados.cep].filter(Boolean).join(" · ");
        return '<button type="button" class="cg-owner-btn" data-lead-id="'+esc(l.id)+'">'
          +esc(nome)+(sub?'<br><small>'+esc(sub)+"</small>":"")+"</button>";
      }).join("")
        :'<p class="hint">'+(leads.length
          ?"Nenhum lead com esse nome."
          :"Nenhum lead com dados contratuais salvos ainda. Preencha no BancoLead: menu do lead → Dados contratuais.")+"</p>";
      list.querySelectorAll("[data-lead-id]").forEach(btn=>{
        btn.onclick=()=>{
          const lead=leads.find(l=>l.id===btn.dataset.leadId);
          if(lead)applyLead(lead);
          ov.remove();
          cgTeleportTo(document.querySelector("#sec-locatario"));
        };
      });
    };
    search.addEventListener("input",render);
    ov.querySelector('[data-act="close"]').onclick=()=>ov.remove();
    ov.onclick=e=>{if(e.target===ov)ov.remove()};
    fetchLeads().then(rows=>{leads=rows;render()}).catch(err=>{
      list.innerHTML='<p class="hint">'+(err&&err.message==="sem-sessao"
        ?"Entre uma vez com sua conta neste aparelho (abrir pelo Pendentes no CG já entra) e toque de novo."
        :"Não foi possível carregar os leads agora. Confira a conexão e tente de novo.")+"</p>";
    });
    setTimeout(()=>search.focus({preventScroll:true}),60);
  }
  const tenantBody=document.querySelector("#sec-locatario .card-body");
  if(tenantBody&&!$("btnLeadTenant")){
    tenantBody.insertAdjacentHTML("afterbegin",
      '<button type="button" class="btn primary no-print" id="btnLeadTenant" aria-label="Locatário: escolher lead do BancoLead" '
      +'style="width:100%;min-height:54px;margin-bottom:14px;display:flex;align-items:center;justify-content:center;gap:9px">'
      +'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/></svg>'
      +"Locatário</button>");
    $("btnLeadTenant").onclick=openLeadPicker;
  }
})();

/* ===== Página do contrato gerado (100% preenchido, no ar até o admin tirar) =====
 * Ao gerar o contrato (PDF, DOCX ou Clicksign), o formulário inteiro é
 * guardado e ganha uma página própria (?contrato=<slug>) para reabrir e
 * alterar com agilidade, sem preencher tudo de novo. A página só abre
 * com login da equipe/corretor; tirar do ar é só do admin. Não é uma
 * página pública nem listada em lugar nenhum: ela existe para quando
 * precisar mexer no contrato. */
(function contractPage(){
  const params=new URLSearchParams(location.search);
  let currentSlug=params.get("contrato")||"";
  let lastSavedIdentity="";
  try{
    const saved=JSON.parse(sessionStorage.getItem("cgContractPage")||"null");
    if(saved&&saved.slug&&!currentSlug){currentSlug=saved.slug;lastSavedIdentity=saved.identity||""}
  }catch(e){}
  function authPayload(){
    return {
      authEmail:window.__cgAuth?.email||"",
      authPassword:window.__cgAuth?.password||"",
      authAccessToken:window.__cgAuth?.accessToken||"",
      handoffToken:window.__cgAuth?.handoffToken||handoffToken||params.get("handoff")||""
    };
  }
  function hasAuth(){
    const a=authPayload();
    return Boolean(a.handoffToken||a.authAccessToken||(a.authEmail&&a.authPassword));
  }
  async function pageApi(action,extra,opts){
    const response=await fetch(HANDOFF_ENDPOINT,{
      method:"POST",headers:{"Content-Type":"application/json"},cache:"no-store",
      keepalive:Boolean(opts&&opts.keepalive),
      body:JSON.stringify({action,...authPayload(),...(extra||{})})
    });
    return readHandoffResponse(response,"Falha na página do contrato");
  }
  function pageUrl(slug){
    return location.origin+location.pathname+"?contrato="+encodeURIComponent(slug);
  }
  function identity(){
    return [v("tenantName"),v("checkin"),v("checkout")].join("|");
  }
  function titulo(){
    const tenant=v("tenantName")||"Contrato de locação";
    const periodo=v("checkin")&&v("checkout")?" · "+br(v("checkin"))+" a "+br(v("checkout")):"";
    return tenant+periodo;
  }
  function collectSnapshot(){
    if(window.cgCleanSignerChannels)window.cgCleanSignerChannels();
    const fields={};
    document.querySelectorAll("#contratoForm input[id],#contratoForm select[id],#contratoForm textarea[id]").forEach(el=>{
      if(el.id==="contractTextEditor")return;
      fields[el.id]=(el.type==="checkbox"||el.type==="radio")?el.checked:el.value;
    });
    return {
      fields,
      installments:[...document.querySelectorAll(".installment")].map(x=>({
        date:x.querySelector(".pdate")?.value||"",
        value:x.querySelector(".pvalue")?.value||"",
        target:x.querySelector(".ptarget")?.value||"owner"
      })),
      extras:window.cgExtraSigners?window.cgExtraSigners():[],
      ownerType,
      brokerResponsible:v("brokerResponsible"),
      editedText:window.__cgEditedText||null,
      signerOrder:window.cgSignerOrderState?window.cgSignerOrderState():null,
      savedAt:new Date().toISOString()
    };
  }
  function applySnapshot(dados){
    if(!dados||typeof dados!=="object")return;
    if(dados.ownerType)document.querySelector('[data-owner-type="'+dados.ownerType+'"]')?.click();
    Object.entries(dados.fields||{}).forEach(([id,value])=>{
      if(/^extra\d/.test(id))return;
      const el=$(id);if(!el)return;
      if(el.type==="checkbox"||el.type==="radio")el.checked=Boolean(value);
      else el.value=value??"";
    });
    document.querySelectorAll(".installment").forEach(x=>x.remove());seq=0;
    (dados.installments||[]).forEach(item=>{
      $("btnAddInstallment")?.click();
      const rows=document.querySelectorAll(".installment"),row=rows[rows.length-1];
      if(!row)return;
      row.querySelector(".pdate").value=item.date||"";
      row.querySelector(".pvalue").value=item.value||"";
      row.querySelector(".ptarget").value=item.target||"owner";
    });
    if(window.cgSetExtraSigners)window.cgSetExtraSigners(dados.extras||[]);
    if(window.cgCleanSignerChannels)window.cgCleanSignerChannels();
    if(dados.brokerResponsible&&$("brokerResponsible"))$("brokerResponsible").value=dados.brokerResponsible;
    window.__cgEditedText=dados.editedText||null;
    window.__cgEditedSnapshot=null;
    if(window.cgApplySignerOrderState)window.cgApplySignerOrderState(dados.signerOrder||null);
    const editor=$("contractTextEditor");
    if(editor&&window.__cgEditedText)editor.value=window.__cgEditedText;
    money();dates();updateInstallmentBalances();
    document.querySelector("#contratoForm")?.dispatchEvent(new Event("input",{bubbles:true}));
    if(window.cgRenderSignersSummary)window.cgRenderSignersSummary();
  }
  /* ===== Sincronização da página aberta =====
   * Toda alteração na página do contrato salva sozinha no mesmo slug
   * (debounce curto + descarrego ao ocultar/fechar). Reabrir volta
   * com a alteração mais recente. A trava de versão (baseUpdatedAt)
   * impede uma tela velha de sobrescrever salvamento mais novo. */
  let syncEnabled=false,syncBaseUpdatedAt="",syncLastSaved="",syncTimer=null,
      syncSaving=false,syncConflict=false,syncRetryTimer=null;
  function snapshotKey(dados){
    const copy={...(dados||{})};delete copy.savedAt;
    return JSON.stringify(copy);
  }
  function syncPill(state){
    let pill=$("cgSyncPill");
    if(!pill){
      pill=document.createElement("div");
      pill.id="cgSyncPill";pill.className="cg-sync-pill no-print";
      pill.setAttribute("role","status");
      document.body.appendChild(pill);
    }
    const wifi='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M2.5 9a15 15 0 0 1 19 0"/><path d="M5.5 12.5a10.5 10.5 0 0 1 13 0"/><path d="M8.6 16a6 6 0 0 1 6.8 0"/><circle cx="12" cy="19.4" r="1.15" fill="currentColor" stroke="none"/></svg>';
    const check='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';
    const reload='<svg class="cg-sync-spin" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3v4h-4"/></svg>';
    const alert='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 4v10"/><circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none"/></svg>';
    if(state==="saving"){pill.innerHTML=reload;pill.title="Sincronizando";pill.setAttribute("aria-label","Sincronizando")}
    else if(state==="error"){pill.innerHTML=wifi+alert;pill.title="Não sincronizou — tentando de novo";pill.setAttribute("aria-label","Não sincronizou, tentando de novo")}
    else if(state==="conflict"){pill.innerHTML=wifi+alert;pill.title="Há uma versão mais recente salva";pill.setAttribute("aria-label","Há uma versão mais recente salva")}
    else{pill.innerHTML=wifi+check;pill.title="Sincronizado";pill.setAttribute("aria-label","Sincronizado")}
    pill.dataset.state=state;
  }
  function enableSync(updatedAt){
    syncEnabled=Boolean(currentSlug);
    syncBaseUpdatedAt=updatedAt||"";
    syncConflict=false;
    syncLastSaved=snapshotKey(collectSnapshot());
    if(syncEnabled)syncPill("saved");
  }
  async function syncSave(keepalive){
    if(!syncEnabled||!currentSlug||syncConflict||!hasAuth())return;
    if(syncSaving&&!keepalive){scheduleSync(400);return}
    const dados=collectSnapshot(),key=snapshotKey(dados);
    if(key===syncLastSaved){syncPill("saved");return}
    syncSaving=true;syncPill("saving");
    try{
      const data=await pageApi("page-save",
        {slug:currentSlug,titulo:titulo(),dados,baseUpdatedAt:syncBaseUpdatedAt,autosave:true},
        {keepalive:Boolean(keepalive)});
      syncBaseUpdatedAt=data.updated_at||syncBaseUpdatedAt;
      syncLastSaved=key;
      lastSavedIdentity=identity();
      syncPill("saved");
      /* A lista abaixo mostra o horário novo sem esperar o ciclo. */
      loadList(5000);
      if(snapshotKey(collectSnapshot())!==syncLastSaved)scheduleSync(400);
    }catch(e){
      if(e.status===409||e.data?.conflict){
        syncConflict=true;syncPill("conflict");
        showBox('<p class="hint" style="color:var(--theme-red,#b52332)"><b>Há uma versão mais recente desta página salva.</b> '
          +'Sua edição nesta tela não foi apagada nem sobrescreveu a mais recente. Recarregue a página para ver a versão mais recente.</p>');
      }else{
        /* Falha de rede não apaga a edição nem trava o uso: tenta de novo. */
        syncPill("error");
        clearTimeout(syncRetryTimer);
        syncRetryTimer=setTimeout(()=>syncSave(false),5000);
      }
    }finally{syncSaving=false}
  }
  function scheduleSync(delay){
    if(!syncEnabled||syncConflict)return;
    clearTimeout(syncTimer);
    syncTimer=setTimeout(()=>syncSave(false),delay==null?1200:delay);
  }
  document.querySelector("#contratoForm")?.addEventListener("input",()=>scheduleSync());
  document.querySelector("#contratoForm")?.addEventListener("change",()=>scheduleSync());
  document.addEventListener("click",e=>{
    if(e.target.closest("#btnAddSigner,[data-extra-remove],#signerOrderToggle"))setTimeout(()=>scheduleSync(300),60);
  });
  document.addEventListener("pointerup",()=>{if(syncEnabled)setTimeout(()=>scheduleSync(600),60)});
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="hidden"){clearTimeout(syncTimer);syncSave(true)}
  });
  window.addEventListener("pagehide",()=>{clearTimeout(syncTimer);syncSave(true)});
  function showBox(html){
    let box=$("contractPageBox");
    if(!box){
      const summary=document.querySelector("#finalSummary .card-body");
      if(!summary)return;
      summary.insertAdjacentHTML("beforeend",'<div id="contractPageBox" style="margin-top:14px"></div>');
      box=$("contractPageBox");
    }
    box.innerHTML=html;
    const copy=box.querySelector("[data-copy-page]");
    if(copy)copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(copy.dataset.copyPage);copy.textContent="Link copiado ✓"}
      catch(e){prompt("Copie o link da página do contrato:",copy.dataset.copyPage)}
    };
    const down=box.querySelector("[data-page-down]");
    if(down)down.onclick=()=>takeDown(down.dataset.pageDown);
  }
  function savedHtml(slug,updated){
    const url=pageUrl(slug);
    return '<p class="hint" style="color:var(--theme-green,#26734d)"><b>Página do contrato '+(updated?"atualizada":"criada")+' ✓</b> '
      +'</p>'
      +'<p class="hint" style="word-break:break-all">'+esc(url)+'</p>'
      +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
      +'<button type="button" class="btn secondary" data-copy-page="'+esc(url)+'">Copiar link</button>'
      +'<a class="btn secondary" href="'+esc(url)+'" target="_blank" rel="noopener">Abrir página</a>'
      +'<button type="button" class="btn secondary" data-page-down="'+esc(slug)+'">Tirar do ar (admin)</button></div>';
  }
  async function takeDown(slug){
    if(!confirm("Tirar esta página de contrato do ar?\n\nO link para de abrir e os dados guardados dela são apagados."))return;
    try{
      await pageApi("page-delete",{slug});
      if(slug===currentSlug){
        currentSlug="";lastSavedIdentity="";syncEnabled=false;
        document.getElementById("cgSyncPill")?.remove();
        try{sessionStorage.removeItem("cgContractPage")}catch(e){}
      }
      showBox('<p class="hint"><b>Página tirada do ar ✓</b> O link não abre mais.</p>');
      loadList();
    }catch(e){
      alert(e.message||"Não foi possível tirar a página do ar.");
    }
  }
  window.cgSaveContractPage=async function(){
    if(!hasAuth()){
      showBox('<p class="hint">Contrato gerado. Para guardar a página dele (100% preenchida), entre com sua conta do BancoImob e gere de novo.</p>');
      return;
    }
    const id=identity();
    const slugToUpdate=currentSlug&&(params.get("contrato")||id===lastSavedIdentity)?currentSlug:"";
    try{
      const data=await pageApi("page-save",{slug:slugToUpdate,titulo:titulo(),dados:collectSnapshot(),
        ...(slugToUpdate&&syncEnabled?{baseUpdatedAt:syncBaseUpdatedAt}:{})});
      currentSlug=data.slug;lastSavedIdentity=id;
      enableSync(data.updated_at||syncBaseUpdatedAt);
      try{sessionStorage.setItem("cgContractPage",JSON.stringify({slug:currentSlug,identity:id}))}catch(e){}
      showBox(savedHtml(data.slug,data.updated));
      loadList();
    }catch(e){
      showBox('<p class="hint" style="color:var(--theme-red,#b52332)">O contrato foi gerado, mas a página dele não foi guardada: '+esc(e.message||"erro desconhecido")+'</p>');
    }
  };
  /* Lista das páginas no ar, junto aos cartões de proprietário. */
  function ensureListBox(){
    let box=$("contractPagesList");
    if(box)return box;
    const panel=document.querySelector("#ownerPanel .card-body");
    if(!panel)return null;
    panel.insertAdjacentHTML("beforeend",
      '<h3 class="subhead" style="margin-top:18px">Contratos gerados — páginas no ar</h3>'
      +'<p class="hint">Cada contrato gerado ganha uma página 100% preenchida, para alterar com agilidade. Fica no ar até o admin tirar.</p>'
      +'<div id="contractPagesList"><p class="hint">Carregando…</p></div>');
    return $("contractPagesList");
  }
  let listLoading=false,listLastLoadAt=0,listSignature="",listLoaded=false,listTimer=null;
  async function loadList(minGapMs){
    const box=ensureListBox();
    if(!box||!hasAuth()||listLoading)return;
    if(minGapMs&&Date.now()-listLastLoadAt<minGapMs)return;
    listLoading=true;
    try{
      const data=await pageApi("page-list",{});
      const pages=(data.pages||[]).slice()
        .sort((a,b)=>String(b.updated_at||"").localeCompare(String(a.updated_at||"")));
      listLastLoadAt=Date.now();
      /* Sem mudança, não redesenha: recarga periódica não pisca a
       * lista nem perde rolagem. O horário é sempre o updated_at
       * real do servidor. */
      const signature=JSON.stringify(pages.map(p=>[p.slug,p.updated_at,p.pasta,p.titulo].join("|")));
      if(listLoaded&&signature===listSignature)return;
      listSignature=signature;listLoaded=true;
      box.innerHTML=pages.length?pages.map(page=>{
        const url=pageUrl(page.slug);
        const when=page.updated_at?new Date(page.updated_at).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"";
        const pastaLabel={pendente:"Pendente no CG",fechado:"📁 Fechado",cancelado:"📁 Cancelado"}[page.pasta]||"Pendente no CG";
        return '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:9px 12px;border:1px solid var(--theme-line);border-radius:10px;margin-top:8px">'
          +'<b>'+esc(page.titulo||"Contrato")+'</b>'
          +'<span>'+esc(pastaLabel)+'</span>'
          +(when?'<span>atualizado '+esc(when)+'</span>':'')
          +'<span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">'
          +'<a class="btn secondary" href="'+esc(url)+'">Abrir</a>'
          +'<button type="button" class="btn secondary" data-copy-page="'+esc(url)+'">Copiar link</button>'
          +'<button type="button" class="btn secondary" data-page-down="'+esc(page.slug)+'">Tirar do ar</button>'
          +'</span></div>';
      }).join(""):'<p class="hint">Nenhuma página no ar ainda. Gere um contrato e ela aparece aqui.</p>';
      box.querySelectorAll("[data-copy-page]").forEach(btn=>{
        btn.onclick=async()=>{
          try{await navigator.clipboard.writeText(btn.dataset.copyPage);btn.textContent="Link copiado ✓"}
          catch(e){prompt("Copie o link da página do contrato:",btn.dataset.copyPage)}
        };
      });
      box.querySelectorAll("[data-page-down]").forEach(btn=>{
        btn.onclick=()=>takeDown(btn.dataset.pageDown);
      });
    }catch(e){
      if(!listLoaded)box.innerHTML='<p class="hint">Não foi possível listar as páginas agora.</p>';
    }finally{listLoading=false}
  }
  /* A lista se atualiza de tempos em tempos e de login em login:
   * foco/visibilidade ao voltar, e a cada 30s com a página visível.
   * Um timer só, sem empilhar requisições. */
  function ensureListRefresh(){
    if(listTimer)return;
    listTimer=setInterval(()=>{
      if(document.visibilityState==="visible"&&hasAuth())loadList(15000);
    },30000);
    document.addEventListener("visibilitychange",()=>{
      if(document.visibilityState==="visible"&&hasAuth())loadList(2000);
    });
    window.addEventListener("focus",()=>{if(hasAuth())loadList(2000)});
  }
  /* Abrindo pela página (?contrato=slug): espera o login e preenche tudo. */
  async function loadFromUrl(){
    const slug=params.get("contrato");
    if(!slug)return;
    document.body.classList.remove("cg-start");
    try{
      const data=await pageApi("page-load",{slug});
      applySnapshot(data.page.dados);
      currentSlug=slug;lastSavedIdentity=identity();
      enableSync(data.page.updated_at||"");
      showBox('<p class="hint" style="color:var(--theme-green,#26734d)"><b>Contrato salvo aberto ✓</b> '
        +esc(data.page.titulo||"")+'</p>'
        +'<div style="display:flex;gap:8px;flex-wrap:wrap">'
        +'<button type="button" class="btn secondary" data-copy-page="'+esc(pageUrl(slug))+'">Copiar link</button>'
        +'<button type="button" class="btn secondary" data-page-down="'+esc(slug)+'">Tirar do ar (admin)</button></div>');
      cgTeleportTo(document.querySelector("#sec-clausulas"));
    }catch(e){
      showBox('<p class="hint" style="color:var(--theme-red,#b52332)">'+esc(e.message||"Não foi possível abrir esta página de contrato.")+'</p>');
    }
  }
  let waited=0;
  const waitAuth=setInterval(()=>{
    waited+=500;
    if(hasAuth()){
      clearInterval(waitAuth);
      loadList();
      ensureListRefresh();
      loadFromUrl();
    }else if(waited>10*60*1000){
      clearInterval(waitAuth);
    }
  },500);
})();
