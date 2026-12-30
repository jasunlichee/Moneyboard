const $=q=>document.querySelector(q),month=$('#month'),notice=$('#notice')
const pages=['Overview','Transactions',null,'Monthlies','Goals','Statements']
const existingProfile=JSON.parse(localStorage.moneyboard||'null')
let page=0,query='',db=existingProfile||{statements:[],income:[],fixed:[],goals:[],expected:[],plans:{},setupComplete:false}
db.setupComplete??=true
db.targets??={}
db.balances??={}
loadTransferRules()
let removedBill=null
const now=new Date()
month.value=db.month||now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const cash=n=>(n/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
const sum=a=>a.reduce((v,r)=>v+r.amount,0)
const btn=(title,action)=>'<button data-action="'+action+'">'+title+'</button>'
const empty=s=>'<div class="empty">'+s+'</div>'
const bar=p=>'<div class="bar"><div style="width:'+Math.max(0,Math.min(100,p))+'%"></div></div>'
const categories=[...new Set([...Object.keys(rules),...(db.customCategories||[])])]
function applyTheme(){
 const dark=localStorage.theme==='dark'
 $('body').className=dark?'dark':''
 $('#theme').textContent=dark?'☀  Light mode':'☾  Dark mode'
}
$('#theme').onclick=()=>{
 localStorage.theme=localStorage.theme==='dark'?'light':'dark'
 applyTheme()
}
applyTheme()
let recurring=[],selectedDay='',selectedCat='',largestFirst=false,periodKey=''
let dailySpending=false
const navIcons=[
 '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 '<path d="M3 7h18l-4-4M21 17H3l4 4"/>',
 null,
 '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M7 15h3m4 0h3"/>',
 '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 '<path d="M5 3h10l4 4v14H5zM14 3v5h5M9 12h6m-6 4h6"/>'
]
$('nav').innerHTML=pages.map((p,i)=>!p?'':'<button data-action="page:'+i+'"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+navIcons[i]+'</svg><span>'+p+'</span></button>').join('')
function render(){
 db.month=month.value
 try{localStorage.moneyboard=JSON.stringify(db)}
 catch(error){
  console.error(error)
  notice.textContent='Changes could not be saved locally. Keep Moneyboard open until storage is available.'
 }
 let html
 try{html=pageContent()}
 catch(error){
  console.error(error)
  html='<article role="alert"><h2>Couldn’t load '+pages[page]+'</h2><p>'+esc(error.message)+'</p>'+btn('Try again','page:'+page)+'</article>'
 }
 const dismissedOpen=page===3&&$('#dismissedCharges')?.open
 const bankOpen=page===5&&$('.bankDetails')?.open
 $('section').innerHTML=html
 $('h1').textContent=pages[page]
 const settings=$('#goalSettings')
 settings.hidden=page!==4
 settings.innerHTML=page===4?goalSettings():''
 for(const button of $('nav').children||[]){
  const selected=button.dataset.action==='page:'+page
  button.classList.toggle('on',selected)
  if(selected)button.setAttribute('aria-current','page')
  else button.removeAttribute('aria-current')
 }
 if(dismissedOpen&&$('#dismissedCharges'))$('#dismissedCharges').open=true
 if(bankOpen&&$('.bankDetails'))$('.bankDetails').open=true
 if(page===5&&$('#folderStatus'))showFolderStatus()
}
function pageContent(){
 updatePicker()
 const all=transactionRows()
 if(page===4)return monthlyGoals(all)
 const rows=all.filter(r=>r.date.startsWith(month.value))
 if(page===3)recurring=activeSubscriptions(all)
 const plan=db
 const total=k=>plan[k].reduce((v,r)=>v+r[1],0)
 const activity=monthActivity(page===3||page===5?'':month.value)
 const jobMatches=matchJobs(plan.income,activity.wages)
 const matches=matchBills(plan.fixed,page===3?all:rows,page===3)
 const income=jobMatches.reduce((a,r)=>a+r.estimate,0),fixed=plan.fixed.reduce((n,r,i)=>n+(matches[i]?0:r[1]),0),net=sum(rows),spent=fixed+net,left=income-spent
 let html=''
 if(page===0){
  const key=zoomMonth?month.value:month.value.slice(0,4)
  if(key!==periodKey){selectedCat=selectedDay='';periodKey=key}
  const period=zoomMonth?new Date(month.value+'-01T12:00:00').toLocaleDateString('en-US',{month:'long',year:'numeric'}):key
  const entries=zoomMonth?rows:all.filter(r=>r.date.startsWith(key+'-'))
  const annotations=matchHistory(entries,key)
  const capRows=zoomMonth&&typeof withPhone==='function'?withPhone(rows,key):rows
  html=bankChart(entries,annotations)+(zoomMonth?'<article class="capPanel"><h2>'+period+' spending cap</h2>'+capMeter(sum(outsideMonthlies(capRows,matchBills(db.fixed,capRows))),capRows.length-rows.length)+'</article>':'')+spendingPanel(entries,period)
  if(zoomMonth)html+='<div class="stats">'+[['Available after spending',left,'Before goal contributions'],['Monthly income',income,cash(jobMatches.reduce((a,m)=>a+sum(m.paid),0))+' matched pay · rest planned'],['Including unpaid bills',spent,cash(fixed)+' planned · '+cash(net)+' net imported']].map(([n,v,d],i)=>'<article class="'+(i?'':'hero')+'">'+n+'<strong class="'+(v<0?'negative':'')+'">'+cash(v)+'</strong><small>'+d+'</small></article>').join('')+'</div>'
 }
 if(page===1){
 const periodRows=zoomMonth?rows:all.filter(r=>r.date.startsWith(month.value.slice(0,4)))
 matchHistory(periodRows,zoomMonth?month.value:month.value.slice(0,4))
 const filtered=periodRows.filter(r=>(displayMerchant(r.name)+' '+(r.original||r.name)+' '+r.cat+' '+r.bank).toLowerCase().includes(query.toLowerCase()))
 html='<article><div class="row"><input id="search" placeholder="Search merchants or categories" value="'+esc(query)+'"><b>'+filtered.length+' entries · '+cash(sum(filtered))+'</b></div><p>Categories are estimated locally. Edit a category to correct it or remember a merchant for future imports.</p>'+ (filtered.map(purchaseCard).join('')||empty('No matching activity for this period.'))+'</article>'
 }
 const input=(v,k,i,j,label)=>'<input aria-label="'+label+'" data-field="'+k+':'+i+':'+j+'" '+(j?'type="number" min="0" step=".01"':'')+' value="'+esc(j?v/100:v)+'">'
 if(page===3)html=monthlies(plan,total('fixed'),input,matches)
 if(page===5)html=folderPanel()+'<article><h2>Statement library</h2><p>Chase, Citi Costco, Wells Fargo cards and Everyday Checking · Select one or more unlocked PDF statements. Only parsed entries are stored locally. Purchases are checked against the printed total. Card fees, interest and cash advances are excluded. Review checking activity below.</p>'+bankDetails(activity)+(db.statements.map((s,i)=>'<div class="line"><div class="grow"><b>'+bankBadge(s)+'</b><br><small>Closed '+s.close+' · '+s.rows.length+' entries</small></div>'+cash(s.gross)+(s.deposits?' spent · '+cash(s.credit)+' deposited ':' purchased ')+btn('Remove','delete:'+i)+'</div>').join('')||empty('Import your first statement to get started.'))+'</article>'
 return html
}
function list(k){return db[k]}
document.onclick=e=>{
 const action=e.target.closest('[data-action]')?.dataset.action
 if(!action){
  if(calendarOpen&&!e.target.closest('#period')){calendarOpen=false;updatePicker()}
  return
 }
 notice.textContent=''
 const [a,k,i]=action.split(':')
 if(calendarAction(a,k))return
 if(page===4&&['editGoals','cancelGoals','saveGoals','goalReview'].includes(a)){goalAction(a,k);return}
 if(a==='remove'&&k==='fixed'&&page===3&&editingPlan.has('fixed')){
  const [bill]=db.fixed.splice(Number(i),1)
  if(bill)removedBill={bill,index:Number(i)}
  render()
  return
 }
 if(a==='undoBill'&&removedBill){
  db.fixed.splice(removedBill.index,0,removedBill.bill)
  removedBill=null
 }
 if(a==='usePay')applyPay(list('income')[k])
 if(a==='manualPay'){
  const job=list('income')[k]
  const [amount,frequency,date]=job[6].manual
  job[1]=amount;job[2]=frequency;job[3]=date;job.length=6
 }
 if(a==='dismissCharge'||a==='restoreCharge'){
  const r=recurring[+k]
  if(!r||list('fixed').some(b=>sameBill(b[3]||b[0],r)))return
  const ids=new Set(db.dismissedCharges||[])
  if(a==='dismissCharge')ids.add(r.dismissId)
  else ids.delete(r.dismissId)
  db.dismissedCharges=[...ids]
 }
 if(a==='subscribe'){
  removedBill=null
  const r=recurring[+k]
  if(r&&!list('fixed').some(b=>sameBill(b[3]||b[0],r)))list('fixed').push([r.label,r.amount,+r.day])
 }
 if(a==='editcat'){updatePicker();categoryDialog(k+':'+i);return}
 if(a==='chart')dailySpending=k==='spending'
 if(a==='day'){selectedDay=selectedDay===k?'':k;selectedCat=''}
 if(a==='cat'){const cat=k==='credits'?k:categories[+k];selectedCat=selectedCat===cat?'':cat;selectedDay=''}
 if(a==='sortitems')largestFirst=!largestFirst
 if(a==='clearfilter')selectedDay=selectedCat=''
 if(a==='zoom'){
  zoomMonth=zoomMonth===+k?0:+k
  if(zoomMonth)month.value=month.value.slice(0,5)+String(zoomMonth).padStart(2,'0')
 }
 if(a==='target'){
  const el=$('#annualTarget')
  if(!el.value||!el.reportValidity())return
  db.targets[month.value.slice(0,4)]=Math.round(+el.value*100)
 }
 if(a==='balance'){
  const date=$('#anchorDay').value,el=$('#anchorValue')
  if(!date||!el.value||!el.reportValidity())return
  if(db.statements.some(s=>s.start&&s.start<=date&&s.close>=date)){
   notice.textContent='This date already has a posted statement balance.'
   return
  }
  db.balances[date]=Math.round(+el.value*100)
  month.value=date.slice(0,7)
  zoomMonth=0
 }
 if(a==='folder'){window.__TAURI__.core.invoke('open_folder').catch(err=>notice.textContent=String(err));return}
 if(a==='page'){removedBill=null;editingPlan.clear();page=+k;query='';render();window.scrollTo(0,0);return}
 if(a==='taxes')db.detectTaxes=!db.detectTaxes
 if(a==='wage'){
  const d=db.statements[k].deposits[i]
  d.wage=!(d.wage??!!d.job)
 }
 if(a==='editPlan'){
  if(editingPlan.has(k))editingPlan.delete(k)
  else editingPlan.add(k)
 }
 if(a==='add'&&page===3){
  editingPlan.add(k)
  const index=list(k).push(['New '+(k==='income'?'job':'expense'),0])-1
  render()
  const field=$('[data-field="'+k+':'+index+':0"]')
  field.focus()
  field.select()
  return
 }
 if(a==='remove'&&k!=='fixed'&&confirm('Remove this entry?'))list(k).splice(i,1)
 if(a==='delete'&&confirm('Remove this statement and its transactions?'))db.statements.splice(k,1)
 render()
}
document.oninput=e=>{
 const el=e.target
 if(el.id==='search'){query=el.value;const pos=el.selectionStart;render();$('#search').focus();$('#search').setSelectionRange(pos,pos)}
 if(el.dataset.field){
 const [k,i,j]=el.dataset.field.split(':')
 list(k)[i][j]=+j?Math.max(k==='goals'&&j==='1'?1:0,Math.round(+el.value*100)):el.value
 localStorage.moneyboard=JSON.stringify(db)
 }
}
document.onchange=e=>{
 const el=e.target
 if(el.dataset.paystub){
  const [i,j,key]=el.dataset.paystub.split(':')
  db.statements[i].deposits[j][key]=Math.max(0,Math.round(+el.value*100))
  localStorage.moneyboard=JSON.stringify(db)
  return
 }
 if(el.dataset.monthly){updateMonthly(el);return}
 if(el===month&&month.value){zoomMonth=+month.value.slice(5);render()}
}
document.addEventListener('focusout',e=>{
 if(e.target.dataset.field&&page!==3)setTimeout(()=>{if(document.activeElement===document.body)render()},160)
})
$('#upload').onclick=()=>$('#files').click()
$('#files').onchange=async e=>{
 const messages=[],added=[]
 for(const file of Array.from(e.target.files)){
 try{
 const s=parsePDF(await window.__TAURI__.core.invoke('read_pdf',await file.arrayBuffer()))
 if(!addStatement(s)){messages.push(s.bank+' '+s.close+' already imported');continue}
 added.push(s)
 messages.push(s.bank+' · '+s.close+' · '+cash(s.gross)+(s.deposits?' checking spending verified':' purchases verified'))
 }catch(err){messages.push(file.name+' · '+(err.message||err))}
 }
 if(added.length){zoomMonth=0;month.value=added.map(s=>s.close.slice(0,7)).sort().pop();page=0}
 e.target.value='';notice.textContent=messages.join('\n');render()
}
render()

if(window.__TAURI__){
 scanFolder()
 setInterval(()=>scanFolder(),5000)
 window.addEventListener('focus',()=>scanFolder())
}

const refreshButton=$('#refresh')
async function refreshDashboard(){
 if(refreshButton.disabled)return
 refreshButton.disabled=true
 refreshButton.textContent='Refreshing…'
 try{await scanFolder(true);await window.syncThrifty?.()}
 finally{
  refreshButton.disabled=false
  refreshButton.textContent='↻ Refresh'
 }
}
refreshButton.onclick=refreshDashboard
window.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&calendarOpen){calendarOpen=false;updatePicker();return}
 if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.key.toLowerCase()==='r'){
  event.preventDefault()
  if(!event.repeat)refreshDashboard()
 }
})

