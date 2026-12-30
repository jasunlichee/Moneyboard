const services=[
 ['Netflix','netflix',/NETFLIX/],['GitHub','github',/GITHUB/],['DashPass','doordash',/DASH ?PASS/],
 ['Spotify','spotify',/SPOTIFY/],['Disney+','disneyplus',/DISNEY PLUS|^DISNEY$/],
 ['YouTube Membership','youtube',/YOUTUBE MEMB/],['YouTube Premium','youtube',/YOUTUBE PREMIUM/],
 ['YouTube Primetime','youtube',/YT PRIMETIME|YOUTUBE PRIMETIME/],['LinkedIn','linkedin',/LINKEDIN/],
 ['Apple Services','apple',/^APPLE (SERVICES|COM BILL)/],['Apple Music','apple',/APPLE MUSIC/],['iCloud','apple',/ICLOUD/],
 ['Twitch','twitch',/TWITCH/],['Patreon','patreon',/PATREON/],['ChatGPT','chatgpt',/CHATGPT|OPENAI/],
 ['Claude','claude',/ANTHROPIC|CLAUDE/],['Minecraft Realms','minecraft',/REALMS/],['Discord','discord',/DISCORD/],
 ['Amazon Prime','amazon',/AMAZON PRIME/],['Walmart+','walmart',/WMT PLUS|WALMART MEMBER|WALMART PLUS|^WALMART$/],
 ['Peacock','peacocktv',/PEACOCK/],['Vercel','vercel',/VERCEL/],['Railway','railway',/RAILWAY/],
 ['Google One','google',/GOOGLE ONE|GOOGLE G1AI/],['Hulu','hulu',/HULU/],['Educative','educative',/EDUCATIVE/],
 ['Costco Membership','costco',/COSTCO MEMBER/],['Uber One','uber',/UBER ONE/],['Xfinity','xfinity',/XFINITY|COMCAST/],
 ['Puget Sound Energy','pse',/PUGET SOUND ENERGY|^PSE$/],['Tesla Car Payment','tesla',/^TESLA CAR PAYMENT$/],['Tesla Subscription','tesla',/TESLA SUBSCRIPTION/],
 ['Adobe','adobe',/ADOBE/],['Dropbox','dropbox',/DROPBOX/],['Notion','notion',/\bNOTION\b/],['Canva','canva',/\bCANVA\b/],
 ['Crunchyroll','crunchyroll',/CRUNCHYROLL/],['Max','max',/^HBO MAX|^MAX$/],['Microsoft 365','microsoft',/MICROSOFT 365/]
]
function serviceFor(name){
 const clean=normalizedMerchant(name)
 return services.find(s=>s[2].test(clean))
}
function serviceIcon(name){
 const service=serviceFor(name)
 const logo=service?.[1]||(/^(Microsoft|MSFT)$/i.test(name)?'microsoft':null)
 return logo?'<img class="serviceLogo" src="logos/'+logo+'.png" alt="">':'<span class="serviceLogo fallback">'+esc(name.trim().slice(0,1).toUpperCase()||'•')+'</span>'
}
function bankBadge(r){
 const logo={'Chase':'chase','Citi Costco':'citi','Wells Fargo':'wellsfargo','Wells Fargo Checking':'wellsfargo'}[r.bank]
 return '<span class="bankBadge" title="'+esc(r.bank)+' • '+esc(r.card)+'">'+(logo?'<img src="logos/'+logo+'.png" alt="">':'')+esc(r.bank)+' • '+esc(r.card)+'</span>'
}
function shiftMonth(period,offset){
 const [year,m]=period.split('-').map(Number)
 return new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7)
}
function activeSubscriptions(all,period){
 const cutoff=new Map(),groups=new Map()
 for(const s of db.statements){
  const key=s.bank+'|'+s.card
  if(!cutoff.has(key)||cutoff.get(key)<s.close)cutoff.set(key,s.close)
 }
 if(!period)period=[...cutoff.values()].filter(Boolean).sort().pop()?.slice(0,7)
 if(!period)return []
 for(const r of all){
  if(r.amount<=0||r.date.slice(0,7)>period)continue
  const service=serviceFor(r.name)
  const label=service?.[0]||displayMerchant(r.name)
  const account=r.bank+'|'+r.card
  const day=r.date.slice(-2)
  const key=[account,label.toLowerCase(),day].join('|')
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push({...r,label,key,account,day,service:!!service})
 }
 const output=[]
 for(const items of groups.values()){
  const {day,account}=items[0]
  const covered=cutoff.get(account)
  const last=covered>=period+'-'+day?period:shiftMonth(period,-1)
  if(!covered||covered<last+'-'+day)continue
  const occurrences=new Map()
  for(const r of items.filter(row=>row.date===last+'-'+day)){
   if(!r.service&&!r.recurring&&(/^(Other|Dining|Shopping|Groceries|Payments|Collectibles|Pokémon)$/.test(r.cat)||ambiguousMerchant.test(normalizedMerchant(r.name))))continue
   // A payment can belong to only one series, even with two bills on the same day.
   let firstSeen=r.date
   while(true){
    const previous=shiftMonth(firstSeen.slice(0,7),-1)+'-'+day
    const prior=items.find(t=>t.date===previous&&!t.paired&&
     (t.amount===r.amount||r.service&&r.label!=='Apple Services'))
    if(!prior)break
    prior.paired=true
    firstSeen=prior.date
   }
   if(firstSeen===r.date)continue
   // Link a dismissal to this payment only. A later charge should resurface.
   const ordinal=occurrences.get(r.amount)||0
   occurrences.set(r.amount,ordinal+1)
   const dismissId=JSON.stringify([r.key,r.date,r.amount,ordinal])
   output.push({...r,firstSeen,dismissId})
  }
 }
 return output.sort((a,b)=>a.day.localeCompare(b.day)||b.amount-a.amount)
}
function jobKey(name){
 return normalizedMerchant(name).replace(/^(MSFT|MICROSOFT)\b.*/,'MICROSOFT').replace(/ ACADEMY$/, '')
}
function fixedPaySuggestion(key){
 if(!key)return null
 const recent=db.statements.flatMap(s=>s.deposits||[])
  .filter(d=>d.amount>0&&(d.wage??!!d.job)&&jobKey(d.job||d.name)===key)
  .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,6)
 if(recent.length<4)return null
 const days=recent.map(d=>+d.date.slice(-2))
 if(days.filter(d=>d>=12&&d<=16).length<2||days.filter(d=>d>=26).length<2)return null
 const amounts=recent.map(d=>d.amount).sort((a,b)=>a-b)
 const median=Math.round((amounts[Math.floor((amounts.length-1)/2)]+amounts[Math.floor(amounts.length/2)])/2)
 if(amounts.filter(n=>Math.abs(n-median)<=median*.02).length<Math.ceil(amounts.length*2/3))return null
 return {median,count:amounts.length,latest:recent[0].amount}
}
function teachingPay(job,period){
 const year=period.slice(0,4),schedule=job[6]||{}
 const prior=schedule.years?.[Object.keys(schedule.years||{}).sort().pop()]
 const terms=schedule.years?.[year]||Array.from({length:4},(_,i)=>({start:'',hours:prior?.[i]?.hours??0}))
 const annual=terms.reduce((total,t)=>total+t.hours*10*job[1],0)
 const monthIndex=Number(period.slice(-2))-1
 let hours=0,average=0,dated=true
 for(const [q,term] of terms.entries()){
  if(!term.start){
   // Spread only the undated quarter over its three months, preserving cents.
   if(Math.floor(monthIndex/3)===q){
    dated=false
    const total=term.hours*10*job[1],m=monthIndex%3
    average=Math.round(total*(m+1)/3)-Math.round(total*m/3)
   }
   continue
  }
  for(let week=0;week<10;week++){
   const day=new Date(Date.parse(term.start)+week*7*86400000).toISOString()
   if(day.startsWith(period))hours+=term.hours
  }
 }
 const override=schedule.hours?.[period]
 const gross=override!=null?Math.round(override*job[1]):Math.round(hours*job[1])+average
 return {annual,terms,dated,hours,override,gross}
}
function matchJobs(jobs,wages,period=month.value){
 const used=new Set()
 const end=new Date(Date.parse(shiftMonth(period,1)+'-01')-86400000).toISOString().slice(0,10)
 const closed=db.statements.some(s=>s.deposits&&s.start<=end&&s.close>=end)
 return jobs.map(job=>{
  const key=jobKey(job[5]||job[0])
  const paid=wages.filter(d=>{
   const employer=jobKey(d.job||d.name)
   if(!key||used.has(d.id)||!(key===employer||key.length>=4&&employer.startsWith(key+' ')))return false
   used.add(d.id)
   return true
  })
  const planned=monthlyPay(job,period)
  const perPay=Math.round(job[1]*(1-(job[4]||0)/100))
  const remaining=closed?0:job[6]?(paid.length?0:planned):Math.max(0,planned-perPay*paid.length)
  return {paid,planned,remaining,estimate:sum(paid)+remaining}
 })
}
function periodPicker(key=month.value,selected=zoomMonth){
 const year=key.slice(0,4)
 const title=selected?monthNames[selected-1]+' '+year:year
 return '<div class="periodControl"><button aria-label="Previous '+(selected?'month':'year')+'" data-action="step:-1">‹</button>'+
 '<button class="periodName" aria-haspopup="true" aria-expanded="'+calendarOpen+'" data-action="calendar">'+title+'</button>'+
 '<button aria-label="Next '+(selected?'month':'year')+'" data-action="step:1">›</button></div>'+
 (calendarOpen?'<div class="calendar"><div class="row">'+btn('‹','calyear:-1')+'<b>'+calendarYear+'</b>'+btn('›','calyear:1')+'</div><div class="monthGrid">'+monthNames.map((m,i)=>'<button data-action="pick:'+(i+1)+'" aria-pressed="'+(selected===i+1&&+year===calendarYear)+'">'+m+'</button>').join('')+'</div>'+([0,1].includes(page)?btn('Full year','pick:0'):'')+'</div>':'')
}
let calendarOpen=false,calendarYear=0
function updatePicker(){
 const picker=$('#period')
 picker.hidden=![0,1,4].includes(page)
 picker.innerHTML=picker.hidden?'':page===4?goalPeriodPicker():periodPicker()
}
function calendarAction(action,k){
 if(action==='calendar'){calendarOpen=!calendarOpen;calendarYear=+(page===4?goalMonth:month.value).slice(0,4);updatePicker();return true}
 if(action==='calyear'){calendarYear=Math.max(1900,Math.min(9999,calendarYear+Number(k)));updatePicker();return true}
 if(page===4&&(action==='pick'||action==='step')){
  const next=action==='pick'?calendarYear+'-'+String(k).padStart(2,'0'):shiftMonth(goalMonth,+k)
  calendarOpen=false
  if(next>='1900-01'&&next<='9998-12')goalMonth=next
  render()
  window.scrollTo(0,0)
  return true
 }
 if(action==='pick'){
  zoomMonth=+k
  month.value=calendarYear+'-'+(zoomMonth?String(zoomMonth).padStart(2,'0'):month.value.slice(-2))
 }
 if(action==='step'||action==='year'){
  const next=shiftMonth(month.value,+k*(zoomMonth?1:12))
  if(!/^\d{4}-/.test(next)||+next.slice(0,4)<1900)return true
  month.value=next
  if(zoomMonth)zoomMonth=+next.slice(-2)
 }
 calendarOpen=false
 return false
}
function matchHistory(entries,period){
 const annotations=new Map()
 function note(date,label){
  if(!annotations.has(date))annotations.set(date,[])
  annotations.get(date).push(label)
 }
 const periods=period.length===7?[period]:Array.from({length:12},(_,i)=>period+'-'+String(i+1).padStart(2,'0'))
 for(const key of periods){
  const plan=db
  const matches=matchBills(plan.fixed,entries.filter(r=>r.date.startsWith(key)))
  matches.forEach((r,i)=>{
   if(!r)return
   r.plannedBill=plan.fixed[i][0]
   note(r.date,r.plannedBill+' '+cash(r.amount))
  })
  matchJobs(plan.income,monthActivity(key).wages,key).forEach((m,i)=>{
   for(const d of m.paid)note(d.date,plan.income[i][0]+' +'+cash(d.amount))
  })
 }
 return annotations
}
function matchedLabel(r){
 return r.plannedBill?'<small class="matchedBill"> ✓ '+esc(r.plannedBill)+'</small>':''
}
