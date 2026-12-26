/* TradeFlow v11.13.34 — aggregated payout reporting only. No account state mutation. */
(()=>{'use strict';
const $=s=>document.querySelector(s);
const state={previous:[],firms:[],images:[],loaded:false,busy:false,loadSeq:0,viewer:null,zoom:1,goal:5000,goalLoaded:false,goalError:null,goalEditing:false,goalSaving:false,received:[],receivedLoaded:false,receivedError:null,propFirms:[],firmServiceLoaded:false};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(n)||0);
const day=()=>{const x=new Date();return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`};
const dateLabel=s=>{const d=new Date(`${s}T12:00:00`);return Number.isNaN(d.getTime())?s:new Intl.DateTimeFormat('en-GB',{dateStyle:'medium'}).format(d)};
const token=()=>sessionStorage.getItem('tradeflow_cloud_session_v1')||'';
const uuid=()=>crypto.randomUUID();
const firmKey=name=>{const raw=String(name||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ');const flat=raw.replace(/[^a-z0-9]/g,'');return ['fundingpip','fundingpips'].includes(flat)?'fundingpips':flat};
const canonicalFirm=name=>{const key=firmKey(name);if(key==='fundingpips')return 'FundingPips';const match=state.propFirms.find(x=>x.firm_key===key);return match?.name||String(name||'Unassigned Prop Firm').trim()||'Unassigned Prop Firm'};
const firmOptions=()=>{const a=new Map();['FTMO','FundingPips','FundedNext','Alpha Capital',...state.propFirms.map(f=>f.name),...combined().map(p=>p.firm)].forEach(n=>{const k=firmKey(n);if(k&&k!=='unassignedpropfirm')a.set(k,canonicalFirm(n))});return [...a.values()].sort((a,b)=>a.localeCompare(b))};
const firmSelect=(id,value)=>`<select id="${id}" name="firm" required>${firmOptions().map(n=>`<option value="${escape(n)}" ${firmKey(n)===firmKey(value)?'selected':''}>${escape(n)}</option>`).join('')}</select>`;

function feedback(text,error=false){const el=$('#payoutDashFeedback');if(el){el.textContent=text;el.classList.toggle('error',error)}}
async function rpc(name,params={}){
 if(!token())throw new Error('Unlock TradeFlow first.');
 const c=window.TRADEFLOW_CONFIG||{};
 const r=await fetch(`${String(c.SUPABASE_URL||'').replace(/\/$/,'')}/rest/v1/rpc/${name}`,{method:'POST',headers:{'Content-Type':'application/json','apikey':c.SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify({p_token:token(),...params})});
 const result=await r.json().catch(()=>null);if(!r.ok)throw new Error(result?.message||result?.error||'Payout database request failed');return result;
}
async function imageApi(action,data={},multipart=false){
 if(!token())throw new Error('Unlock TradeFlow first.');const c=window.TRADEFLOW_CONFIG||{};
 if(!c.SUPABASE_URL||!c.SUPABASE_PUBLISHABLE_KEY)throw new Error('Screenshot service configuration missing: check SUPABASE_URL and publishable key.');
 const headers={'apikey':c.SUPABASE_PUBLISHABLE_KEY,'x-tradeflow-token':token()};let body;
 if(multipart){body=data;body.set('action',action)}else{headers['content-type']='application/json';body=JSON.stringify({action,...data})}
 let r;try{r=await fetch(`${String(c.SUPABASE_URL).replace(/\/$/,'')}/functions/v1/tradeflow-payout-images`,{method:'POST',headers,body})}catch(e){throw new Error('Screenshot network/CORS error. Check deployed Edge Function tradeflow-payout-images and browser Network tab. '+(e?.message||''))}
 const out=await r.json().catch(()=>null);
 if(r.status===404)throw new Error('Screenshot Edge Function missing (404): deploy tradeflow-payout-images.');
 if(r.status===401||r.status===403)throw new Error(out?.error||'Screenshot authentication/permission denied. Unlock TradeFlow and verify Edge Function PIN-session/JWT configuration.');
 if(!r.ok||!out?.ok)throw new Error(out?.error||`Screenshot service failed (HTTP ${r.status}). Check Supabase Edge Function logs.`);
 return out;
}
function cents(n){return Math.round(Number(n)*100)}
function receivedRecord(p){return state.received.find(x=>x.source===p.source&&x.payout_id===p.id)}
function netValue(p){const entry=receivedRecord(p);if(!entry)return null;const n=Number(entry.amount_received);return Number.isFinite(n)&&n>=0&&cents(n)<=cents(p.amount)?n:null}
function displayAmount(p){const n=netValue(p);return n===null?'Pending Amount Received':money(n)}
function feeLine(p){const n=netValue(p);if(n===null)return '';const original=cents(p.amount),fee=original-cents(n);const pct=original>0?(fee/original*100).toFixed(2):'0.00';return `Fee deducted: ${money(fee/100)} (${pct}%)`}
function combined(){
 const recorded=window.tradeflowPayoutRecords?.();
 const assign=new Map(state.firms.map(x=>[x.payout_id,x.firm]));
 const all=[...(recorded||[]).map(p=>({source:'recorded',id:p.id,account_id:p.account_id,account_label:(window.tradeflowPayoutAccounts?.()||[]).find(a=>a.id===p.account_id)?.name||'',firm:canonicalFirm(assign.get(p.id)||'Unassigned Prop Firm'),amount:Number(p.amount),date:p.payout_date,created_at:p.created_at||''})),...state.previous.map(p=>({source:'previous',id:p.id,account_label:p.account_label||'',firm:canonicalFirm(p.firm),amount:Number(p.amount),date:p.payout_date,created_at:p.created_at||'',note:p.note||''}))];
 return [...new Map(all.filter(x=>x.id&&Number.isFinite(x.amount)&&x.amount>0).map(x=>[`${x.source}:${x.id}`,x])).values()].sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(b.created_at).localeCompare(String(a.created_at))||String(b.id).localeCompare(String(a.id)));
}
function render(){
 const list=combined(),totalCents=list.reduce((v,p)=>v+(netValue(p)===null?0:cents(netValue(p))),0),total=totalCents/100,goal=state.goal,percent=Math.min(100,total/goal*100);
 const names=new Set(),missing=[];list.forEach(p=>{if(p.source==='recorded'&&p.account_id)names.add(`account:${p.account_id}`);else if(p.source==='previous'&&p.account_label.trim())names.add(`historical:${p.firm.toLowerCase()}:${p.account_label.trim().toLowerCase()}`);else missing.push(p)});
 const known=names.size,uncertain=missing.length>0;
 $('#payoutOverview').innerHTML=(state.receivedLoaded?'':'<p class="payout-missing" style="grid-column:1/-1">Actual received amounts unavailable. Deploy the v11.13.36 SQL addition; totals are not verified.</p>')+[['Total Payouts Received',state.receivedLoaded?money(total):'—'],['Payout Count',String(list.length)],['Latest Payout',!state.receivedLoaded?'—':list.length?displayAmount(list[0]):money(0)],['Total Accounts',`${known}${uncertain?'+':''}`]].map(([a,b])=>`<div class="payout-stat"><span>${escape(a)}</span><strong>${escape(b)}</strong></div>`).join('')+(uncertain?'<p class="payout-missing" style="grid-column:1/-1;padding:0;margin:0">Account count includes identified accounts only; some historical payouts have no account name.</p>':'');
 $('#payoutGoals').innerHTML=state.goalEditing
   ? `<form id="payoutGoalEditForm" class="payout-goal-box payout-goal-edit-form"><label>Custom Payout Goal (USD)<input name="goal" type="number" min="0.01" step="0.01" required value="${goal.toFixed(2)}" ${state.goalSaving?'disabled':''}></label><div id="payoutGoalError" class="payout-goal-error" role="alert"></div><div class="payout-goal-actions"><button type="submit" class="primary" ${state.goalSaving?'disabled':''}>${state.goalSaving?'Saving…':'Save Goal'}</button><button type="button" class="secondary" data-goal-cancel ${state.goalSaving?'disabled':''}>Cancel</button></div></form>`
   : `<div class="payout-goal-box"><div class="payout-goal-header"><div class="payout-goal-caption">YOUR CURRENT GOAL</div><button class="payout-goal-edit" type="button" data-goal-edit ${!state.goalLoaded?'disabled':''}>Edit Goal</button></div><div class="payout-goal-value">${money(goal)}</div>${state.receivedLoaded&&total>=goal?'<div class="payout-goal-achieved">✓ Goal Achieved</div>':''}<div class="payout-goal-track"><span style="width:${percent}%"></span></div><div class="payout-goal-meta"><span>${state.receivedLoaded?money(total)+' achieved · '+percent.toFixed(2)+'%':'Actual received totals unavailable'}</span><strong>${state.receivedLoaded?money(Math.max(0,goal-total))+' remaining':'—'}</strong></div>${state.goalError?`<p class="payout-goal-error">${escape(state.goalError)}</p>`:!state.goalLoaded?'<p class="payout-goal-loading">Loading your saved goal…</p>':''}</div>`;
 const firms=new Map();list.forEach(p=>{const f=canonicalFirm(p.firm),key=firmKey(f);if(!firms.has(key))firms.set(key,{name:f,count:0,total:0});const entry=firms.get(key);entry.count++;entry.total+=netValue(p)===null?0:cents(netValue(p))/100});
 $('#payoutFirms').innerHTML=firms.size?`<div class="payout-firm-table">${[...firms.values()].sort((a,b)=>b.total-a.total).map(f=>`<div class="payout-firm-row"><div class="firm-name">${escape(f.name)}</div><div class="firm-count">${f.count} payout${f.count===1?'':'s'}</div><div class="firm-total">${state.receivedLoaded?money(f.total):'—'}</div></div>`).join('')}</div>`:'<p class="payout-missing">No payout records yet.</p>';
 const images=new Map(state.images.map(x=>[`${x.source}:${x.payout_id}`,x]));
 $('#payoutGallery').innerHTML=list.length?list.map(p=>{
  const key=`${p.source}:${p.id}`,img=images.get(key),has=!!img?.thumbnail_url;
  return `<article class="payout-tile"><button type="button" class="payout-tile-image" data-action="${has?'view':'upload'}" data-key="${escape(key)}" aria-label="${has?'View':'Upload'} screenshot for payout ${escape(p.id)}">${has?`<img loading="lazy" alt="Payout screenshot" src="${escape(img.thumbnail_url)}">`:'<span class="placeholder" aria-hidden="true">▧</span>'}</button><div class="payout-tile-body"><div class="payout-tile-amount">${state.receivedLoaded?escape(displayAmount(p)):'Amount unavailable'}</div>${netValue(p)!==null?`<div class="payout-fee-small">${escape(feeLine(p))}</div>`:''}<div class="payout-tile-sub">${escape(p.firm)}</div><div class="payout-tile-sub">${escape(dateLabel(p.date))}</div><span class="payout-source">${p.source==='recorded'?'Recorded':'Previous'}</span><div class="payout-tile-actions">${has?`<button data-action="view" data-key="${escape(key)}">View</button><button data-action="upload" data-key="${escape(key)}">Replace</button><button data-action="remove-image" data-key="${escape(key)}">Remove image</button>`:`<button data-action="upload" data-key="${escape(key)}">Upload image</button>`}<button data-action="edit-received" data-key="${escape(key)}">${p.source==='previous'&&netValue(p)===null?'Confirm Amount Received':'Edit Payout'}</button>${p.source==='previous'?`<button data-action="edit" data-key="${escape(key)}">Edit</button><button data-action="delete" data-key="${escape(key)}">Delete</button>`:`<button data-action="set-firm" data-key="${escape(key)}">Firm</button>`}</div></div></article>`
 }).join(''):'<p class="payout-missing">No payouts saved yet. Add Previous or record a Master Account payout.</p>';
}
async function load(){const id=++state.loadSeq;if(!token())return;feedback('Loading payout dashboard…');
 try{
  const results=await Promise.allSettled([rpc('tradeflow_list_previous_payouts'),rpc('tradeflow_list_payout_firms'),imageApi('list'),rpc('tradeflow_get_payout_goal'),rpc('tradeflow_list_payout_receipts'),rpc('tradeflow_list_prop_firms')]);
  if(id!==state.loadSeq)return;
  let errors=[];const ledgerStatus=window.tradeflowPayoutLedgerStatus?.();if(ledgerStatus&&!ledgerStatus.loaded)errors.push('Recorded payouts: '+(ledgerStatus.error||'Master payout ledger not loaded'));
  if(results[0].status==='fulfilled'){state.previous=Array.isArray(results[0].value)?results[0].value:[]}else errors.push('Historical payouts: '+results[0].reason.message);
  if(results[1].status==='fulfilled'){state.firms=Array.isArray(results[1].value)?results[1].value:[]}else errors.push('Prop firm classifications: '+results[1].reason.message);
  if(results[2].status==='fulfilled'){state.images=results[2].value.images||[]}else errors.push('Screenshots: '+results[2].reason.message);
  if(results[3].status==='fulfilled'){const value=Number(results[3].value?.goal_amount);state.goal=Number.isFinite(value)&&value>0?value:5000;state.goalLoaded=true;state.goalError=null}else{state.goalLoaded=false;state.goalError='Could not load saved goal: '+results[3].reason.message;errors.push('Payout goal: '+results[3].reason.message)}
  if(results[4].status==='fulfilled'){state.received=Array.isArray(results[4].value)?results[4].value:[];state.receivedLoaded=Array.isArray(results[4].value);state.receivedError=state.receivedLoaded?null:'Unexpected actual payout response';if(!state.receivedLoaded)errors.push('Actual payout amounts: '+state.receivedError)}else{state.received=[];state.receivedLoaded=false;state.receivedError=results[4].reason.message;errors.push('Actual payout amounts: '+results[4].reason.message)}
  if(results[5].status==='fulfilled'){state.propFirms=Array.isArray(results[5].value)?results[5].value:[];state.firmServiceLoaded=true}else{state.propFirms=[];state.firmServiceLoaded=false;errors.push('Prop firm list: '+results[5].reason.message)}
  state.loaded=true;render();feedback(errors.length?errors.join(' · '):'All payout records loaded.',errors.length>0);
 }catch(e){if(id!==state.loadSeq)return;feedback(e.message,true)}
}
function get(key){return combined().find(p=>`${p.source}:${p.id}`===key)}
function modal(html){const x=$('#modal'),b=$('#modalBackdrop');x.innerHTML=html;b.classList.add('show')}
function closeModal(){$('#modalBackdrop').classList.remove('show')}
function form(existing=null){
 const x=existing||{},selected=canonicalFirm(x.firm||'FTMO');
 modal(`<h3>${existing?'Edit Previous Payout':'Add Previous Payout'}</h3><p class="payout-modal-note">Historical payouts are reporting-only and do not change trading balances or cycles.</p><form id="previousPayoutForm" class="payout-modal-form"><label>Prop Firm ${firmSelect('previousFirm',selected)}</label><div class="payout-add-firm"><button type="button" class="secondary" id="previousAddFirm">+ Add New Prop Firm</button><div id="previousInlineFirm" hidden><input id="previousNewFirm" maxlength="120" placeholder="New company name"><button type="button" class="secondary" id="previousCreateFirm">Add Firm</button></div></div><div class="payout-modal-grid"><label>Gross Payout (USD) <input name="amount" type="number" min="0.01" step="0.01" required value="${escape(x.amount??'')}"></label><label>Payout Date <input name="date" type="date" required max="${day()}" value="${escape(x.date||day())}"></label></div>${existing?'':`<label>Amount Received (USD) <input name="received" type="number" min="0" step="0.01" required placeholder="Actual net amount you received"></label><p class="payout-modal-note">Count this historical payout towards your goals as soon as you confirm the actual money received. Enter the gross amount if no fees were deducted.</p>`}<label>Account Name / Identifier (optional) <input name="account" maxlength="160" value="${escape(x.account_label||'')}"></label><label>Note (optional) <textarea name="note" maxlength="500" rows="2">${escape(x.note||'')}</textarea></label>${existing?'':'<label>Screenshot (optional) <input type="file" name="image" accept="image/png,image/jpeg,image/webp"></label>'}<div class="payout-modal-feedback" id="previousPayoutError" role="alert"></div><div class="modal-actions"><button type="button" id="previousCancel" class="secondary">Cancel</button><button type="submit" id="previousSave" class="primary">${existing?'Save Changes':'Save Payout'}</button></div></form>`);
 const el=$('#previousPayoutForm'),firm=$('#previousFirm');$('#previousCancel').onclick=closeModal;
 $('#previousAddFirm').onclick=()=>{$('#previousInlineFirm').hidden=!$('#previousInlineFirm').hidden};
 $('#previousCreateFirm').onclick=async()=>{const name=$('#previousNewFirm').value.trim();if(!name||name.length>120){$('#previousPayoutError').textContent='Enter a valid company name.';return}try{const added=await rpc('tradeflow_add_prop_firm',{p_name:name});state.propFirms=await rpc('tradeflow_list_prop_firms');firm.innerHTML=firmOptions().map(n=>`<option value="${escape(n)}">${escape(n)}</option>`).join('');firm.value=added.name;$('#previousInlineFirm').hidden=true;$('#previousPayoutError').textContent=''}catch(err){$('#previousPayoutError').textContent=err.message}};

 let busy=false,requestId=uuid();el.onsubmit=async event=>{event.preventDefault();if(busy)return;
  const data=new FormData(el),name=data.get('firm')?.toString().trim()||'',raw=String(data.get('amount')||''),n=Number(raw),receivedRaw=existing?null:String(data.get('received')??''),received=existing?null:Number(receivedRaw),date=String(data.get('date')||''),label=String(data.get('account')||'').trim(),note=String(data.get('note')||'').trim(),file=data.get('image');
  if(!name||name.length>120||!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(raw)||!Number.isFinite(n)||n<=0||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)||Number.isNaN(Date.parse(date+'T12:00:00'))||date>day()||(!existing&&(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(receivedRaw)||!Number.isFinite(received)||cents(received)>cents(n)))){$('#previousPayoutError').textContent='Enter valid company, gross amount, actual received amount (not greater than gross), and payout date.';return}
  const matches=combined().filter(p=>`${p.source}:${p.id}`!==`${existing?.source}:${existing?.id}`&&p.date===date&&Math.abs(p.amount-n)<0.005&&(firmKey(p.firm)===firmKey(name)||p.firm==='Unassigned Prop Firm')&&(!label||!p.account_label||p.account_label.toLowerCase()===label.toLowerCase()));
  if(matches.length&&!confirm(`Possible duplicate payout found (${name}, ${money(n)}, ${date}). Review existing records before continuing. Save as a separate genuine payout anyway?`))return;
  if(existing&&!confirm('Save corrections to this historical payout?'))return;
  busy=true;$('#previousSave').disabled=true;$('#previousPayoutError').textContent='Saving…';
  try{
   const payload={p_id:existing?.id||requestId,p_firm:name,p_amount:n,p_payout_date:date,p_account_label:label,p_note:note};
   await rpc(existing?'tradeflow_update_previous_payout':'tradeflow_add_previous_payout',payload);
   if(!existing){
    // Creation is idempotent. If receipt recording fails, retain the original payout
    // and show a recovery message; never create a second historical payout.
    try{await rpc('tradeflow_set_payout_receipt',{p_source:'previous',p_payout_id:requestId,p_amount_received:cents(received)/100})}
    catch(receiptError){closeModal();await load();feedback('Historical payout saved, but Amount Received was not confirmed: '+receiptError.message+'. Open its Confirm Amount Received action. Do NOT add the payout again.',true);return}
   }
   closeModal();await load();
   if(!existing&&file instanceof File&&file.size>0){try{await uploadImage('previous',requestId,file)}catch(err){feedback(`Payout saved, but screenshot upload failed: ${err.message}. Use Upload image to retry.`,true)}}
  }catch(err){$('#previousPayoutError').textContent=err.message||'Could not save payout';$('#previousSave').disabled=false}
  finally{busy=false}
 };
}
function editReceived(p){
 if(!state.receivedLoaded){feedback('Actual payout service unavailable. Install v11.13.36 SQL before editing.',true);return}
 const existing=netValue(p),gross=cents(p.amount);
 if(!Number.isSafeInteger(gross)||gross<=0){feedback('Invalid original payout amount; cannot calculate fee.',true);return}
 modal(`<h3>Edit Payout — ${escape(p.account_label||p.firm)}</h3><p class="payout-modal-note">${p.source==='previous'&&existing===null?'This older payout has no confirmed receipt. Confirm the amount you actually received to include it in totals and goals. The saved gross amount is suggested but has not been counted.':'Only the amount received will change. Original payout and trading accounting stay unchanged.'}</p><form id="receivedPayoutForm" class="payout-modal-form"><div class="payout-received-original"><span>Original Payout (read-only)</span><strong>${money(p.amount)}</strong></div><label>Amount Received (USD)<input type="number" name="received" min="0" max="${p.amount}" step="0.01" required value="${existing===null&&p.source==='previous'?Number(p.amount).toFixed(2):existing===null?'':existing.toFixed(2)}" placeholder="Enter actual amount received"></label><div id="receivedFeePreview" class="payout-received-preview" aria-live="polite"></div><div id="receivedFormError" class="payout-modal-feedback" role="alert"></div><div class="modal-actions"><button type="button" id="receivedCancel" class="secondary">Cancel</button><button type="submit" id="receivedSave" class="primary">Save Changes</button></div></form>`);
 const el=$('#receivedPayoutForm'),input=el.elements.received,preview=$('#receivedFeePreview'),save=$('#receivedSave');let busy=false;
 const validate=()=>{const raw=String(input.value).trim();if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(raw))return null;const amount=Number(raw),value=cents(amount);return Number.isSafeInteger(value)&&value>=0&&value<=gross&&Number.isFinite(amount)?{amount,value}:null};
 function update(){const v=validate();save.disabled=busy||!v;if(!v){preview.textContent='Enter a valid amount from $0.00 to '+money(p.amount);return}const fee=gross-v.value;preview.innerHTML=`<div><span>Net Payout</span><strong>${money(v.value/100)}</strong></div><div class="payout-fee-small"><span>Fee deducted</span><span>${money(fee/100)} (${(100*fee/gross).toFixed(2)}%)</span></div>`}
 input.addEventListener('input',update);$('#receivedCancel').onclick=closeModal;update();
 el.onsubmit=async e=>{e.preventDefault();if(busy)return;const v=validate();if(!v){$('#receivedFormError').textContent='Enter a valid received amount (up to two decimals) not exceeding the original payout.';return}busy=true;save.disabled=true;save.textContent='Saving…';$('#receivedFormError').textContent='';
  try{await rpc('tradeflow_set_payout_receipt',{p_source:p.source,p_payout_id:p.id,p_amount_received:v.value/100});closeModal();await load();feedback('Actual amount received saved. Fee calculated automatically.')}catch(err){$('#receivedFormError').textContent=err.message||'Could not save actual payout';busy=false;save.textContent='Save Changes';update()}
 };
}
async function uploadImage(source,id,file){if(!file||file.size<=0||file.size>8*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw new Error('Choose a PNG, JPG or WebP smaller than 8 MB.');const data=new FormData();data.set('source',source);data.set('payout_id',id);data.set('file',file);await imageApi('upload',data,true);await load();if(!state.images.some(x=>x.source===source&&x.payout_id===id&&x.thumbnail_url))throw new Error('Upload was accepted but thumbnail could not be loaded. Check Edge Function logs and private Storage bucket.');feedback('Payout screenshot uploaded and saved.')}
function chooseImage(p){const input=document.createElement('input');input.type='file';input.accept='image/png,image/jpeg,image/webp';input.onchange=async()=>{if(!input.files?.[0])return;try{feedback('Uploading payout screenshot…');await uploadImage(p.source,p.id,input.files[0])}catch(err){feedback(err.message,true)}};input.click()}
async function showImage(p){try{const result=await imageApi('open',{source:p.source,payout_id:p.id});state.viewer=p;state.zoom=1;$('#payoutViewerHeading').textContent=`${p.firm} · ${money(p.amount)}`;$('#payoutViewerImage').src=result.url;$('#payoutViewer').hidden=false;document.body.style.overflow='hidden';setZoom()}catch(e){feedback(e.message,true)}}
function setZoom(){const img=$('#payoutViewerImage');img.style.width=`${Math.round(Math.min(window.innerWidth-40,1000)*state.zoom)}px`;$('#payoutZoomLabel').textContent=`${Math.round(state.zoom*100)}%`}
function closeImage(){$('#payoutViewer').hidden=true;$('#payoutViewerImage').removeAttribute('src');document.body.style.overflow='';state.viewer=null}
async function removeImage(p){if(!confirm('Remove screenshot only? The financial payout record will be preserved.'))return;try{await imageApi('remove',{source:p.source,payout_id:p.id});await load()}catch(e){feedback(e.message,true)}}
async function deletePrevious(p){if(p.source!=='previous'||!confirm(`Delete historical payout ${money(p.amount)} from ${p.firm}? This cannot be undone.`))return;try{await rpc('tradeflow_delete_previous_payout',{p_id:p.id});await load()}catch(e){feedback(e.message,true)}}
async function setFirm(p){
 modal(`<h3>Edit Prop Firm — ${escape(p.account_label||'Recorded Payout')}</h3><p class="payout-modal-note">Reporting classification only; original payout and trading account remain unchanged.</p><form id="editPayoutFirmForm" class="payout-modal-form"><label>Select Prop Firm ${firmSelect('recordedFirmSelect',p.firm)}</label><div class="payout-add-firm"><button type="button" class="secondary" id="recordedAddFirm">+ Add New Prop Firm</button><div id="recordedInlineFirm" hidden><input id="recordedNewFirm" maxlength="120" placeholder="New company name"><button type="button" class="secondary" id="recordedCreateFirm">Add Firm</button></div></div><div id="recordedFirmError" class="payout-modal-feedback" role="alert"></div><div class="modal-actions"><button type="button" class="secondary" id="recordedFirmCancel">Cancel</button><button type="submit" class="primary" id="recordedFirmSave">Save Firm</button></div></form>`);
 $('#recordedFirmCancel').onclick=closeModal;$('#recordedAddFirm').onclick=()=>{$('#recordedInlineFirm').hidden=!$('#recordedInlineFirm').hidden};
 $('#recordedCreateFirm').onclick=async()=>{const name=$('#recordedNewFirm').value.trim();if(!name||name.length>120){$('#recordedFirmError').textContent='Enter a valid company name.';return}try{const added=await rpc('tradeflow_add_prop_firm',{p_name:name});state.propFirms=await rpc('tradeflow_list_prop_firms');$('#recordedFirmSelect').innerHTML=firmOptions().map(n=>`<option value="${escape(n)}">${escape(n)}</option>`).join('');$('#recordedFirmSelect').value=added.name;$('#recordedInlineFirm').hidden=true;$('#recordedFirmError').textContent=''}catch(err){$('#recordedFirmError').textContent=err.message}};
 let busy=false;$('#editPayoutFirmForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('#recordedFirmSave').disabled=true;try{await rpc('tradeflow_set_payout_firm',{p_payout_id:p.id,p_firm:$('#recordedFirmSelect').value});closeModal();await load();feedback('Prop firm assignment saved.')}catch(err){$('#recordedFirmError').textContent=err.message;busy=false;$('#recordedFirmSave').disabled=false}}
}
$('#payoutGoals').addEventListener('click',e=>{
 if(e.target.closest('[data-goal-edit]')&&state.goalLoaded&&!state.goalSaving){state.goalEditing=true;render()}
 if(e.target.closest('[data-goal-cancel]')&&!state.goalSaving){state.goalEditing=false;render()}
});
$('#payoutGoals').addEventListener('submit',async e=>{
 if(e.target.id!=='payoutGoalEditForm')return;
 e.preventDefault();if(state.goalSaving||!state.goalLoaded)return;
 const input=e.target.elements.goal,raw=String(input.value).trim(),amount=Number(raw);
 if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(raw)||!Number.isFinite(amount)||amount<=0||amount>9999999999999999){$('#payoutGoalError').textContent='Enter a valid positive USD amount with up to 2 decimal places.';return}
 state.goalSaving=true;const save=e.target.querySelector('button[type=submit]');save.disabled=true;save.textContent='Saving…';
 try{const result=await rpc('tradeflow_set_payout_goal',{p_goal_amount:amount});const saved=Number(result?.goal_amount);if(!Number.isFinite(saved)||saved<=0)throw new Error('Invalid saved payout goal returned.');state.goal=saved;state.goalEditing=false;state.goalError=null;state.goalLoaded=true;render();feedback('Custom payout goal saved.')}catch(err){state.goalError=err.message;$('#payoutGoalError').textContent=err.message||'Unable to save goal';save.disabled=false;save.textContent='Save Goal'}finally{state.goalSaving=false}
});
$('#payoutGallery').addEventListener('click',e=>{const b=e.target.closest('[data-action][data-key]');if(!b)return;const p=get(b.dataset.key);if(!p)return;const actions={'view':showImage,'upload':chooseImage,'remove-image':removeImage,'edit':form,'delete':deletePrevious,'set-firm':setFirm,'edit-received':editReceived};if(b.dataset.action==='edit')form(p);else actions[b.dataset.action]?.(p)});
$('#payoutAddPrevious').onclick=()=>form();$('#payoutViewerClose').onclick=closeImage;$('#payoutZoomIn').onclick=()=>{state.zoom=Math.min(3,state.zoom+.25);setZoom()};$('#payoutZoomOut').onclick=()=>{state.zoom=Math.max(.5,state.zoom-.25);setZoom()};$('#payoutZoomReset').onclick=()=>{state.zoom=1;setZoom()};$('#payoutViewer').addEventListener('click',e=>{if(e.target===$('#payoutViewer'))closeImage()});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#payoutViewer').hidden)closeImage()});
window.tradeflowPayoutDashboardLoad=load;
window.tradeflowPayoutDashboardRefresh=()=>{if(state.loaded&&token())load()};
window.tradeflowPayoutDashboardLocked=()=>{state.loadSeq++;state.previous=[];state.firms=[];state.images=[];state.loaded=false;state.goal=5000;state.goalLoaded=false;state.goalError=null;state.goalEditing=false;state.goalSaving=false;state.received=[];state.receivedLoaded=false;state.receivedError=null;state.propFirms=[];state.firmServiceLoaded=false;closeImage();render();feedback('Unlock TradeFlow to load payouts.')};
render();
})();
