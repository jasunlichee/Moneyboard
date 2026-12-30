let zoomMonth=0
const monthNames='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const isoDay=t=>new Date(t).toISOString().slice(0,10)
const dayMs=86400000
function balanceHistory(statements,anchors){
 const history=new Map()
 for(const s of statements){
  if(!s.deposits||s.balance==null||!s.start)continue
  const flow=new Map()
  for(const [entries,sign] of [[s.deposits,1],[s.rows,-1],[s.excluded,-1]]){
   for(const r of entries)flow.set(r.date,(flow.get(r.date)||0)+sign*r.amount)
  }
  let value=s.balance
  for(let t=Date.parse(s.close);t>=Date.parse(s.start);t-=dayMs){
   const date=isoDay(t)
   history.set(date,{value,source:'Checking'})
   value-=flow.get(date)||0
  }
 }
 // A later statement can fill in dates previously known only from a manual update.
 for(const [date,value] of Object.entries(anchors)){
  if(!history.has(date))history.set(date,{value,source:'Manual balance'})
 }
 return history
}
function chartDays(year,focus,history){
 const days=[]
 for(let t=Date.UTC(year,focus?focus-1:0,1);t<Date.UTC(year,focus||12,1);t+=dayMs){
  const date=isoDay(t)
  days.push({date,...history.get(date)})
 }
 return days
}
// Use one opening balance for the full year, even in a single-month view.
function savingsPath(year,target,history){
 if(!target)return null
 const dates=[...history.keys()].sort()
 const baseline=dates.filter(d=>d<year+'-01-01').at(-1)??dates.find(d=>d.startsWith(year+'-'))
 if(!baseline)return null
 const start=history.get(baseline).value
 const end=Math.max(start,target)
 const increase=end-start
 function at(date){
  const month=Number(date.slice(5,7)),day=Number(date.slice(8))
  const length=new Date(Date.UTC(year,month,0)).getUTCDate()
  // Anchor Jan 1 at the opening balance and each month-end at an exact twelfth.
  const fraction=month===1?(day-1)/(length-1):day/length
  return start+Math.round(increase*(month-1+fraction)/12)
 }
 return {start,end,baseline,monthly:Math.round(increase/12),at}
}
function bankChart(entries=[],annotations=new Map()){
 const daily=new Map()
 for(const r of entries){
  const day=daily.get(r.date)||{charges:0,credits:0,groups:new Map()}
  if(r.amount>0){
   day.charges+=r.amount
   if(dailySpending){
    const cat=r.cat||'Other'
    day.groups.set(cat,(day.groups.get(cat)||0)+r.amount)
   }
  }else day.credits-=r.amount
  daily.set(r.date,day)
 }
 // Each stack is drawn from the baseline up, largest daily total first.
 const stacks=new Map()
 for(const [date,day] of daily){
  if(dailySpending&&day.charges)stacks.set(date,[...day.groups].sort(([a,x],[b,y])=>y-x||a.localeCompare(b)))
 }
 const year=+month.value.slice(0,4)
 const target=db.targets[year]||0
 const history=balanceHistory(db.statements,db.balances)
 const days=chartDays(year,zoomMonth,history)
 const dates=[...history.keys()].sort()
 const last=dates.at(-1)
 const asOf=dates.filter(d=>d<=days.at(-1).date).at(-1)
 const balance=history.get(asOf)?.value
 const plan=savingsPath(year,target,history)
 const gap=(plan?.end??target)-balance
 const values=dailySpending?[...daily.values()].map(d=>d.charges):days.map(d=>d.value).filter(v=>v!=null)
 const path=plan&&!dailySpending?days.map(d=>plan.at(d.date)):[]
 const limit=Math.max(10000,...values,...path)
 const unit=10**Math.floor(Math.log10(limit/100))
 const max=Math.ceil(limit*1.06/unit)*unit
 const min=Math.min(0,...values,...path)
 const x=i=>75+i*861/(days.length-1)
 const y=v=>16+(max-v)*226/(max-min)
 let grid='',line='',area='',bars='',hit='',segment=[],prior=null
 function finish(){
  if(!segment.length)return
  const coords=segment.map(i=>x(i)+','+y(days[i].value)).join(' ')
  area+='<polygon points="'+x(segment[0])+',242 '+coords+' '+x(segment.at(-1))+',242" fill="url(#wash)"/>'
  line+='<polyline points="'+coords+'" fill="none" stroke="#32996e" stroke-width="1.7" stroke-linejoin="round"/>'
  segment=[]
 }
 for(let i=0;i<=4;i++){
  const v=min+(max-min)*i/4
  grid+='<line x1="75" x2="936" y1="'+y(v)+'" y2="'+y(v)+'" stroke="#e2ebe5"/><text x="65" y="'+(y(v)+4)+'" text-anchor="end">'+(v/100).toLocaleString('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0})+'</text>'
 }
 days.forEach(({value,date,source},i)=>{
  const width=861/(days.length-1)
  const {charges,credits}=daily.get(date)||{charges:0,credits:0}
  const stack=stacks.get(date)
  if(dailySpending){
   if(stack){
    const w=Math.max(1,width*.72),left=x(i)-w/2,h=Math.max(1,242-y(charges))
    const frame=' x="'+left+'" y="'+(242-h)+'" width="'+w+'" height="'+h+'" rx="'+Math.min(3,w/3,h/2)+'"'
    let running=0
    bars+='<clipPath id="stack'+i+'"><rect'+frame+'/></clipPath><g class="spendBar" data-date="'+date+'" clip-path="url(#stack'+i+')">'
    for(const [cat,cents] of stack){
     running+=cents
     bars+='<rect data-category="'+esc(cat)+'" fill="'+ThriftyCategoryStyles.color(cat,db.categoryAppearances?.[cat])+'" x="'+left+'" width="'+w+'" y="'+(242-h*running/charges)+'" height="'+h*cents/charges+'"/>'
    }
    bars+='</g><rect class="stackFrame'+(selectedDay===date?' chosen':'')+'"'+frame+' fill="none"/>'
   }
  }else if(value==null)finish()
  else{
   if(prior!==null&&prior!==i-1&&i-prior<=7&&(source==='Manual balance'||days[prior].source==='Manual balance'))
    line+='<line x1="'+x(prior)+'" x2="'+x(i)+'" y1="'+y(days[prior].value)+'" y2="'+y(value)+'" stroke="#77b79a" stroke-width="1.5" stroke-dasharray="4 4"/>'
   segment.push(i)
   prior=i
   if(source==='Manual balance'&&segment.length===1)line+='<path d="M'+(x(i)-4)+' '+y(value)+' h8" stroke="#32996e" stroke-width="2" stroke-linecap="round"/>'
  }
  if(zoomMonth)grid+='<text text-anchor="middle" x="'+x(i)+'" y="264">'+(i+1)+'</text>'
  const amount=daily.has(date)?' · Purchases '+cash(charges)+(credits?' · Credits '+cash(credits):''):''
  const breakdown=stack?' data-stack="'+esc(JSON.stringify(stack))+'" aria-label="'+esc(date+amount+' · '+stack.map(([cat,n])=>cat+' '+cash(n)).join(' · '))+'"':''
  hit+='<rect'+breakdown+' data-action="day:'+date+'" data-day="'+date+(dailySpending?(amount||' · No imported purchases'):' · '+(value==null?'No posted balance':cash(value)+' · '+source)+(plan?' · Target '+cash(path[i]):'')+amount)+(annotations.has(date)?' · '+esc(annotations.get(date).join(' · ')):'')+'" x="'+(x(i)-width/2)+'" width="'+width+'" y="8" height="241" fill="transparent"/>'
 })
 finish()
 const goalLine=path.length?'<polyline points="'+path.map((v,i)=>x(i)+','+y(v)).join(' ')+'" fill="none" class="goalPath" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>':''
 const comparison=plan&&asOf?.startsWith(year+'-')?balance-plan.at(asOf):null
 const pace=comparison==null?'':comparison===0?'On pace':cash(Math.abs(comparison))+(comparison>0?' ahead of pace':' behind pace')
 const summary=plan?'<div class="pace"><span><b>Starting balance</b> '+cash(plan.start)+' · '+plan.baseline+'</span><b class="paceLine">'+(plan.end===plan.start?'Maintain '+cash(plan.start):cash(plan.monthly)+' / month')+'</b><span>'+(pace||'Year-end target '+cash(plan.end))+'</span></div>':''
 const desc=asOf?'As of '+asOf:'No balance recorded'
 const floor=plan&&plan.start>target
 const status=!target?'No goal set':balance==null?'No starting balance':gap===0?(floor?'Starting balance maintained':'Goal reached'):cash(Math.abs(gap))+(gap>0?' below ':' above ')+(floor?'starting balance':'goal')
 const latest=history.get(last)?.value
 const caption=(zoomMonth?monthNames[zoomMonth-1]+' '+year:year)+(dailySpending?' · Daily purchases before credits':' · Daily closing balance')
 const controls='<div class="chartSwitch"><button data-action="chart:bank" aria-pressed="'+!dailySpending+'">Bank balance</button><button data-action="chart:spending" aria-pressed="'+dailySpending+'">Daily spending</button></div>'
 return '<article class="balance"><div class="row"><div><b>Bank balance</b><strong>'+(balance==null?'—':cash(balance))+'</strong><small>'+desc+'</small></div>'+
 '<div class="annual"><b>'+year+' year-end goal · '+cash(target)+'</b>'+bar(plan&&balance!=null?balance*100/plan.end:0)+'<small>'+status+'</small></div>'+
 '</div>'+
 (dailySpending?'':summary)+controls+'<div id="readout" data-default="'+caption+'">'+caption+'</div>'+
 '<div class="dailyPlot"><svg id="daily" viewBox="0 0 960 275" role="img" aria-label="'+caption+'"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#63cc99" stop-opacity=".30"/><stop offset="1" stop-color="#63cc99" stop-opacity=".04"/></linearGradient></defs>'+grid+area+goalLine+line+bars+(!values.length&&!path.length?'<text x="505" y="130" text-anchor="middle">No records for this period</text>':'')+hit+'</svg><div id="dayTip" hidden></div></div>'+
 '<div class="months">'+monthNames.map((m,i)=>'<button class="'+(zoomMonth===i+1?'active':zoomMonth?'dim':'')+'" aria-pressed="'+(zoomMonth===i+1)+'" data-action="zoom:'+(i+1)+'">'+m+'</button>').join('')+'</div>'+
 (dailySpending&&stacks.has(selectedDay)?'<div class="daySelection"><b>'+selectedDay+'</b>'+categoryAmounts(stacks.get(selectedDay))+'</div>':'')+
 '<small>'+(dailySpending?'Hover for category amounts. Imported checking and card purchases by transaction date. Card repayments are excluded.':'Checking reflects card payments when posted.'+(plan?' The blue line shows your savings target.':''))+' Click a day to filter the list.</small>'+
 '<details><summary>Edit goal or update bank balance</summary><div class="row"><label>'+year+' goal ($)<input id="annualTarget" type="number" min="0" step=".01" value="'+target/100+'"></label>'+btn('Save goal','target')+
 '<label>Balance date<input type="date" id="anchorDay" value="'+(last||'')+'"></label><label>Balance ($)<input id="anchorValue" type="number" step=".01" value="'+(latest==null?'':latest/100)+'"></label>'+btn('Save balance','balance')+'</div><small>Set a goal of zero to turn it off. Posted statement balances take priority.</small></details></article>'
}
function categoryAmounts(stack){
 return stack.map(([cat,n])=>'<span class="dayAmount"><i style="background:'+ThriftyCategoryStyles.color(cat,db.categoryAppearances?.[cat])+'"></i><span>'+esc(cat)+'</span><b>'+cash(n)+'</b></span>').join('')
}
function hideDayTip(){
 const tip=$('#dayTip')
 if(tip)tip.hidden=true
}
document.onpointermove=e=>{
 const el=$('#readout')
 if(!el)return
 const target=e.target,info=target.dataset?.day
 el.textContent=info||el.dataset.default
 if(!target.dataset?.stack){hideDayTip();return}
 const tip=$('#dayTip')
 if(!tip.hidden&&tip.dataset.date===info)return
 tip.dataset.date=info
 const stack=JSON.parse(target.dataset.stack)
 tip.innerHTML='<div class="tipTitle">'+info.slice(0,10)+'<b>'+cash(stack.reduce((n,p)=>n+p[1],0))+'</b></div>'+categoryAmounts(stack)
 tip.hidden=false
 const plot=tip.parentElement.getBoundingClientRect(),bar=target.getBoundingClientRect()
 const left=bar.right-plot.left+8
 tip.style.left=(left+tip.offsetWidth<=plot.width?left:Math.max(0,bar.left-plot.left-tip.offsetWidth-8))+'px'
}
document.onpointerleave=hideDayTip
