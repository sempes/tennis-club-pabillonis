import { useEffect, useRef, useState } from 'react';
import { configured, supabase } from '../supabase';

// Deliberately disabled by default: enable ONLY in an isolated test build.
export const writesEnabled = configured && import.meta.env.VITE_TCP_ECONOMIC_TEST_WRITES === 'true';
export const romeDate = () => new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export const romeYear = () => Number(romeDate().slice(0,4));
export const euro = value => value == null ? '—' : new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(Number(value));
export const dateLabel = value => !value ? '—' : /^\d{4}-\d\d-\d\d$/.test(value) ? value.split('-').reverse().join('/') : new Intl.DateTimeFormat('it-IT',{timeZone:'Europe/Rome',dateStyle:'short',timeStyle:'short'}).format(new Date(value));
export const channels = {cash:'Cassa',bank:'Banca',pos_pending:'POS in attesa'};
export const methods = {cash:'Contanti',bank_transfer:'Bonifico',pos:'POS'};
export const statuses = {due:'Da pagare',overdue:'Pagamento scaduto',partially_paid:'Parziale',paid:'Pagata',waived:'Esente',free:'Gratuita',cancelled:'Annullata',pending:'In attesa',completed:'Completato',settled:'Accreditato',pending_settlement:'In attesa di accredito',not_applicable:'Non applicabile'};
export const feeTypes = {annual:'Annuale',enrollment:'Iscrizione',course:'Corso',tournament:'Torneo',family:'Famiglia',other:'Altro'};
export const optional = s => String(s ?? '').trim() || null;
export function money(value, {negative=false, zero=false}={}) {
  const text=String(value).trim();
  if(!/^-?\d+(\.\d{1,2})?$/.test(text)) throw new Error('Inserire un importo con al massimo due decimali.');
  const n=Number(text);
  if(!Number.isFinite(n)||Math.abs(n)>9999999999.99||(!negative&&n<0)||(!zero&&n===0)) throw new Error('Importo non valido.');
  return n;
}
const messages={super_admin_required:'Accesso riservato al Super Amministratore attivo.',economic_year_closed:'Esercizio chiuso: operazione non consentita.',preview_changed:'I dati sono cambiati. Ricalcolare l’anteprima.',year_report_changed:'Rendiconto cambiato: ricaricare prima di confermare.',year_not_ended:'L’esercizio non è ancora terminato.',year_pending_reconciliation:'Riconciliare POS e rimborsi prima della chiusura.',year_ledger_inconsistent:'Il libro dei movimenti non risulta coerente.',year_opening_or_order_invalid:'Verificare apertura e ordine degli esercizi.',year_opening_mismatch:'Saldi iniziali non coerenti.',initial_year_locked_or_earlier_movements:'Apertura non modificabile per questo esercizio.',annual_fee_already_assigned:'Quota annuale già assegnata.',category_rule_missing:'Configurare le regole per le categorie del socio.',annual_base_missing:'Configurare una tariffa base annuale.',invalid_or_incompatible_optional:'Supplemento non disponibile o incompatibile.',refund_exceeds_available:'Importo superiore all’eccedenza rimborsabile.',refund_blocks_reversal:'Un rimborso impedisce lo storno.',full_pending_pos_refund_not_supported:'Rimborso integrale POS prima dell’accredito non disponibile.',refund_blocks_pos_settlement:'Verificare i rimborsi prima dell’accredito.'};
export const errorText = err => messages[err?.message] || err?.message || 'Operazione non riuscita.';
// Only the new deletion flow uses these translations; existing error handling is unchanged.
export function tariffDeleteError(err){
  const deletionMessages={tariff_already_used:'Tariffa già utilizzata: non può essere eliminata. Puoi disattivarla.',tariff_usage_unverifiable:'Impossibile verificare con certezza lo storico o i movimenti economici: eliminazione non consentita.',tariff_changed:'La tariffa è cambiata. Chiudi la finestra e ricarica il tariffario.',tariff_not_found:'Tariffa non trovata. Ricarica il tariffario.',invalid_tariff_delete:'Dati di eliminazione non validi.',reason_required:'Inserisci il motivo dell’eliminazione.',read_committed_required:'Operazione non disponibile nella transazione corrente.'};
  return new Error(err?.code==='55P03'?'Tariffario o dati contabili temporaneamente occupati. Riprova dopo aver verificato lo storico.':deletionMessages[err?.message]||messages[err?.message]||'Eliminazione non confermata. Verifica lo storico e ricarica il tariffario.');
}
export async function requireSuper() {
  if(!supabase) throw new Error('Connessione non configurata.');
  const {data,error}=await supabase.rpc('is_super_admin');
  if(error) throw error;
  if(data!==true) throw new Error('super_admin_required');
}
const readRPC = new Set(['tcp_economic_annual_report','tcp_preview_annual_fee','tcp_preview_fee_adjustment']);
const writeRPC = new Set(['tcp_save_economic_tariff','tcp_delete_economic_tariff','tcp_save_economic_category_rule','tcp_set_economic_category_incompatibility','tcp_assign_annual_fee','tcp_confirm_fee_adjustment','register_member_payment','register_payment_reversal','confirm_pos_settlement','tcp_request_refund','tcp_confirm_refund','tcp_cancel_refund','tcp_register_manual_movement','tcp_reverse_manual_movement','tcp_register_internal_transfer','tcp_reverse_internal_transfer','tcp_set_initial_balances','tcp_close_economic_year','tcp_reopen_economic_year']);
export async function rpc(name,args) {
  if(!readRPC.has(name)&&!writeRPC.has(name)) throw new Error('RPC non prevista.');
  if(writeRPC.has(name)&&!writesEnabled) throw new Error('Scritture disabilitate nella build di verifica.');
  await requireSuper();
  const {data,error}=await supabase.rpc(name,args);
  if(error) throw error;
  return data;
}
const tables = new Set(['economic_tariffs','economic_category_rules','economic_category_incompatibilities','member_categories','member_registry','member_fees','member_fee_components','member_payments','economic_payment_reversals','economic_receipts','economic_refunds','economic_pos_settlements','economic_pos_settlement_payments','economic_income','economic_expenses','economic_movements','economic_internal_transfers','economic_year_reports','economic_year_closures','economic_opening_balances','economic_club_settings','economic_club_settings_history']);
// Ordered pages; no silent default 1000-row truncation. Only requested columns.
export async function rows(table,columns,filters={},order=['id']) {
  if(!tables.has(table)) throw new Error('Tabella non prevista.');
  await requireSuper();
  const out=[];
  for(let offset=0;;offset+=250){
    let q=supabase.from(table).select(columns);
    for(const [key,value] of Object.entries(filters)) q=q.eq(key,value);
    for(const key of order) q=q.order(key,{ascending:true});
    const {data,error}=await q.range(offset,offset+249);
    if(error) throw error;
    out.push(...data);
    if(data.length<250) return out;
  }
}
export async function saveSettings(payload){
  if(!writesEnabled) throw new Error('Scritture disabilitate nella build di verifica.');
  await requireSuper();
  const {data,error}=await supabase.from('economic_club_settings').upsert({id:1, ...payload},{onConflict:'id'}).select('id').single();
  if(error) throw error;
  return data;
}
export function useLoad(loader, deps){
  const [state,setState]=useState({loading:true,data:null,error:null});
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let live=true;
    setState({loading:true,data:null,error:null});
    Promise.resolve().then(loader).then(data=>{if(live)setState({loading:false,data,error:null});},error=>{if(live)setState({loading:false,data:null,error});});
    return ()=>{live=false;};
  },[...deps,revision]);
  return {...state,reload:()=>setRevision(n=>n+1)};
}
// No automatic retries. Ambiguous non-idempotent outcomes require manual reconciliation.
export function useAction(onSuccess){
  const lock=useRef(false); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(''); const [failed,setFailed]=useState(false); const [uncertain,setUncertain]=useState(false);
  async function run(fn,{nonIdempotent=false}={}){
    if(lock.current||uncertain) return undefined;
    lock.current=true; setBusy(true); setMessage('');setFailed(false);
    try{const result=await fn();setMessage('Operazione confermata dal server.');onSuccess?.(result);return result;}
    catch(error){setFailed(true);setMessage(errorText(error));if(nonIdempotent){setUncertain(true);setMessage(errorText(error)+' Verificare lo storico prima di ripetere l’operazione: nessun retry automatico.');}return undefined;}
    finally{lock.current=false;setBusy(false);}
  }
  return {run,busy,message,failed,uncertain,acknowledge:()=>{setUncertain(false);setMessage('');}};
}
// Explicit Europe/Rome civil time. Reject nonexistent or ambiguous time unless offset chosen.
export function romeTimestamp(value,offset){
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(value)||!['+01:00','+02:00'].includes(offset)) throw new Error('Indicare data, ora e offset effettivi di Roma.');
  const canonical=value.length===16?value+':00':value;
  const instant=new Date(canonical+offset);
  if(!Number.isFinite(instant.getTime())) throw new Error('Data o ora non valida.');
  const parts=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(instant).replace(' ','T');
  if(parts!==canonical||instant.getTime()>Date.now()) throw new Error('Data futura o offset non coerente con l’ora italiana.');
  return instant.toISOString();
}
export const newId=()=>crypto.randomUUID();
