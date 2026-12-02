import React, {useState} from 'react';
import { Wallet } from 'lucide-react';
import {requireSuper,rpc,romeYear,useLoad,writesEnabled} from './economicApi';
import EconomicDashboard,{Load} from './EconomicDashboard';
import EconomicTariffs from './EconomicTariffs';
import EconomicFees from './EconomicFees';
import EconomicPayments from './EconomicPayments';
import EconomicTransactions from './EconomicTransactions';
import EconomicReports from './EconomicReports';
import EconomicSettings from './EconomicSettings';
import './economic.css';
const sections=[['dashboard','Riepilogo'],['tariffs','Tariffario'],['fees','Quote soci'],['payments','Pagamenti e rimborsi'],['transactions','Entrate, uscite e movimenti'],['reports','Rendiconto'],['settings','Impostazioni']];
function Authorized(){
 const [year,setYear]=useState(romeYear()); const [tab,setTab]=useState('dashboard');
 const report=useLoad(()=>rpc('tcp_economic_annual_report',{p_year:year}),[year]);
 const props={year,report,refresh:report.reload,canWrite:writesEnabled && !report.loading && !report.error && report.data?.reference_year===year};
 const Component={dashboard:EconomicDashboard,tariffs:EconomicTariffs,fees:EconomicFees,payments:EconomicPayments,transactions:EconomicTransactions,reports:EconomicReports,settings:EconomicSettings}[tab];
 return <><header className="eco-header"><div><small>AREA RISERVATA · SUPER ADMIN</small><h2><Wallet size={24}/> Gestione economica</h2></div><label>Anno <select aria-label="Anno contabile" value={year} onChange={e=>setYear(Number(e.target.value))}>{Array.from({length:romeYear()+2-1900},(_,i)=>romeYear()+1-i).map(y=><option key={y} value={y}>{y}</option>)}</select></label></header>
 {!writesEnabled&&<p className="eco-warning">Versione di verifica: consultazione e anteprime. Scritture disabilitate. Non usare dati reali per il collaudo.</p>}
 <nav className="eco-tabs" aria-label="Sezioni economiche">{sections.map(([id,label])=><button type="button" key={id} aria-current={tab===id?'page':undefined} onClick={()=>setTab(id)}>{label}</button>)}</nav>
 <Component key={`${tab}-${year}`} {...props} {...(tab==='dashboard'?{onNavigate:setTab}:{})}/></>;
}
function Gate(){const auth=useLoad(requireSuper,[]);return <section className="tcp-economic"><Load state={auth}>{()=><Authorized/>}</Load></section>;}
export default function EconomicManagement({profile}){return profile?.role==='super_admin'&&profile?.status==='active'?<Gate key={profile.id}/>:null;}
