const frequencies={'Weekly':52,'Biweekly':26,'Twice monthly':24,'Monthly':12,'Quarterly':4,'Yearly':1}
function monthlyPay(job,period=month.value){
 const [,amount,frequency='Monthly',,taxRate=0]=job
 if(job[6])return Math.round(teachingPay(job,period).gross*(1-taxRate/100))
 return Math.round(amount*frequencies[frequency||'Monthly']/12*(1-taxRate/100))
}
function monthActivity(period=month.value){
 const deposits=[],taxes=[],transfers=[]
 db.statements.forEach((s,i)=>{
  if(!s.deposits)return
  s.deposits.forEach((d,j)=>{
   if(!d.date.startsWith(period))return
   const entry={...d,id:i+':'+j}
   if(/franchise tax|taxrfd|irs treas|tax refund/i.test(d.name))taxes.push({...entry,refund:true})
   deposits.push(entry)
  })
  for(const r of s.rows)if(r.date.startsWith(period)&&/\bIRS\b|franchise tax|taxpymt/i.test(r.name))taxes.push(r)
  transfers.push(...(s.excluded||[]).filter(r=>r.date.startsWith(period)))
 })
 deposits.sort((a,b)=>a.date.localeCompare(b.date))
 const wages=deposits.filter(d=>d.wage??!!d.job)
 return {deposits,wages,taxes,transfers}
}
function bankDetails(activity){
 const {deposits,wages,taxes,transfers}=activity
 const estimate=d=>{
  const residual=d.grossPay-d.amount-(d.otherDeductions||0)
  const field=(key,label)=>'<label>'+label+'<input type="number" step=".01" min="0" data-paystub="'+d.id+':'+key+'" value="'+(d[key]?d[key]/100:'')+'"></label>'
  return '<div class="row stub">'+field('grossPay','Gross pay ($)')+field('otherDeductions','Non-tax deductions ($)')+'<small>'+(!d.grossPay?'Enter pay stub figures':residual<0?'Check pay stub amounts':cash(residual)+' estimated withholding · '+(100*residual/d.grossPay).toFixed(1)+'%')+'</small></div>'
 }
 const depositRow=d=>'<div class="line"><span class="grow">'+esc(d.name)+'<br><small>'+d.date+(d.job?' · Likely payroll':'')+'</small></span><b>'+cash(d.amount)+'</b>'+btn(wages.includes(d)?'Exclude':'Count as wage','wage:'+d.id)+'</div>'+(db.detectTaxes&&wages.includes(d)?estimate(d):'')
 return '<details class="bankDetails"><summary>Deposits, transfers & tax details · All statements</summary>'+
 '<p>Paychecks match your jobs automatically. Review which deposits qualify or estimate withholding using pay stubs.</p>'+
 wages.map(depositRow).join('')+'<details><summary>Other deposits</summary>'+deposits.filter(d=>!wages.includes(d)).map(depositRow).join('')+'</details>'+
 btn(db.detectTaxes?'Hide tax estimates':'Detect taxes','taxes')+
 (db.detectTaxes?taxes.map(t=>'<div class="line"><span class="grow">'+t.date+' · '+esc(t.name)+'</span>'+(t.refund?'Refund':'Payment')+' '+cash(t.amount)+'</div>').join(''):'')+
 '<details><summary>Excluded payments and transfers</summary>'+transfers.map(t=>'<div class="line"><span class="grow">'+t.date+' · '+esc(t.name)+'</span>'+cash(t.amount)+'</div>').join('')+'</details></details>'
}
function sameBill(name,r){
 const service=serviceFor(name)
 return service?service[0]===serviceFor(r.name)?.[0]:normalizedMerchant(name)===normalizedMerchant(displayMerchant(r.name))
}
function scheduleYear(job){
 return Object.keys(job[6].years).sort().pop()||String(now.getFullYear())
}
function averageGross(job){
 return teachingPay(job,scheduleYear(job)+'-01').annual/12
}
function averagePay(job){
 return job[6]?Math.round(averageGross(job)*(1-(job[4]||0)/100)):monthlyPay(job)
}
function paySuggestion(job,i){
 const key=jobKey(job[5]||job[0])
 if(job[6]){
  const year=scheduleYear(job),t=teachingPay(job,year+'-01')
  const controls=t.terms.map((term,q)=>'<div><label>Q'+(q+1)+' first class'+(q===0&&term.start&&job[6].tentative?' (tentative)':'')+'<input type="date" min="'+year+'-01-01" max="'+year+'-12-31" data-monthly="start:'+i+':'+q+'" value="'+term.start+'"></label><label>Hours per week<input type="number" min="0" max="168" step=".25" data-monthly="hours:'+i+':'+q+'" value="'+term.hours+'"></label></div>').join('')
  return '<div class="payHint"><div class="row"><b>'+cash(t.annual)+' gross per year</b>'+btn('Use manual pay','manualPay:'+i)+'</div><div class="fields terms">'+controls+'</div><p>Enter total weekly hours across classes. Overview uses the teaching dates to estimate each month.</p></div>'
 }
 const pay=fixedPaySuggestion(key)
 if(pay){
  const active=job[1]===pay.median&&job[2]==='Twice monthly'&&!job[4]
  return active?'':btn('Use fixed pay · '+cash(pay.median)+' twice monthly','usePay:'+i)
 }
 if(/^(TEACHING|TEACHER|TUTORING)$/.test(jobKey(job[0]))||/ ACADEMY$/i.test(job[5]||job[0]))return btn('Use teaching schedule','usePay:'+i)
 return ''
}
function applyPay(job){
 const key=jobKey(job[5]||job[0])
 const pay=fixedPaySuggestion(key)
 if(pay){
  job[1]=pay.median;job[2]='Twice monthly';job[4]=0
 }else if(/^(TEACHING|TEACHER|TUTORING)$/.test(jobKey(job[0]))||/ ACADEMY$/i.test(job[5]||job[0])){
  const preset=db.teachingPreset
  const terms=Array.from({length:4},(_,q)=>({start:q===0?preset?.start||'':'',hours:preset?.hours??0}))
  const year=preset?.start?.slice(0,4)||now.getFullYear()
  job[6]={years:{[year]:terms},tentative:!!preset?.start,hours:{},manual:job.slice(1,4)}
  job[1]=preset?.rate??0
  job[2]='Monthly'
 }
}
function paydayFields(job,i){
 const frequency=job[2]||'Monthly'
 if(frequency!=='Monthly'&&frequency!=='Twice monthly'){
  return '<label>Pay date<input type="date" data-monthly="date:'+i+'" value="'+esc(job[3]||'')+'"></label>'
 }
 const days=frequency==='Twice monthly'?'15th & month-end':'Month-end'
 return '<div class="paySchedule"><small>Expected pay</small><b>'+days+'</b></div>'
}
const editingPlan=new Set()
function planHeader(key,title,add){
 const editing=editingPlan.has(key)
 return '<div class="row planHeader"><h2>'+title+'</h2><div>'+btn(editing?'Done':'Edit','editPlan:'+key)+btn(add,'add:'+key)+'</div></div>'
}
function jobSummary(job){
 const [name,,frequency]=job
 return '<div class="line planJob">'+serviceIcon(name)+'<b class="grow">'+esc(name)+'</b><small>'+esc(job[6]?'Quarter schedule':frequency||'Monthly')+'</small><b class="planAmount">'+cash(averagePay(job))+'<small>/mo</small></b></div>'
}
function billSummary([name,amount,day],payment){
 const last=payment?'<small class="lastPayment">Last paid · '+payment.date+' · '+esc(displayMerchant(payment.name))+' · '+cash(payment.amount)+'</small>':''
 return '<div class="line planBill">'+serviceIcon(name)+'<div class="grow"><b>'+esc(name)+'</b>'+last+'</div>'+
  (payment?bankBadge(payment):'')+'<small class="billDay">'+(day?'Due day '+day:'')+'</small><b class="planAmount">'+cash(amount)+'</b></div>'
}
function monthlies(plan,fixed,input,matches){
 const planned=plan.income.reduce((n,job)=>n+averagePay(job),0)
 const moneyInput=(key,i,label,value,max,step)=>'<label>'+label+'<input type="number" min="0" max="'+max+'" step="'+step+'" data-monthly="'+key+':'+i+'" value="'+(value??'')+'"></label>'
 const employer=(i,value)=>'<details class="alias"><summary>Match a different employer</summary><label>Statement name<input data-monthly="employer:'+i+'" value="'+esc(value||'')+'"></label></details>'
 const jobs=!editingPlan.has('income')?plan.income.map(jobSummary).join(''):plan.income.map(([name,amount,freq='Monthly',date='',rate=0],i)=>
  '<div class="job"><div class="jobHead">'+serviceIcon(name)+'<b>'+esc(name)+'</b>'+(plan.income[i][6]?'':paySuggestion(plan.income[i],i))+'</div>'+(plan.income[i][6]?paySuggestion(plan.income[i],i):'')+'<div class="fields"><label>Job'+input(name,'income',i,0,'Job')+'</label><label>'+(plan.income[i][6]?'Hourly rate ($)':'Pay per period ($)')+input(amount,'income',i,1,plan.income[i][6]?'Hourly rate':'Pay per period')+'</label>'+(plan.income[i][6]?'':'<label>Frequency<select data-monthly="frequency:'+i+'">'+Object.keys(frequencies).map(f=>'<option '+((freq||'Monthly')===f?'selected':'')+'>'+f+'</option>').join('')+'</select></label>'+paydayFields(plan.income[i],i))+'</div>'+
  '<div class="row">'+moneyInput('rate',i,'Est. tax % if gross',rate,100,.01)+'<b>'+cash(averagePay(plan.income[i]))+'/mo</b>'+btn('Remove','remove:income:'+i)+'</div>'+employer(i,plan.income[i][5])+'</div>').join('')
 const dismissed=[]
 let activeTotal=0
 const detected=recurring.map((r,i)=>{
  const day=Number(r.day)
  const suffix=day>=11&&day<=13?'th':({1:'st',2:'nd',3:'rd'}[day%10]||'th')
  const formatDate=date=>new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
  const included=plan.fixed.some(b=>sameBill(b[3]||b[0],r))
  if(!included&&db.dismissedCharges?.includes(r.dismissId)){
   dismissed.push('<div class="line">'+serviceIcon(r.label)+'<div class="grow"><b>'+esc(r.label)+'</b><br><small>Last recorded charge '+formatDate(r.date)+'</small></div>'+bankBadge(r)+'<b>'+cash(r.amount)+'</b>'+btn('Restore','restoreCharge:'+i)+'</div>')
   return ''
  }
  activeTotal+=r.amount
  const action=included?'<small>In plan</small>':btn('Add to plan','subscribe:'+i)+'<button class="dismissCharge" data-action="dismissCharge:'+i+'" aria-label="Mark '+esc(r.label)+' as canceled" title="Already canceled? Hide until another charge appears.">×</button>'
  return '<div class="line subscription">'+serviceIcon(r.label)+'<div class="grow"><b>'+esc(r.label)+'</b><br><small>Ongoing · Monthly on the '+day+suffix+'<br>First seen '+formatDate(r.firstSeen)+' · Last recorded charge '+formatDate(r.date)+'</small></div>'+bankBadge(r)+'<b>'+cash(r.amount)+'</b>'+action+'</div>'
 }).join('')
 const hidden=dismissed.length?'<details id="dismissedCharges"><summary>Marked as canceled ('+dismissed.length+')</summary><p>Hidden from recurring totals until another charge appears. This does not cancel a service or remove past spending.</p>'+dismissed.join('')+'</details>':''
 return '<article><h2>Monthly plan</h2>'+
 '<div class="planTotals"><div>Monthly pay<b>'+cash(planned)+'</b></div><div>Recurring bills<b>'+cash(fixed)+'</b></div><div>After bills<b>'+cash(planned-fixed)+'</b></div></div></article>'+
 '<article class="planSection" id="jobs">'+planHeader('income','Jobs','+ Add job')+(jobs||empty('No jobs added.'))+'</article>'+
 '<article class="planSection" id="bills">'+planHeader('fixed','Planned recurring bills','+ Add recurring')+
 (removedBill?'<div class="row undoBill" role="status"><span>Removed '+esc(removedBill.bill[0])+' from the plan.</span>'+btn('Undo','undoBill')+'</div>':'')+
 (plan.fixed.map(([n,v,day],i)=>editingPlan.has('fixed')?
  '<div class="fields bill">'+serviceIcon(n)+'<label>Bill'+input(n,'fixed',i,0,'Bill name')+'</label><label>Monthly ($)'+input(v,'fixed',i,1,'Bill amount')+'</label>'+moneyInput('day',i,'Due day (1–31)',day,31,1)+btn('Remove','remove:fixed:'+i)+'</div>':
  billSummary(plan.fixed[i],matches[i])).join('')||empty('No recurring bills added.'))+'</article>'+
 '<article id="recurring"><div class="row"><h2>Recurring charges</h2><b>'+cash(activeTotal)+'/mo</b></div><p>Ongoing means the same account was charged on the same day in the two latest covered months. First seen marks the earliest charge in the current monthly run, which may be later than signup. Only bills you add count toward your plan.</p>'+(detected||empty(dismissed.length?'No active recurring charges.':'No same-day charges found for two consecutive months.'))+hidden+'</article>'
}
function updateMonthly(el){
 const [key,i,q]=el.dataset.monthly.split(':')
 if(['start','hours'].includes(key)){
  const job=list('income')[i],schedule=job[6],year=scheduleYear(job)
  if(!el.checkValidity()){el.reportValidity();return}
  const terms=schedule.years[year]??=teachingPay(job,year+'-01').terms
  const start=el.value
  if(key==='start'&&start&&(new Date(Date.parse(start)+63*86400000).getUTCFullYear()!==+year||
   terms.some((term,j)=>j!==+q&&term.start&&Math.abs(Date.parse(start)-Date.parse(term.start))<70*86400000))){
   notice.textContent='Choose non-overlapping 10-week quarters within '+year+'.'
   el.value=terms[q].start
   return
  }
  if(key==='start'&&q==='0')schedule.tentative=false
  terms[q][key]=key==='start'?start:+el.value
  render()
  return
 }
 if(key==='day'){
  const day=el.value?Math.min(31,Math.max(1,Math.round(+el.value))):null
  list('fixed')[i][2]=day
  el.value=day??''
  // Do not replace a pending click target on blur.
  localStorage.moneyboard=JSON.stringify(db)
  return
 }
 else if(key==='employer')list('income')[i][5]=el.value.trim()
 else list('income')[i][{frequency:2,date:3,rate:4}[key]]=key==='rate'?Math.max(0,Math.min(100,+el.value)):el.value
 render()
}

