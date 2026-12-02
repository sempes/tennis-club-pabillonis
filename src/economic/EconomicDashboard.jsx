import React from 'react';
import { euro, channels, errorText, dateLabel } from './economicApi';
export function Panel({title,children}){return <section className="eco-panel"><h3>{title}</h3>{children}</section>;}
export function Field({label,children}){return <label className="eco-field"><span>{label}</span>{children}</label>;}
export function Input({label,...props}){return <Field label={label}><input {...props}/></Field>;}
export function Select({label,options,placeholder,...props}){return <Field label={label}><select {...props}>{placeholder&&<option value="">{placeholder}</option>}{options.map(([value,text])=><option key={value} value={value}>{text}</option>)}</select></Field>;}
export function Check({label,checked,onChange,disabled}){return <label className="eco-check"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)} disabled={disabled}/>{label}</label>;}
export function Load({state,children}){return state.loading?<p role="status">Caricamento…</p>:state.error?<div className="eco-error" role="alert">{errorText(state.error)} <button type="button" onClick={state.reload}>Riprova lettura</button></div>:children(state.data);}
export function Feedback({action}){return <>{action.message&&<p role="status" className={action.failed?'eco-error':'eco-ok'}>{action.message}</p>}{action.uncertain&&<button type="button" onClick={()=>{if(window.confirm('Hai controllato lo storico e verificato che non si rischia una doppia registrazione?'))action.acknowledge();}}>Ho verificato lo storico</button>}</>;}
export function Table({columns,data}){return data.length?<div className="eco-table-wrap"><table><thead><tr>{columns.map(([label])=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>{data.map((r,i)=><tr key={r.id||`${r.reference_year}-${r.category_id||r.category_a_id||i}-${r.category_b_id||''}`}>{columns.map(([label,get])=><td key={label}>{get(r)}</td>)}</tr>)}</tbody></table></div>:<p className="eco-muted">Nessun dato presente.</p>;}
export function Reason({value,onChange}){return <Input label="Motivo obbligatorio" required value={value} onChange={e=>onChange(e.target.value)}/>;}
export function ReportSummary({report:r}){return <><div className="eco-metrics">{Object.entries(channels).map(([key,label])=><div key={key}><span>{label}</span><strong>{euro(r.channels?.[key]?.closing)}</strong></div>)}<div><span>Risultato economico</span><strong>{euro(r.result)}</strong></div></div><p className="eco-muted">{r.status==='closed'?`Esercizio chiuso · versione ${r.version} · ${dateLabel(r.closed_at)}`:r.provisional?'Esercizio aperto · saldi provvisori':'Esercizio aperto'}</p>{!r.opening_configured&&<p className="eco-warning">Saldi iniziali non configurati. Non considerare i saldi definitivi.</p>}{(!r.pos_reconciled||!r.ledger_integrity)&&<p className="eco-warning">{!r.pos_reconciled?'POS non riconciliato. ':''}{!r.ledger_integrity?'Libro contabile non coerente.':''}</p>}<div className="eco-kv"><span>Incassi soci netti</span><b>{euro(r.net_member_receipts)}</b><span>Altre entrate</span><b>{euro(r.other_income)}</b><span>Uscite</span><b>{euro(r.expenses)}</b><span>Commissioni POS</span><b>{euro(r.pos_commissions)}</b><span>Liquidità cassa + banca</span><b>{euro(r.liquid_total)}</b><span>Rimborsi pendenti</span><b>{r.pending_refunds}</b><span>POS pendenti</span><b>{r.pending_pos}</b></div></>;}
// Only presentation: the annual report and its existing server-side rules are unchanged.
function total(a,b){
  if(a==null||b==null||!Number.isFinite(Number(a))||!Number.isFinite(Number(b)))return null;
  return (Math.round(Number(a)*100)+Math.round(Number(b)*100))/100;
}
function HomeMetric({label,value,description,tone}){
  return <div className="eco-home-metric" data-tone={tone}><span>{label}</span><strong>{euro(value)}</strong>{description&&<small>{description}</small>}</div>;
}
function HomeLink({title,description,target,onNavigate}){
  return <button type="button" className="eco-home-link" onClick={()=>onNavigate(target)}><span><b>{title}</b><small>{description}</small></span><span aria-hidden="true">›</span></button>;
}
function HomeReport({r,onNavigate}){
  const closed=r.status==='closed';
  return <>
    <div className="eco-home-heading"><div><h3>Situazione economica {r.reference_year}</h3><p className="eco-muted">{closed?`Esercizio chiuso · versione ${r.version} · ${dateLabel(r.closed_at)}`:r.provisional?'Esercizio aperto · saldi provvisori':'Esercizio aperto'}</p></div><button type="button" onClick={()=>onNavigate('reports')}>Apri rendiconto</button></div>
    {!r.opening_configured&&<div className="eco-warning"><b>Saldi iniziali non configurati</b><p>I valori sono provvisori: non rappresentano saldi definitivi. Per iniziare, verifica i saldi al 1° gennaio dell’anno di avvio.</p><button type="button" onClick={()=>onNavigate('reports')}>Apri rendiconto e saldi iniziali</button></div>}
    {(!r.pos_reconciled||!r.ledger_integrity)&&<p className="eco-warning" role="alert">{!r.pos_reconciled?'POS non riconciliato. ':''}{!r.ledger_integrity?'Libro contabile non coerente.':''}</p>}
    <div className="eco-home-balance"><div className="eco-home-balance-total"><span>Disponibilità{r.provisional||!r.opening_configured?' provvisoria':''} · cassa + banca</span><strong>{euro(r.liquid_total)}</strong><small>Non comprende gli importi POS in attesa di accredito.</small></div><div className="eco-home-grid eco-home-grid-two"><HomeMetric label="Contanti in cassa" value={r.channels?.cash?.closing}/><HomeMetric label="Conto bancario" value={r.channels?.bank?.closing}/></div></div>
    <div className="eco-home-grid eco-home-grid-four">
      <HomeMetric label="Entrate nette dell’anno" value={total(r.net_member_receipts,r.other_income)} description="Incassi soci netti + altre entrate" tone="income"/>
      <HomeMetric label="Uscite dell’anno" value={total(r.expenses,r.pos_commissions)} description="Spese + commissioni POS" tone="expense"/>
      <HomeMetric label="Risultato economico" value={r.result} description="Entrate nette meno uscite"/>
      <HomeMetric label="POS da accreditare" value={r.channels?.pos_pending?.closing} description="Non ancora disponibile in banca"/>
    </div>
    <details className="eco-home-details"><summary>Dettaglio degli importi</summary><div className="eco-kv"><span>Incassi soci netti</span><b>{euro(r.net_member_receipts)}</b><span>Altre entrate</span><b>{euro(r.other_income)}</b><span>Spese (escluse commissioni POS)</span><b>{euro(r.expenses)}</b><span>Commissioni POS</span><b>{euro(r.pos_commissions)}</b></div></details>

  </>;
}
function HomePending({r,onNavigate}){
  const closed=r.status==='closed';
  return (
    <section className="eco-panel eco-home-pending" aria-label="Operazioni in attesa"><h3>Da verificare</h3><p className="eco-muted">{closed?'Dati dello storico di chiusura.':'Pendenze rilevanti per l’esercizio selezionato.'}</p><div className="eco-home-pending-grid"><div className="eco-home-pending-row"><span>Pagamenti POS in attesa</span><b>{r.pending_pos??'—'}</b></div><div className="eco-home-pending-row"><span>Rimborsi in attesa</span><b>{r.pending_refunds??'—'}</b></div></div><button type="button" onClick={()=>onNavigate('payments')}>Apri pagamenti, rimborsi e POS</button></section>
  );
}
export default function EconomicDashboard({year,report,onNavigate}){
  return <div className="eco-home">
    <section className="eco-panel eco-home-summary" aria-label="Riepilogo economico"><Load state={report}>{r=>r?.reference_year===year?<HomeReport r={r} onNavigate={onNavigate}/>:<p role="status">Caricamento dell’anno selezionato…</p>}</Load></section>
    <section className="eco-panel eco-home-actions"><h3>Operazioni rapide</h3><p className="eco-muted">Apri una sezione senza registrare dati.</p><div className="eco-home-grid eco-home-action-grid">
      <HomeLink title="Assegna quota a un socio" description="Calcola e consulta le quote" target="fees" onNavigate={onNavigate}/>
      <HomeLink title="Registra pagamento socio" description="Incassi e ricevute" target="payments" onNavigate={onNavigate}/>
      <HomeLink title="Registra entrata o spesa" description="Entrate, uscite e trasferimenti" target="transactions" onNavigate={onNavigate}/>
      <HomeLink title="Gestisci le tariffe" description="Importi e regole delle quote" target="tariffs" onNavigate={onNavigate}/>
    </div></section>
    {!report.loading&&!report.error&&report.data?.reference_year===year&&<HomePending r={report.data} onNavigate={onNavigate}/>}
  </div>;
}
