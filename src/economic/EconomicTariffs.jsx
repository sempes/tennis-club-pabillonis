import React,{useEffect,useRef,useState} from 'react';
import {rows,rpc,useLoad,useAction,euro,money,feeTypes,optional,tariffDeleteError} from './economicApi';
import {Panel,Load,Table,Input,Select,Check,Reason,Feedback} from './EconomicDashboard';
const normalizeNonannualTariffName=value=>value.replace(/^[\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+|[\u0009-\u000D\u0020\u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]+$/g,'');
const blank={id:null,category_id:'',fee_type:'annual',generic_name:'',description:'',amount:'',active:true,is_universal_supplement:false};
// rev207: native modal scoped to the tariff screen; no writes on opening or closing.
function TariffDialog({title,year,busy,onClose,children}){
 const ref=useRef(null);
 useEffect(()=>{
  const dialog=ref.current;
  dialog.showModal();
  return ()=>{if(dialog.open)dialog.close();};
 },[]);
 return <dialog ref={ref} className="eco-tariff-dialog" aria-labelledby="eco-tariff-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
  <div className="eco-tariff-dialog-heading"><div><p className="eco-muted">Tariffario · {year}</p><h3 id="eco-tariff-dialog-title">{title}</h3></div><button type="button" aria-label="Chiudi finestra" disabled={busy} onClick={onClose}>×</button></div>
  {children}
 </dialog>;
}
function Editor({year,data,canWrite,refresh}){
 const [t,setT]=useState(blank);const [why,setWhy]=useState('');const [rule,setRule]=useState({category:'',kind:'base',required:false});const [ruleWhy,setRuleWhy]=useState('');const [pair,setPair]=useState({a:'',b:'',enabled:true});const [pairWhy,setPairWhy]=useState('');
 const [dialog,setDialog]=useState(null);
 const [original,setOriginal]=useState(null);const [deleteWhy,setDeleteWhy]=useState('');
 const dangerStyle={backgroundColor:'#b91c1c',borderColor:'#b91c1c',color:'#fff'};
 const action=useAction(()=>{setDialog(null);refresh();});const disabled=!canWrite||action.busy;
 const cats=data.cats.map(c=>[c.id,c.name+(c.active?'':' (inattiva)')]);const name=id=>data.cats.find(c=>c.id===id)?.name||'Categoria non disponibile';
 const nonannualGeneric=t.fee_type!=='annual'&&!t.category_id;
 const change=(key,value)=>setT(prev=>{const next={...prev,[key]:value};if(next.fee_type!=='annual'||next.category_id)next.is_universal_supplement=false;return next;});
 const close=()=>{if(!action.busy){setDialog(null);if(dialog==='delete'&&action.uncertain)refresh();}};
 const beginDelete=()=>{if(disabled||!original||original.id!==t.id||original.reference_year!==year)return;setDeleteWhy('');action.acknowledge();setDialog('delete');};
 const cancelDelete=()=>{if(action.busy)return;if(action.uncertain){close();return;}action.acknowledge();setDeleteWhy('');setDialog('tariff');};
 const confirmDelete=e=>{e.preventDefault();if(disabled||action.uncertain||!original||original.id!==t.id||original.reference_year!==year||!deleteWhy.trim())return;
  action.run(async()=>{try{const result=await rpc('tcp_delete_economic_tariff',{p_id:original.id,p_year:original.reference_year,p_expected:original,p_reason:deleteWhy.trim()});if(result?.deleted!==true||result.id!==original.id)throw new Error('invalid_delete_response');return result;}catch(err){throw tariffDeleteError(err);}},{nonIdempotent:true});
 };
 const open=(kind)=>{if(action.busy)return;action.acknowledge();setDialog(kind);};
 const newTariff=()=>{setOriginal(null);setDeleteWhy('');setT(blank);setWhy('');open('tariff');};
 const editTariff=r=>{setOriginal({...r});setDeleteWhy('');setT({...r,category_id:r.category_id||'',generic_name:r.generic_name||'',amount:String(r.amount),is_universal_supplement:r.is_universal_supplement===true});setWhy('');open('tariff');};
 const newRule=()=>{setRule({category:'',kind:'base',required:false});setRuleWhy('');open('rule');};
 const editRule=r=>{setRule({category:r.category_id,kind:r.classification,required:r.is_required});setRuleWhy('');open('rule');};
 const newPair=()=>{setPair({a:'',b:'',enabled:true});setPairWhy('');open('pair');};
 const removePair=r=>{setPair({a:r.category_a_id,b:r.category_b_id,enabled:false});setPairWhy('');open('pair');};
 return <div className="eco-tariff-page">
  <Panel title="Tariffe dell’anno">
   <div className="eco-tariff-heading"><p className="eco-muted">Consulta gli importi del {year}. Per aggiungere o modificare una tariffa, apri la finestra dedicata.</p><button type="button" className="eco-primary" disabled={action.busy} onClick={newTariff}>+ Nuova tariffa</button></div>
   <Table data={data.tariffs} columns={[["Tariffa",r=>r.generic_name||r.category_name_snapshot||r.description],["Tipo",r=>feeTypes[r.fee_type]||r.fee_type],["Importo",r=>euro(r.amount)],["Attiva",r=>r.active?'Sì':'No'],['',r=><button type="button" disabled={action.busy} onClick={()=>editTariff(r)}>Modifica</button>]]}/>
  </Panel>
  <details className="eco-tariff-advanced">
   <summary>Regole avanzate delle quote</summary><p className="eco-muted">Configura le categorie base, i supplementi e le combinazioni non consentite.</p>
   {!cats.length&&<p className="eco-warning">Nessuna categoria disponibile. Le regole richiedono categorie già configurate nell’anagrafica.</p>}
   <Panel title="Regole categorie"><div className="eco-tariff-heading"><p className="eco-muted">Indica se una categoria è base o supplementare.</p><button type="button" disabled={action.busy} onClick={newRule}>+ Nuova regola</button></div>
    <Table data={data.rules} columns={[["Categoria",r=>name(r.category_id)],["Classificazione",r=>r.classification==='base'?'Base':'Supplemento'],['Obbligatorio',r=>r.is_required?'Sì':'No'],['',r=><button type="button" disabled={action.busy} onClick={()=>editRule(r)}>Modifica</button>]]}/>
   </Panel>
   <Panel title="Incompatibilità supplementi"><div className="eco-tariff-heading"><p className="eco-muted">Indica quali due categorie supplementari non possono essere abbinate.</p><button type="button" disabled={action.busy} onClick={newPair}>+ Nuova incompatibilità</button></div>
    <Table data={data.pairs} columns={[["Categoria A",r=>name(r.category_a_id)],["Categoria B",r=>name(r.category_b_id)],['',r=><button type="button" disabled={action.busy} onClick={()=>removePair(r)}>Rimuovi</button>]]}/>
   </Panel>
  </details>
  {dialog&&<TariffDialog title={dialog==='delete'?'Conferma eliminazione tariffa':dialog==='tariff'?(t.id?'Modifica tariffa':'Nuova tariffa'):dialog==='rule'?'Regola categoria':pair.enabled?'Incompatibilità supplementi':'Rimuovi incompatibilità'} year={year} busy={action.busy} onClose={close}>
   {!canWrite&&<p className="eco-warning">Consultazione: scritture non disponibili.</p>}
   {dialog==='tariff'&&<form className="eco-form" onSubmit={e=>{e.preventDefault();if(disabled)return;action.run(async()=>{const description=nonannualGeneric?normalizeNonannualTariffName(t.description):t.description;if(nonannualGeneric&&!description)throw new Error('Inserisci il nome della tariffa.');try{await rpc('tcp_save_economic_tariff',{p_id:t.id,p_year:year,p_category_id:optional(t.category_id),p_fee_type:t.fee_type,p_generic_name:t.fee_type==='annual'&&!t.category_id?optional(t.generic_name):null,p_description:description,p_amount:money(t.amount,{zero:true}),p_active:t.active,p_reason:why,p_is_universal_supplement:t.fee_type==='annual'&&!t.category_id&&t.is_universal_supplement===true});}catch(err){if(nonannualGeneric&&err?.code==='23505'&&err?.message?.includes('economic_tariffs_nonannual_generic_description_uidx'))throw new Error('Esiste già una tariffa con questo nome, per lo stesso anno e tipo, anche se inattiva.');if(nonannualGeneric&&err?.code==='23514'&&err?.message?.includes('economic_tariffs_nonannual_generic_description_check'))throw new Error('Inserisci il nome della tariffa.');throw err;}setT(blank);setWhy('');});}}><div className="eco-fields"><Select label="Tipo" options={Object.entries(feeTypes)} value={t.fee_type} onChange={e=>change('fee_type',e.target.value)}/><Select label="Categoria (facoltativa)" placeholder="Generica" options={cats} value={t.category_id} onChange={e=>change('category_id',e.target.value)}/>{t.fee_type==='annual'&&!t.category_id&&<Input label="Nome tariffa generica" required value={t.generic_name} onChange={e=>change('generic_name',e.target.value)}/>}<Input label={nonannualGeneric?'Nome tariffa':'Descrizione'} required={!nonannualGeneric} aria-required={nonannualGeneric?true:undefined} value={t.description} onChange={e=>change('description',e.target.value)}/><Input label="Importo (€)" type="number" min="0" step="0.01" required value={t.amount} onChange={e=>change('amount',e.target.value)}/></div>{t.fee_type==='annual'&&!t.category_id&&<Check label="Supplemento universale facoltativo" checked={t.is_universal_supplement} onChange={v=>change('is_universal_supplement',v)}/>}<Check label="Tariffa attiva" checked={t.active} onChange={v=>change('active',v)}/><Reason value={why} onChange={setWhy}/><Feedback action={action}/><div className="eco-tariff-footer">{t.id&&<button type="button" style={{...dangerStyle,marginRight:'auto'}} disabled={disabled} onClick={beginDelete}>Elimina tariffa</button>}<button type="button" disabled={action.busy} onClick={close}>Annulla</button><button type="submit" className="eco-primary" disabled={disabled}>Salva tariffa</button></div></form>}
   {dialog==='delete'&&original&&<form className="eco-form" onSubmit={confirmDelete}>
    <p><strong>{original.generic_name||original.category_name_snapshot||original.description}</strong> · {original.reference_year} · {euro(original.amount)}</p>
    <p className="eco-warning">L’eliminazione è definitiva e consentita soltanto se la tariffa non è mai stata utilizzata. Le modifiche non salvate non saranno applicate.</p>
    <Input label="Motivo dell’eliminazione (obbligatorio)" required value={deleteWhy} onChange={e=>setDeleteWhy(e.target.value)}/>
    {action.message&&<p role="status" className={action.failed?'eco-error':'eco-ok'}>{action.message}</p>}
    <div className="eco-tariff-footer"><button type="button" disabled={action.busy} onClick={cancelDelete}>{action.uncertain?'Chiudi e ricarica':'Annulla'}</button><button type="submit" style={dangerStyle} disabled={disabled||action.uncertain||!deleteWhy.trim()}>Conferma eliminazione</button></div>
   </form>}
   {dialog==='rule'&&<form className="eco-form" onSubmit={e=>{e.preventDefault();if(disabled)return;action.run(()=>rpc('tcp_save_economic_category_rule',{p_year:year,p_category_id:rule.category,p_classification:rule.kind,p_is_required:rule.kind==='supplement'&&rule.required,p_reason:ruleWhy}));}}><Select label="Categoria" required placeholder="Seleziona" options={cats} value={rule.category} onChange={e=>setRule({...rule,category:e.target.value})}/><Select label="Classificazione" options={[["base","Base"],["supplement","Supplemento"]]} value={rule.kind} onChange={e=>setRule({...rule,kind:e.target.value,required:false})}/>{rule.kind==='supplement'&&<Check label="Supplemento obbligatorio" checked={rule.required} onChange={v=>setRule({...rule,required:v})}/>}<Reason value={ruleWhy} onChange={setRuleWhy}/><Feedback action={action}/><div className="eco-tariff-footer"><button type="button" disabled={action.busy} onClick={close}>Annulla</button><button type="submit" className="eco-primary" disabled={disabled}>Salva regola</button></div></form>}
   {dialog==='pair'&&<form className="eco-form" onSubmit={e=>{e.preventDefault();if(disabled)return;action.run(()=>rpc('tcp_set_economic_category_incompatibility',{p_year:year,p_category_a:pair.a,p_category_b:pair.b,p_enabled:pair.enabled,p_reason:pairWhy}));}}><div className="eco-fields">{['a','b'].map(k=><Select key={k} label={`Categoria ${k.toUpperCase()}`} required placeholder="Seleziona" options={cats} value={pair[k]} onChange={e=>setPair({...pair,[k]:e.target.value})}/>)}</div><Check label="Incompatibilità attiva" checked={pair.enabled} onChange={v=>setPair({...pair,enabled:v})}/><Reason value={pairWhy} onChange={setPairWhy}/><Feedback action={action}/><div className="eco-tariff-footer"><button type="button" disabled={action.busy} onClick={close}>Annulla</button><button type="submit" className="eco-primary" disabled={disabled}>Salva incompatibilità</button></div></form>}
  </TariffDialog>}
 </div>;
}
export default function EconomicTariffs({year,canWrite,refresh}){
 const data=useLoad(async()=>{const [cats,tariffs,rules,pairs]=await Promise.all([rows('member_categories','id,name,active',{},['name','id']),rows('economic_tariffs','*',{reference_year:year}),rows('economic_category_rules','*',{reference_year:year},['category_id']),rows('economic_category_incompatibilities','*',{reference_year:year},['category_a_id','category_b_id'])]);return {cats,tariffs,rules,pairs};},[year]);
 return <Load state={data}>{v=><Editor year={year} data={v} canWrite={canWrite} refresh={()=>{data.reload();refresh();}}/>}</Load>;
}