// A posted transaction can settle at most one planned bill. Keep the plan intact.
function matchBills(bills,rows,latest=false){
 const used=new Set()
 const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
 return bills.map(([name,amount,day,alias])=>{
  const rent=/^(rent|monthly rent|apartment rent|housing rent|bilt rent|.+ rent)$/.test(normalize(name))
  name=alias||name
  const label=normalize(name)
  if(!label)return null
  const matches=rows.filter(r=>{
   if(r.amount<=0||used.has(r.id))return false
   if(sameBill(name,r))return true
   const merchant=normalize(r.name)
   if(rent&&!alias){
    if(/car rent|rent a car|rental car|mortgage/.test(merchant))return false
    if(/\bbiltrent\b|\brent\b|\b[a-z]+onthe[a-z]+rent\b/.test(merchant))return true
    return r.cat==='Housing'&&amount>0&&Math.abs(r.amount-amount)<=amount*.1
   }
   const key=label.replace(/ (payment|subscription|bill)$/,'')
   if(key.length<3||['car','auto','card','loan','utility'].includes(key))return false
   return (' '+merchant+' ').includes(' '+key+' ')&&Math.abs(r.amount-amount)<=Math.max(100,amount*.2)
  })
  const score=r=>Math.abs(r.amount-amount)+(day?Math.abs(+r.date.slice(-2)-day)*100:0)
  const found=matches.sort((a,b)=>(latest&&b.date.localeCompare(a.date))||score(a)-score(b))[0]
  if(found)used.add(found.id)
  return found||null
 })
}
