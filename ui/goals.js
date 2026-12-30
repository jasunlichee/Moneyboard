// A year owns one balance target, also used by Overview. Amounts are cents.
let goalMonth
function selectedGoalYear(){return +goalMonth.slice(0,4)}
function goalPeriodPicker(){
 const today=new Date()
 goalMonth??=zoomMonth?month.value:today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')
 return periodPicker(goalMonth,+goalMonth.slice(-2))
}
function goalAction(action,key){
 const editor=$('#goalEditor')
 if(action==='editGoals'){
  const year=selectedGoalYear()
  editor.innerHTML='<h2 id="goalTitle">Edit goals</h2><div class="goalInput">'+
   '<label>Bank balance by December 31, '+year+' ($)<input type="number" id="goalAmount" min="0" required step=".01" value="'+(db.targets[year]||0)/100+'"></label>'+
   '<label>Monthly cap outside Monthlies ($)<input id="spendingCap" type="number" required min="0" step=".01" value="'+monthlyCap()/100+'"></label>'+
   '<small>The cap applies to every month. Set the year-end balance to zero to turn off the savings goal.</small>'+
   '<div class="row">'+btn('Cancel','cancelGoals')+btn('Save','saveGoals')+'</div></div>'
  editor.showModal()
  return true
 }
 if(action==='cancelGoals'){editor.close();return true}
 if(action==='saveGoals'){
  const cap=$('#spendingCap'),target=$('#goalAmount')
  if(!cap.reportValidity()||!target.reportValidity())return true
  editor.close()
  db.spendingCap=Math.round(+cap.value*100)
  db.targets[selectedGoalYear()]=Math.round(+target.value*100)
  notice.textContent='Monthly cap and '+selectedGoalYear()+' target saved.'
 }else if(action==='goalReview'){
  month.value=key
  zoomMonth=+key.slice(-2)
  page=0
  selectedDay=selectedCat=''
 }else return false
 render()
 window.scrollTo(0,0)
 return true
}
function monthlyCap(){
 return db.spendingCap??100000
}
function outsideMonthlies(entries,matches){
 const paid=new Set(matches.filter(Boolean).map(r=>r.id))
 return entries.filter(r=>!paid.has(r.id))
}
function capMeter(spent,pending=0){
 const cap=monthlyCap(),left=cap-spent
 const percent=cap?Math.max(0,Math.min(100,100*spent/cap)):spent>0?100:0
 return '<div class="capMeter'+(left<0?' exceeded':'')+'"><div class="row"><span>'+cash(spent)+' of '+cash(cap)+' outside Monthlies</span><b>'+cash(Math.abs(left))+(left<0?' over cap':' left under cap')+'</b></div><div class="capTrack"><div style="width:'+percent+'%"></div></div><small>'+(pending?'Includes '+pending+' pending Thrifty purchases.':'Based on imported purchases and refunds.')+' Matched bills are excluded.</small></div>'
}
function goalReport(year,rows,today=new Date()){
 const history=balanceHistory(db.statements,db.balances)
 const target=db.targets[year]||0
 const plan=savingsPath(year,target,history)
 const current=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')
 const accounts=new Map()
 for(const s of db.statements){
  if(!s.close)continue
  const id=s.bank+'|'+s.card
  if(!accounts.has(id))accounts.set(id,[])
  accounts.get(id).push(s)
 }
 // Keep the original milestones. Spread any verified deficit across the
 // remaining months without increasing spending limits after a good month.
 const completed=Number(current.slice(0,4))===year?Number(current.slice(-2))-1:0
 const priorEnd=isoDay(Date.parse(current+'-01')-dayMs)
 const priorBalance=history.get(priorEnd)?.value
 const deficit=plan&&completed&&priorBalance!=null?Math.max(0,plan.at(priorEnd)-priorBalance):0
 const months=monthNames.map((name,index)=>{
  const key=year+'-'+String(index+1).padStart(2,'0')
  const last=isoDay(Date.parse(shiftMonth(key,1)+'-01')-dayMs)
  const past=key<current,future=key>current
  const imported=rows.filter(r=>r.date.startsWith(key))
  const entries=typeof withPhone==='function'?withPhone(imported,key):imported
  const wages=monthActivity(key).wages
  const jobs=matchJobs(db.income,wages,key)
  const income=sum(wages)+(past?0:jobs.reduce((v,j)=>v+j.remaining,0))
  const matches=matchBills(db.fixed,entries)
  const fixed=db.fixed.reduce((total,b,i)=>total+(matches[i]?.amount??(past?0:b[1])),0)
  const paidBills=sum(matches.filter(Boolean))
  const other=outsideMonthlies(entries,matches)
  const spent=sum(other)
  const milestone=plan?.at(last)
  const baseSave=plan?milestone-(index?plan.at(isoDay(Date.parse(key+'-01')-dayMs)):plan.start):0
  const catchUp=past?0:Math.round(deficit*(index+1-completed)/(12-completed))-Math.round(deficit*(index-completed)/(12-completed))
  const save=baseSave+catchUp
  const available=income-fixed-save
  const budget=Math.min(monthlyCap(),available)
  const actual=history.get(last)?.value
  const missing=[...accounts.values()].filter(list=>{
   if(list[0].deposits)return !(list.some(s=>s.start<=key+'-01'&&s.close>=key+'-01')&&list.some(s=>s.start<=last&&s.close>=last))
   // Card statements contain closing dates. Look for consecutive closes bracketing month-end.
   return !(list.some(s=>s.close.startsWith(key))&&list.some(s=>s.close===last||s.close.startsWith(shiftMonth(key,1))))
  }).map(([s])=>s.bank+' • '+s.card)
  const empty=past&&!entries.length&&!wages.length&&actual==null
  const partial=past&&!empty&&(missing.length>0||actual==null||!accounts.size)
  const byCategory=new Map()
  for(const r of other)byCategory.set(r.cat,(byCategory.get(r.cat)||0)+r.amount)
  return {name,key,last,past,future,empty,partial,missing,income,received:sum(wages),paidBills,fixed,spent,available,budget,save,catchUp,milestone,actual,byCategory}
 })
 return {year,target,plan,months,current}
}
function goalSettings(){
 const year=selectedGoalYear(),target=db.targets[year]
 return '<div><small>'+year+' target</small><b>'+(target?cash(target):'Unset')+'</b></div>'+
  '<div><small>Monthly cap</small><b>'+cash(monthlyCap())+'</b></div>'+btn('Edit','editGoals')
}
function goalDetail(m){
 const ranked=[...m.byCategory].sort((a,b)=>b[1]-a[1])
 return '<article class="goalDetail"><div class="row"><h2>Spending outside Monthlies</h2>'+btn('Review purchases','goalReview:'+m.key)+'</div>'+
 (ranked.map(([name,amount])=>'<div class="line"><span class="grow">'+esc(name)+'</span><b>'+cash(amount)+'</b></div>').join('')||'<p>No purchases outside Monthlies recorded.</p>')+'</article>'
}
function statementNote(){
 if(typeof phoneFeed!=='undefined'&&phoneFeed)return '<small class="statementNote">Thrifty last synced at '+esc(phoneFeed.time)+' · Includes phone purchases pending statement reconciliation.</small>'
 const latest=db.statements.map(s=>s.close).filter(Boolean).sort().pop()
 const date=latest?new Date(latest+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):''
 return '<small class="statementNote">'+(date?'Latest statement closed '+esc(date)+'. Account dates vary.':'No statements imported.')+' Thrifty isn’t connected. Spending isn’t live.</small>'
}

