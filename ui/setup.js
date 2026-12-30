// Keep changes in a private draft until Finish. Reopening setup adds to an
// existing plan, so previously configured jobs and schedules stay intact.
;(()=>{
 const dialog=$('#setup')
 const steps=['Income','Bills','Savings','Statements']
 const titles=['What do you earn?','What do you pay every month?','Set a savings target','Bring in your statements']
 const today=new Date()
 const date=[today.getFullYear(),String(today.getMonth()+1).padStart(2,'0'),String(today.getDate()).padStart(2,'0')].join('-')
 let step,draft
 const button=(label,action,cls='')=>'<button type="button" class="'+cls+'" data-setup="'+action+'">'+label+'</button>'
 const amount=(v,field,hint='0.00')=>'<input data-entry="'+field+'" type="number" min="0" step="0.01" placeholder="'+hint+'" value="'+esc(v)+'">'
 function entries(){
  const jobs=step===0,key=jobs?'income':'fixed',items=draft[key]
  const existing=db[key].length
  const rows=items.map(([name,value,detail],i)=>{
   const extra=jobs?'<label>Frequency<select data-entry="2">'+Object.keys(frequencies).map(f=>'<option '+(f===detail?'selected':'')+'>'+f+'</option>').join('')+'</select></label>':
    '<label>Due day (optional)<input type="number" data-entry="2" min="1" max="31" step="1" placeholder="1–31" value="'+esc(detail)+'"></label>'
   return '<div class="setupRow" data-index="'+i+'"><label>'+(jobs?'Income source':'Bill')+'<input data-entry="0" maxlength="90" placeholder="'+(jobs?'Employer or job':'Rent, car, insurance…')+'" value="'+esc(name)+'"></label><label>'+(jobs?'Take-home pay ($)':'Monthly cost ($)')+amount(value,1)+'</label>'+extra+'<button type="button" aria-label="Remove row '+(i+1)+'" data-setup="remove:'+i+'">×</button></div>'
  }).join('')
  return '<p>'+(jobs?'Enter the take-home amount for one pay period. Add each job separately.':'Add your regular bills. Moneyboard can also suggest subscriptions from your statements.')+'</p>'+
   (existing?'<div class="setupExisting">Already in Monthlies · '+db[key].map(x=>esc(x[0])).join(', ')+'. Add only new entries here.</div>':'')+
   rows+button(jobs?'+ Add income':'+ Add bill','add','addEntry')
 }
 function overview(){
  const income=db.income.reduce((t,j)=>t+averagePay(j),0)+draft.income.reduce((t,[,value,f])=>t+Math.round(Number(value)*100*frequencies[f]/12),0)
  const fixed=db.fixed.reduce((t,j)=>t+j[1],0)+draft.fixed.reduce((t,[,v])=>t+Math.round(Number(v)*100),0)
  return '<div class="setupTotals">'+[['Monthly income',income],['Fixed bills',fixed],['After bills',income-fixed]].map(([label,value])=>'<div><small>'+label+'</small><b>'+cash(value)+'</b></div>').join('')+'</div>'
 }
 function savings(){
  const year=today.getFullYear()
  return '<p>These are optional. A checking statement can supply your starting balance. Leave fields blank to keep existing values.</p>'+
   '<div class="setupSavings"><label>Bank balance today ($)<input type="number" step=".01" data-entry="balance" placeholder="Optional" value="'+esc(draft.balance)+'"></label><label>Year-end balance goal ($)'+amount(draft.target,'target','Optional')+'</label><label>Goal year<select data-entry="year">'+[year,year+1].map(y=>'<option '+(y===Number(draft.year)?'selected':'')+'>'+y+'</option>').join('')+'</select></label></div>'+
   '<p>See your savings pace in Overview. Posted checking balances take priority over manual balances.</p>'
 }
 function statements(){
  return '<p>Download unlocked PDF statements from your bank. Drop them into this folder on your Mac.</p>'+
   '<div class="setupFolder"><code>~/Moneyboard/Statements</code>'+button('Open folder','folder')+'</div>'+
   '<div class="setupBanks">'+[['chase','Chase','Credit cards'],['citi','Citi Costco','Credit cards'],['wellsfargo','Wells Fargo','Cards & Everyday Checking']].map(([logo,name,kind])=>'<div><img class="serviceLogo" src="logos/'+logo+'.png" alt=""><div><b>'+name+'</b><small>'+kind+'</small></div></div>').join('')+'</div>'+
   '<p>Moneyboard checks every five seconds while open. Originals stay in the folder. You can also use Import PDFs on any tab.</p><small id="setupStatus" role="status">'+esc(folderState.status)+'</small>'
 }
 function draw(){
  dialog.innerHTML='<form id="setupForm"><div class="setupTop"><div data-tauri-drag-region="deep"><img src="mark.svg" width="22" alt=""> Moneyboard</div>'+button(db.setupComplete?'Cancel':'Skip setup','close','subtle')+'</div>'+
   '<ol>'+steps.map((label,i)=>'<li class="'+(i<=step?'reached':'')+'" '+(step===i?'aria-current="step"':'')+'>'+label+'</li>').join('')+'</ol>'+
   '<div class="setupContent"><h2 id="setupTitle" tabindex="-1">'+titles[step]+'</h2>'+(step<2?entries():step===2?savings():statements())+
   '<div id="setupError" role="alert"></div></div><div id="setupSummary">'+overview()+'</div>'+
   '<div class="setupActions">'+(step?button('Back','back','subtle'):'<small>Stored locally on this Mac</small>')+'<button class="next">'+(step===3?'Finish setup':'Continue')+' →</button></div></form>'
  $('#setupForm').onsubmit=advance
  $('#setupTitle').focus()
 }
 function open(){
  step=0
  draft={income:[['','','Monthly']],fixed:[['','','']],balance:'',target:'',year:today.getFullYear()}
  dialog.showModal()
  draw()
 }
 function complete(save){
  if(save){
   for(const [name,v,f] of draft.income)if(name.trim())db.income.push([name.trim(),Math.round(+v*100),f])
   for(const [name,v,d] of draft.fixed)if(name.trim())db.fixed.push([name.trim(),Math.round(+v*100),d?+d:null])
   if(draft.target!=='')db.targets[draft.year]=Math.round(+draft.target*100)
   if(draft.balance!=='')db.balances[date]=Math.round(+draft.balance*100)
   editingPlan.clear()
   removedBill=null
  }
  db.setupComplete=true
  dialog.close()
  render()
 }
 function advance(event){
  event.preventDefault()
  if(step<2){
   const items=step===0?draft.income:draft.fixed
   for(const [i,[name,v,d]] of items.entries()){
    if(!name.trim()&&!v&&(!step||!d))continue
    if(!name.trim()||!(+v>0)){
     $('#setupError').textContent='Enter a name and an amount above zero, or leave the row empty.'
     dialog.querySelector('[data-index="'+i+'"] [data-entry="'+(!name.trim()?0:1)+'"]').focus()
     return
    }
   }
  }
  if(step===3){complete(true);return}
  step++
  draw()
 }
 dialog.oninput=e=>{
  const field=e.target.dataset.entry
  if(field==null)return
  const row=e.target.closest('[data-index]')
  if(row)draft[step===0?'income':'fixed'][row.dataset.index][field]=e.target.value
  else draft[field]=e.target.value
  $('#setupError').textContent=''
  $('#setupSummary').innerHTML=overview()
 }
 dialog.onclick=async e=>{
  e.stopPropagation()
  const [action,i]=(e.target.dataset.setup||'').split(':')
  if(!action)return
  const rows=draft[step===0?'income':'fixed']
  if(action==='close'){complete(false);return}
  if(action==='folder'){
   try{await window.__TAURI__.core.invoke('open_folder')}
   catch{if($('#setupError'))$('#setupError').textContent='Open Finder and use Go to Folder with the path above.'}
   return
  }
  if(action==='back')step--
  if(action==='remove')rows.splice(+i,1)
  if(action==='add')rows.push(['','',step===0?'Monthly':''])
  draw()
  if(action==='add')dialog.querySelector('[data-index="'+(rows.length-1)+'"] input').focus()
 }
 dialog.oncancel=e=>{e.preventDefault();complete(false)}
 $('#openSetup').onclick=open
 if(!db.setupComplete)open()
})()
