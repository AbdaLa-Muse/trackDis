/* TradeFlow Master Payout Ledger — separate from trades, returns, cycles and weekly report uploads. */
(()=>{'use strict';
const $=s=>document.querySelector(s), rows={value:[],loaded:false,error:'',weekStart:null};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(n)||0);
const localKey=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const addDays=(date,n)=>{const d=new Date(`${date}T12:00:00`);d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const monday=date=>{const d=new Date(`${date}T12:00:00`);return addDays(date,-((d.getDay()+6)%7))};
const dateLabel=d=>{const x=new Date(`${d}T12:00:00`);return Number.isNaN(x.getTime())?d:new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(x)};
const getToken=()=>sessionStorage.getItem('tradeflow_cloud_session_v1')||'';
async function rpc(name,payload={}){
 const config=window.TRADEFLOW_CONFIG||{},token=getToken();if(!token)throw new Error('Unlock TradeFlow first.');
 const url=`${String(config.SUPABASE_URL||'').replace(/\/$/,'')}/rest/v1/rpc/${name}`;
 let response;try{response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json','apikey':config.SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({p_token:token,...payload})})}catch{throw new Error('Could not contact payout service.')}
 const data=await response.json().catch(()=>null);if(!response.ok)throw new Error(data?.message||data?.error||`Payout service error (${response.status})`);return data;
}
function eligibleAccounts(){return (window.tradeflowPayoutAccounts?.()||[]).filter(a=>a.active!==false&&a.account_stage==='master')}
const account=id=>(window.tradeflowPayoutAccounts?.()||[]).find(a=>a.id===id);
const total=id=>Math.round(rows.value.filter(r=>r.account_id===id).reduce((s,r)=>s+Number(r.amount||0),0)*100)/100;
window.tradeflowPayoutTotal=total;
function notice(text,err=false){const n=$('#weeklyPayoutsNotice');if(n){n.textContent=text;n.style.color=err?'var(--red,#f87171)':'var(--muted,#9eb0ce)'}}
function render(){const area=$('#weeklyPayoutsMount');if(!area)return;
 const now=localKey(),start=rows.weekStart||monday(now),end=addDays(start,4);
 const selected=rows.value.filter(p=>p.payout_date>=start&&p.payout_date<=end);
 const overall=rows.value.reduce((s,p)=>s+Number(p.amount),0);
 const summary=selected.reduce((s,p)=>s+Number(p.amount),0);
 area.innerHTML=`<div class="payout-section-header"><div><h3>Weekly Payouts</h3><p>Recorded cash withdrawals · ${esc(dateLabel(start))} – ${esc(dateLabel(end))} · separate from trading results</p><label class="payout-week-picker">Week containing <input id="weeklyPayoutDate" type="date" value="${start}" max="${now}"></label></div></div><div class="payout-weekly-counters"><div><span>Payouts This Week</span><strong>${rows.loaded?selected.length:'—'}</strong></div><div><span>Total Payout This Week</span><strong>${rows.loaded?money(summary):'—'}</strong></div></div><div class="payout-table-scroll"><table class="payout-table"><thead><tr><th>Date</th><th>Master Account</th><th>Gross Payout</th></tr></thead><tbody>${selected.length?selected.map(p=>`<tr><td>${esc(dateLabel(p.payout_date))}</td><td>${esc(account(p.account_id)?.name||'Archived / renamed account')}</td><td>${money(p.amount)}</td></tr>`).join(''):`<tr><td colspan="3">${rows.loaded?'No payout recorded for this trading week.':'Payout records not loaded.'}</td></tr>`}</tbody></table></div><p id="weeklyPayoutsNotice" class="payout-note" role="status">${esc(rows.error||'Manual payout records only; no broker verification.')} ${rows.loaded?`All-time recorded payouts: ${money(overall)}.`:''}</p>`;
}
async function load(){if(!getToken())return;try{const data=await rpc('tradeflow_list_master_payouts');if(!Array.isArray(data))throw new Error('Unexpected payout data');rows.value=data.filter(x=>x&&x.account_id&&x.payout_date&&Number(x.amount)>0);rows.loaded=true;rows.error='';}catch(e){rows.loaded=false;rows.error=e.message||'Payout SQL update required';rows.value=[];}render()}
function displayModal(content){const modal=$('#modal'),back=$('#modalBackdrop');if(!modal||!back)return;modal.innerHTML=content;back.classList.add('show')}
function close(){const backdrop=$('#modalBackdrop');if(backdrop)backdrop.classList.remove('show')}
function open(id){const a=account(id);if(!a||a.active===false||a.account_stage!=='master'){alert('Only active actual Master accounts can record payouts.');return}if(!a.account_size||!Number.isInteger(Number(window.tradeflowPayoutCurrentCycle?.(id)))||Number(window.tradeflowPayoutCurrentCycle(id))<3){alert('Payout Available From Cycle 3');return}if(!rows.loaded){alert(rows.error||'Payout database not available yet.');return}
 const requestId=crypto.randomUUID();
 displayModal(`<h3>Record Payout</h3><p>Record a withdrawal from <strong>${esc(a.name)}</strong>. This does not reset the current Growth Cycle or change trade results.</p><form id="masterPayoutForm" class="payout-form"><label>Master Account<input value="${esc(a.name)}" disabled></label><label>Payout Date<input type="date" name="date" required max="${localKey()}" value="${localKey()}"></label><label>Gross Payout Amount (USD)<input type="number" name="amount" min="0.01" step="0.01" placeholder="0.00" required></label><label>Optional Note<textarea name="note" maxlength="500" rows="2" placeholder="Payment reference / notes"></textarea></label><div id="payoutFormError" role="alert" class="payout-error"></div><div class="modal-actions"><button type="button" class="secondary" id="payoutCancel">Cancel</button><button type="submit" class="primary" id="payoutSave">Review Payout</button></div></form>`);
 $('#payoutCancel').onclick=close;
 const form=$('#masterPayoutForm');let submitting=false;
 form.onsubmit=async e=>{e.preventDefault();if(submitting)return;const data=new FormData(form),date=String(data.get('date')||''),raw=String(data.get('amount')||''),note=String(data.get('note')||'').trim(),amount=Number(raw);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date>localKey()||!Number.isFinite(new Date(`${date}T12:00:00`).getTime())){$('#payoutFormError').textContent='Enter a valid payout date no later than today.';return}
  if(!/^\d+(?:\.\d{1,2})?$/.test(raw)||!Number.isFinite(amount)||amount<=0){$('#payoutFormError').textContent='Enter a valid positive amount (maximum 2 decimals).';return}
  if(!confirm(`Record ${money(amount)} payout from ${a.name} dated ${dateLabel(date)}?\n\nThis records a cash withdrawal. It will NOT reset your Growth Cycle. Continue?`))return;
  submitting=true;$('#payoutSave').disabled=true;$('#payoutSave').textContent='Saving…';
  try{await rpc('tradeflow_record_master_payout',{p_id:requestId,p_account_id:a.id,p_payout_date:date,p_amount:amount,p_note:note});close();await load();window.tradeflowPayoutRefreshUI?.();alert('Payout recorded. Weekly Reports now includes its payout-week entry.');}
  catch(err){$('#payoutFormError').textContent=err.message||'Payout could not be saved';$('#payoutSave').disabled=false;$('#payoutSave').textContent='Review Payout';}
  finally{submitting=false;}
 };
}
function history(id){const a=account(id);if(!a||a.account_stage!=='master')return;const list=rows.value.filter(p=>p.account_id===id).sort((x,y)=>String(y.payout_date).localeCompare(String(x.payout_date)));
 displayModal(`<h3>Payout History — ${esc(a.name)}</h3><p>Manual withdrawal records · not trading P/L, not broker-verified.</p><div class="payout-history-summary"><span>Total Payouts: <strong>${money(total(id))}</strong></span><span>Count: <strong>${list.length}</strong></span><span>Latest: <strong>${list.length?esc(dateLabel(list[0].payout_date)):'—'}</strong></span></div><div class="payout-table-scroll"><table class="payout-table"><thead><tr><th>Date</th><th>Amount</th><th>Note</th></tr></thead><tbody>${list.length?list.map(p=>`<tr><td>${esc(dateLabel(p.payout_date))}</td><td>${money(p.amount)}</td><td>${esc(p.note||'—')}</td></tr>`).join(''):'<tr><td colspan="3">No payout records yet.</td></tr>'}</tbody></table></div><div class="modal-actions"><button class="secondary" id="payoutHistoryClose">Close</button></div>`);
 $('#payoutHistoryClose').onclick=close;
}
$('#weeklyPayoutsMount')?.addEventListener('change',e=>{if(e.target?.id==='weeklyPayoutDate'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){rows.weekStart=monday(e.target.value);render()}});
window.tradeflowPayoutLocked=()=>{rows.value=[];rows.loaded=false;rows.error='';render()};
window.tradeflowPayoutLoad=load;window.tradeflowPayoutOpen=open;window.tradeflowPayoutHistory=history;
render();
})();