function monthlyGoals(rows){
 const {year,target,plan,months}=goalReport(selectedGoalYear(),rows)
 const m=months[+goalMonth.slice(-2)-1]
 if(m.empty)return '<article><h2>No activity for '+m.name+' '+year+'</h2>Import statements for this month to review spending.</article>'
 const left=m.budget-m.spent
 const actual=m.paidBills+m.spent
 const due=m.fixed-m.paidBills
 const limit=Math.max(0,m.budget)
 const metric=(label,value,note)=>'<div><small>'+label+'</small><b>'+value+'</b><small>'+note+'</small></div>'
 const summary='<article class="monthlyGoal"><div class="goalHero"><div><small>'+m.name+' '+year+' · '+(m.partial?'Partial estimate':m.past?'Recorded':m.future?'Planned':typeof phoneFeed!=='undefined'&&phoneFeed?'Thrifty + statements':'Statement estimate')+'</small><h2>'+
 (m.past?(left<0?'Over budget':'Under budget'):m.future?'Planned spending outside Monthlies':'Estimated amount left outside Monthlies')+'</h2></div><strong>'+cash(m.past?Math.abs(left):Math.max(0,left))+'</strong></div>'+
 '<div class="capTrack"><div style="width:'+Math.min(100,Math.max(0,limit?m.spent/limit*100:m.spent>0?100:0))+'%"></div></div>'+
 '<div class="goalCaption">'+cash(m.spent)+' spent outside bills · '+cash(limit)+' monthly allowance'+(limit===monthlyCap()?' (cap)':'')+'</div>'+
 (!m.past&&left<0?'<p class="goalWarning">'+cash(-left)+(m.available-m.spent<0&&plan?' short of the savings target after bills.':' over budget.')+'</p>':'')+
 '<div class="goalNumbers">'+
 metric(m.future?'Planned income':m.past?'Income':'Expected income',cash(m.income),m.past?'Recorded pay':cash(m.received)+' received')+
 metric(m.future?'Planned bills':'Spent',cash(m.future?m.fixed:actual),m.future?'From Monthlies':cash(m.paidBills)+' in bills'+(due?' · '+cash(due)+' still due':''))+
 metric('Savings needed',plan?cash(m.save):'—',plan?(m.catchUp?'Includes '+cash(m.catchUp)+' catch-up':cash(m.milestone)+' month-end target'):'No savings plan')+'</div>'+
 (plan?'': '<p>'+(target?'Add a bank balance in Overview to calculate savings.':'Set a year-end target to include savings in your allowance.')+'</p>')+
 (m.past&&plan&&m.actual!=null?'<p>Closing balance '+cash(m.actual)+' · '+cash(Math.abs(m.actual-m.milestone))+(m.actual<m.milestone?' below':' at or above')+' target</p>':'')+
 (m.partial?'<p>Incomplete records. '+(m.missing.length?'Check '+m.missing.map(esc).join(', ')+'.':'Closing balance unavailable.')+'</p>':!m.future&&!m.past?statementNote():'')+'</article>'
 return summary+(m.past?goalDetail(m):'')
}
