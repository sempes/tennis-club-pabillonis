import React,{useState} from 'react';
import {rows,rpc,useLoad,useAction,euro,money,statuses,dateLabel,optional} from './economicApi';
import {Panel,Load,Table,Input,Select,Check,Reason,Feedback} from './EconomicDashboard';
function Reductions({items,values,setValues,adjust=false}){return <div className="eco-form">{items.map(c=>{const id=c.tariff_id;const v=values[id];return <div key={id}><Check label={`${c.tariff_name_snapshot} – ${euro(adjust?c.applied_amount:c.original_amount)}: riduci / esenta`} checked={!!v} onChange={on=>setValues(old=>{const next={...old};if(on)next[id]={applied_amount:'0',reason:''};else delete next[id];return next;})}/>{v&&<div className="eco-fields"><Input label="Importo finale (€)" type="number" min="0" step="0.01" required value={v.applied_amount} onChange={e=>setValues(old=>({...old,[id]:{...v,applied_amount:e.target.value}}))}/><Input label="Motivo riduzione" required value={v.reason} onChange={e=>setValues(old=>({...old,[id]:{...v,reason:e.target.value}}))}/></div>}</div>;})}</div>;}
const reductionsPayload=values=>Object.entries(values).map(([tariff_id,v])=>({tariff_id,applied_amount:money(v.applied_amount,{zero:true}),reason:v.reason}));
// rev224: calendario dell'annualità, non stato di regolarità o termine contabile.
const annualCalendar=year=>{
 const y=Number(year);
 if(!Number.isInteger(y)||y<1||y>9998)return null;
 const current=String(y).padStart(4,'0'),next=String(y+1).padStart(4,'0');
 return {end:`31/12/${current}`,renewal:`01/01/${next} – 31/01/${next}`};
};
function AnnualCalendar({year}){const dates=annualCalendar(year);return dates&&<div className="eco-kv"><span>Fine validità annuale</span><b>{dates.end}</b><span>Periodo di rinnovo {Number(year)+1}</span><b>{dates.renewal}</b><span>Nota</span><span>Il calendario non attesta il pagamento né la regolarità della quota.</span></div>;}
// rev236: suggerimento facoltativo; la riduzione resta una normale agevolazione validata dalla RPC.
const renewalMonths=['Gennaio','Febbraio','Marzo','Aprile','Maggio','Giugno','Luglio','Agosto','Settembre','Ottobre','Novembre','Dicembre'];
function enrollmentContext(plan,record,member,year){
 const y=Number(year),ys=String(y).padStart(4,'0');
 if(!plan||String(plan.member_id)!==String(member)||Number(plan.reference_year)!==y||!record||String(record.id)!==String(member)||!Number.isInteger(y)||y<1||y>9998)return null;
 const d=record.enrollment_date;
 if(d===null)return plan.due_date===`${ys}-12-31`?{kind:'unknown',year:y}:null;
 if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return null;
 const [ey,em,ed]=d.split('-').map(Number);
 if(ey<1||em<1||em>12||ed<1||ed>31||ey>y)return null;
 if(ey===y)return plan.due_date===d?{kind:'first',year:y,month:em,date:d}:null;
 return plan.due_date===`${ys}-01-31`?{kind:'renewal',year:y}:null;
}
function proportionalSuggestion(context,renewalMonth,baseChoice){
 if(!context||!baseChoice||!baseChoice.tariff_id)return null;
 const month=context.kind==='first'?context.month:Number(renewalMonth);
 if(!Number.isInteger(month)||month<2||month>12)return null;
 const raw=String(baseChoice.amount);
 if(!/^\d+(\.\d{1,2})?$/.test(raw))return null;
 const cents=Math.round(Number(raw)*100);
 if(!Number.isSafeInteger(cents)||cents<=0||cents>999999999999)return null;
 const months=13-month;
 // rev252: arrotondamento diretto all'euro (half-up), senza doppio arrotondamento.
 const numerator=cents*months;
 const calculatedCents=Math.floor((numerator+6)/12); // solo visualizzazione ai centesimi
 const finalCents=Math.floor((numerator+600)/1200)*100;
 // Nessun suggerimento automatico che azzeri la quota o non produca una riduzione.
 if(finalCents<=0||finalCents>=cents)return null;
 const rounded=numerator!==finalCents*12;
 // Mostra più precisione solo se i centesimi nascondono il lato della soglia o la variazione.
 const needsPrecision=rounded&&(calculatedCents===finalCents||Math.floor((calculatedCents+50)/100)*100!==finalCents);
 const calculatedLabel=needsPrecision?new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR',minimumFractionDigits:2,maximumFractionDigits:4}).format(numerator/1200):euro(calculatedCents/100);
 const source=context.kind==='first'?`prima iscrizione del ${dateLabel(context.date)}`:`rinnovo effettivo dichiarato: ${renewalMonths[month-1]} ${context.year}`;
 const applied_amount=(finalCents/100).toFixed(2);
 const reason=rounded?`Riduzione proporzionale – ${source}; ${months}/12 mesi; quota base ${euro(cents/100)}; quota proporzionale ${calculatedLabel}, arrotondata all'euro intero a ${euro(finalCents/100)}.`:`Riduzione proporzionale – ${source}; ${months}/12 mesi; quota base ${euro(cents/100)} → ${euro(finalCents/100)}.`;
 return {id:baseChoice.tariff_id,months,month,original:cents/100,calculated:calculatedCents/100,calculatedLabel,rounded,amount:finalCents/100,discount:(cents-finalCents)/100,applied_amount,reason};
}
function Assignment({year,members,canWrite,refresh}){
 const [member,setMember]=useState('');const [base,setBase]=useState('');const [opts,setOpts]=useState([]);const [reductions,setReductions]=useState({});const [plan,setPlan]=useState(null);const [review,setReview]=useState(null);const [why,setWhy]=useState('');
 const [enrollment,setEnrollment]=useState(null);const [renewalMonth,setRenewalMonth]=useState('');const [proportionalNotice,setProportionalNotice]=useState('');
 const action=useAction();const invalidate=()=>{setReview(null);};
 const currentPlan=plan&&String(plan.member_id)===String(member)&&Number(plan.reference_year)===Number(year)?plan:null;
 const context=enrollmentContext(currentPlan,enrollment,member,year);
 const suggestion=proportionalSuggestion(context,renewalMonth,currentPlan?.base_choices?.find(b=>b.tariff_id===base));
 const args=()=>({p_member_id:member,p_year:year,p_due_date:null,p_base_id:optional(base),p_optional_ids:opts,p_reductions:reductionsPayload(reductions)});
 function reset(){setBase('');setOpts([]);setReductions({});setPlan(null);setReview(null);setEnrollment(null);setRenewalMonth('');setProportionalNotice('');}
 function changeRenewalMonth(value){
  setRenewalMonth(value);setProportionalNotice('');
  if(reductions[base]?.proportional){setReductions(old=>{const next={...old};delete next[base];return next;});invalidate();}
 }
 function applySuggestion(){
  if(!suggestion||action.busy)return;
  setReductions(old=>({...old,[suggestion.id]:{applied_amount:suggestion.applied_amount,reason:suggestion.reason,proportional:true}}));
  setProportionalNotice('');invalidate();
 }
 function changeReductions(fn){
  if(action.busy)return;
  setReductions(old=>{
   const next=fn(old);
   // Se un suggerimento viene modificato a mano, non conservarne una motivazione automatica inesatta.
   for(const id of Object.keys(next))if(old[id]?.proportional&&next[id]!==old[id]){
    const changed={...next[id]};delete changed.proportional;
    if(changed.applied_amount!==old[id].applied_amount&&changed.reason===old[id].reason)changed.reason='';
    next[id]=changed;
   }
   return next;
  });invalidate();setProportionalNotice('');
 }
 async function preview(initial=false){await action.run(async()=>{
  setReview(null);setProportionalNotice('');
  const a=initial?{p_member_id:member,p_year:year,p_due_date:null,p_base_id:null,p_optional_ids:[],p_reductions:[]}:args();
  // Lettura puntuale, solo del socio selezionato. Se indisponibile, non blocca le quote ordinarie/manuali.
  let record=null;
  try{const found=await rows('member_registry','id,enrollment_date',{id:member});if(found.length===1)record=found[0];}catch{record=null;}
  const p=await rpc('tcp_preview_annual_fee',a);
  setEnrollment(record);setPlan(p);if(p.base_id)setBase(p.base_id);
  const freshContext=enrollmentContext(p,record,member,year);
  const freshSuggestion=proportionalSuggestion(freshContext,renewalMonth,p.base_choices?.find(b=>b.tariff_id===p.base_id));
  const generated=initial?[]:Object.entries(reductions).filter(([,v])=>v.proportional);
  if(generated.some(([id,v])=>!freshSuggestion||freshSuggestion.id!==id||freshSuggestion.applied_amount!==v.applied_amount||freshSuggestion.reason!==v.reason)){
   setReductions(old=>{const next={...old};for(const [id] of generated)if(next[id]?.proportional)delete next[id];return next;});
   setProportionalNotice('I dati del suggerimento sono cambiati. Seleziona nuovamente l’agevolazione e ricalcola l’anteprima.');
   return p;
  }
  if(p.ready)setReview({args:a,plan:p,proportionalEnrollment:generated.length?{id:member,date:record.enrollment_date}:null});return p;
 });}
 async function confirm(){await action.run(async()=>{
  if(review.proportionalEnrollment){
   let found=[];try{found=await rows('member_registry','id,enrollment_date',{id:review.proportionalEnrollment.id});}catch{}
   if(found.length!==1||found[0].id!==review.proportionalEnrollment.id||found[0].enrollment_date!==review.proportionalEnrollment.date){
    invalidate();throw new Error('Dati di iscrizione cambiati o non verificabili. Ricalcola l’anteprima.');
   }
  }
  await rpc('tcp_assign_annual_fee',{...review.args,p_expected_preview:review.plan,p_reason:why});reset();setMember('');setWhy('');refresh();
 });}
 return <Panel title="Assegna quota annuale"><AnnualCalendar year={year}/><form className="eco-form" onSubmit={e=>{e.preventDefault();preview(!currentPlan);}}>
  <Select label="Socio" required disabled={action.busy} placeholder="Seleziona socio" options={members.filter(m=>['active','suspended'].includes(m.membership_status)).map(m=>[m.id,m.full_name])} value={member} onChange={e=>{setMember(e.target.value);reset();}}/>
  <p className="eco-muted">Termine di pagamento calcolato automaticamente: data di iscrizione per la prima iscrizione, 31 gennaio per il rinnovo, 31 dicembre dell’anno selezionato se manca la data di iscrizione.</p>
  {currentPlan&&<>
   <Select label="Quota base" disabled={action.busy} placeholder="Seleziona" options={currentPlan.base_choices.map(b=>[b.tariff_id,`${b.name} – ${euro(b.amount)}`])} value={base} onChange={e=>{setBase(e.target.value);setReductions({});invalidate();setProportionalNotice('');}}/>
   {currentPlan.required_supplements.map(s=><p key={s.tariff_id}>Obbligatorio: {s.name} · {euro(s.amount)}</p>)}
   {currentPlan.optional_supplements.map(s=><Check key={s.tariff_id} label={`${s.name} · ${euro(s.amount)}${s.blocked?' (incompatibile)':''}`} disabled={s.blocked||action.busy} checked={opts.includes(s.tariff_id)} onChange={v=>{setOpts(old=>v?[...old,s.tariff_id]:old.filter(x=>x!==s.tariff_id));setReductions({});invalidate();setProportionalNotice('');}}/>)}
   {currentPlan.unavailable_optional?.map(s=><p className="eco-warning" key={s.category_id}>Tariffa mancante: {s.name}</p>)}
   {context?<>
    <p><b>Riduzione proporzionale facoltativa della quota base</b></p>
    {context.kind==='first'?<p className="eco-muted">Prima iscrizione: {dateLabel(context.date)} · {13-context.month} mesi su 12, mese di iscrizione incluso.</p>:<>
     {context.kind==='unknown'&&<p className="eco-muted">Data di iscrizione assente. Indica un mese soltanto se sai che si tratta di un rinnovo effettivo; altrimenti lascia vuoto.</p>}
     <Select label={`Mese effettivo di rinnovo (${year})`} disabled={action.busy} placeholder="Non indicato – nessun suggerimento" options={renewalMonths.map((m,i)=>[String(i+1),m])} value={renewalMonth} onChange={e=>changeRenewalMonth(e.target.value)}/>
     <p className="eco-muted">Indica il mese del rinnovo o della riattivazione, anche se registrato in un altro mese. Non modifica il termine di pagamento.</p>
    </>}
    {suggestion?<>
     <div className="eco-kv"><span>Mesi conteggiati</span><b>{suggestion.months} su 12</b><span>Quota base intera</span><b>{euro(suggestion.original)}</b>{suggestion.rounded&&<><span>Quota proporzionale calcolata</span><b>{suggestion.calculatedLabel}</b></>}<span>Riduzione suggerita</span><b>{euro(suggestion.discount)}</b><span>Quota base proporzionale suggerita</span><b>{euro(suggestion.amount)}</b></div>
     {suggestion.rounded&&<p className="eco-muted">Importo arrotondato all'euro intero più vicino.</p>}
     <button type="button" disabled={action.busy||!currentPlan.components?.some(c=>c.tariff_id===suggestion.id&&c.classification==='base')} onClick={applySuggestion}>Applica quota proporzionale suggerita</button>
     <p className="eco-muted">La scelta è facoltativa. L’applicazione compila la riduzione della sola quota base; puoi modificarla o deselezionarla. Ricalcola l’anteprima prima di confermare. I supplementi non vengono proporzionati.</p>
    </>:<p className="eco-muted">Nessuna riduzione proporzionale disponibile per la selezione corrente. Le agevolazioni manuali restano disponibili.</p>}
   </>:<p className="eco-muted">Suggerimento proporzionale non disponibile: dati di iscrizione non verificabili con l’anteprima. Le agevolazioni manuali restano disponibili.</p>}
   {proportionalNotice&&<p className="eco-warning">{proportionalNotice}</p>}
   {currentPlan.components&&<Reductions items={currentPlan.components.filter(c=>c.tariff_id===base||opts.includes(c.tariff_id)||currentPlan.required_supplements.some(x=>x.tariff_id===c.tariff_id))} values={reductions} setValues={changeReductions}/>}
  </>}
  <button disabled={action.busy}>{currentPlan?'Ricalcola anteprima':'Calcola quota'}</button>
 </form>{review&&currentPlan&&<><p className="eco-ok">Totale {euro(review.plan.total)} · Stato quota: {statuses[review.plan.status]||review.plan.status} · Termine di pagamento {dateLabel(review.plan.due_date)}</p><Table data={review.plan.components} columns={[["Voce",r=>r.tariff_name_snapshot],["Originario",r=>euro(r.original_amount)],["Applicato",r=>euro(r.applied_amount)]]}/><form className="eco-form" onSubmit={e=>{e.preventDefault();confirm();}}><Reason value={why} onChange={setWhy}/><button className="eco-primary" disabled={!canWrite||action.busy}>Conferma assegnazione</button></form></>}<Feedback action={action}/></Panel>;
}
function Adjust({fee,components,canWrite,refresh}){const [red,setRed]=useState({});const [review,setReview]=useState(null);const [why,setWhy]=useState('');const action=useAction();return <Panel title="Agevolazioni dopo assegnazione"><p>{fee.description} · {euro(fee.amount)}</p><form className="eco-form" onSubmit={e=>{e.preventDefault();action.run(async()=>{setReview(null);const p_reductions=reductionsPayload(red);const plan=await rpc('tcp_preview_fee_adjustment',{p_fee_id:fee.id,p_reductions});setReview({plan,p_reductions});});}}><Reductions items={components} values={red} setValues={fn=>{setRed(fn);setReview(null);}} adjust/><button disabled={action.busy||!Object.keys(red).length}>Anteprima riduzione</button></form>{review&&<form className="eco-form" onSubmit={e=>{e.preventDefault();action.run(async()=>{await rpc('tcp_confirm_fee_adjustment',{p_fee_id:fee.id,p_reductions:review.p_reductions,p_expected_preview:review.plan,p_reason:why});setReview(null);refresh();});}}><p>Nuovo dovuto: <b>{euro(review.plan.new_total)}</b> · Eccedenza disponibile {euro(review.plan.excess_available)} · Residuo {euro(review.plan.outstanding)}</p><Reason value={why} onChange={setWhy}/><button disabled={!canWrite||action.busy} className="eco-primary">Conferma riduzione</button></form>}<Feedback action={action}/></Panel>;}
function FeeList({data,year,canWrite,refresh}){const [selected,setSelected]=useState('');const [search,setSearch]=useState('');const fee=data.fees.find(f=>f.id===selected);const name=id=>data.members.find(m=>m.id===id)?.full_name||'Socio non disponibile';return <><Assignment key={year} year={year} members={data.members} canWrite={canWrite} refresh={refresh}/><Panel title="Quote assegnate"><Input label="Cerca socio" value={search} onChange={e=>setSearch(e.target.value)}/><div className="eco-assigned-fees"><Table data={data.fees.filter(f=>name(f.member_id).toLocaleLowerCase('it').includes(search.toLocaleLowerCase('it')))} columns={[["Socio",r=>name(r.member_id)],["Quota",r=>r.description],["Importo",r=>euro(r.amount)],["Validità annuale",r=>r.fee_type==='annual'?(annualCalendar(r.reference_year)?.end||'—'):'—'],["Rinnovo successivo",r=>r.fee_type==='annual'?(annualCalendar(r.reference_year)?.renewal||'—'):'—'],["Termine pagamento",r=>dateLabel(r.due_date)],["Stato quota",r=>statuses[r.status]||r.status],['',r=><button type="button" onClick={()=>setSelected(r.id)}>Dettaglio</button>]]}/></div></Panel>{fee&&<><Panel title="Componenti quota"><Table data={data.components.filter(c=>c.fee_id===fee.id)} columns={[["Voce",r=>r.tariff_name_snapshot],["Originario",r=>euro(r.original_amount)],["Applicato",r=>euro(r.applied_amount)],["Motivo",r=>r.reduction_reason||'—']]}/></Panel><Adjust key={fee.id} fee={fee} components={data.components.filter(c=>c.fee_id===fee.id)} canWrite={canWrite} refresh={refresh}/></>}</>;}
export default function EconomicFees({year,canWrite,refresh}){const data=useLoad(async()=>{const [members,fees,components]=await Promise.all([rows('member_registry','id,full_name,membership_status',{},['full_name','id']),rows('member_fees','*',{reference_year:year}),rows('member_fee_components','*')]);return {members,fees,components};},[year]);return <Load state={data}>{v=><FeeList data={v} year={year} canWrite={canWrite} refresh={()=>{data.reload();refresh();}}/>}</Load>;}