function spendingPanel(rows,period){
 const charges=rows.filter(r=>r.amount>0)
 const gross=sum(charges)
 const credits=gross-sum(rows)
 const palette=['#256955','#dc9553','#517fbb','#9775ae','#63a78c','#d47369','#7f994e','#997044','#517a84','#798384','#6769b3','#a38467']
 // Only collapse the presentation. Compare integer cents before rounding percentages.
 const totals=new Map()
 for(const r of charges)totals.set(r.cat,(totals.get(r.cat)||0)+r.amount)
 const bucket=cat=>totals.get(cat)*100>gross?cat:'Other'
 const grouped=new Map()
 for(const [cat,amount] of totals){
  const key=bucket(cat)
  grouped.set(key,(grouped.get(key)||0)+amount)
 }
 const groups=Array.from(grouped,([cat,total])=>({cat,total,i:categories.indexOf(cat)})).sort((a,b)=>b.total-a.total)
 if(selectedCat&&selectedCat!=='credits'&&!grouped.has(selectedCat))selectedCat=''
 const percentage=total=>{
  const pct=total*100/gross
  if(pct<0.1)return '&lt;0.1%'
  if(pct>1&&pct<1.05)return '&gt;1%'
  return Number(pct.toFixed(1))+'%'
 }
 const byDay=selectedDay?rows.filter(r=>r.date===selectedDay):rows
 const filtered=byDay.filter(r=>selectedCat==='credits'?r.amount<0:selectedCat?bucket(r.cat)===selectedCat&&r.amount>0:true)
 const items=[...filtered].sort((a,b)=>largestFirst?b.amount-a.amount:b.date.localeCompare(a.date))
 const strip=groups.map(g=>'<span style="background:'+ThriftyCategoryStyles.color(g.cat,db.categoryAppearances?.[g.cat])+';width:'+100*g.total/gross+'%"></span>').join('')
 const labels=groups.map(g=>'<button class="category" aria-pressed="'+(selectedCat===g.cat)+'" data-action="cat:'+g.i+'"><span class="dot" style="background:'+ThriftyCategoryStyles.color(g.cat,db.categoryAppearances?.[g.cat])+'"></span><span class="grow"><img class="sharedCategoryIcon" width="16" height="16" src="category-icons/'+ThriftyCategoryStyles.resolve(g.cat,db.categoryAppearances?.[g.cat]).icon+'.png" alt=""> '+esc(g.cat)+'</span><small>'+percentage(g.total)+'</small><b>'+cash(g.total)+'</b></button>').join('')
 const filter=selectedDay||selectedCat
 const title=selectedDay||(selectedCat==='credits'?'Credits':selectedCat)||'All transactions'
 return '<div class="row periodHeading"><h2>'+period+' spending</h2><small>Checking and cards · By transaction date</small></div>'+
 '<div class="grid spending"><article><b>Spending breakdown</b><strong>'+cash(sum(rows))+'</strong><small>Net of credits</small>'+
 (gross?'<div class="splitBar">'+strip+'</div>'+labels:'')+
 '<div class="row subtotal"><span>Before credits</span><b>'+cash(gross)+'</b></div>'+
 (credits?'<button class="category" data-action="cat:credits" aria-pressed="'+(selectedCat==='credits')+'"><span class="grow">Credits</span><b>−'+cash(credits)+'</b></button>':'')+
 '<p>Other includes categories at 1% or less of spending before credits. Select a category to see its charges.</p></article>'+
 '<article class="purchases"><div class="row"><div class="grow"><b>'+esc(title)+'</b><br><small>'+items.length+(items.length===1?' entry · ':' entries · ')+cash(sum(items))+'</small></div>'+(filter?btn('Clear','clearfilter'):'')+btn(largestFirst?'Largest first ↓':'Newest first ↓','sortitems')+'</div>'+
 '<div class="itemList">'+(items.map(purchaseCard).join('')||empty('No imported transactions for this selection.'))+'</div></article></div>'
}
