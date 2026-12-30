// Render an isolated synthetic profile. No native bridge, user profile or network.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
async function yearChart(browser){
 const page=await browser.newPage({viewport:{width:1740,height:1100},deviceScaleFactor:2,timezoneId:'America/Los_Angeles'})
 await page.route(/^https?:/,route=>route.abort())
 await page.clock.setFixedTime(new Date('2026-12-31T20:00:00Z'))
 await page.goto(pathToFileURL(resolve('ui/index.html')).href)
 await page.click('[data-setup="close"]')
 await page.click('#theme')
 await page.evaluate(()=>{
  // Seeded so the README can be regenerated without a real statement library.
  let seed=4831
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const between=(min,max)=>min+Math.floor(random()*(max-min+1))
  const pick=items=>items[between(0,items.length-1)]
  const rows=[],everyday=['Dining','Groceries','Shopping','Entertainment','Transport','Health']
  const bills=Array.from({length:12},()=>({
   housing:between(1,6),utilities:between(8,15),transport:between(16,23),
   activity:0.65+random()*0.8
  }))
  const trips=[between(25,63),between(115,149),between(183,225),between(285,335)]
  for(let i=0;i<365;i++){
   const today=new Date(Date.UTC(2026,0,i+1))
   const date=today.toISOString().slice(0,10),day=today.getUTCDate()
   const plan=bills[today.getUTCMonth()]
   const weekend=[0,6].includes(today.getUTCDay())
   const traveling=trips.some(start=>i>=start&&i<start+8)
   const add=(cat,amount)=>rows.push({date,name:'Demo '+cat,cat,amount})
   if(day===plan.housing)add('Housing',between(136000,168000))
   if(day===plan.transport)add('Transport',between(36500,48500))
   if(day===plan.utilities)add('Utilities',between(7400,22600))
   const count=Math.floor(random()*(weekend?6:4)*plan.activity)
   for(let j=0;j<count;j++)add(pick(everyday),Math.round(350+random()**2*12800))
   if(random()<(weekend?0.22:0.09))add(pick(everyday),between(11000,53000))
   if(random()<0.048)add(pick(['Shopping','Travel','Health','Education','Entertainment']),between(47000,159000))
   if(traveling){
    add('Dining',between(2700,13200))
    add(pick(['Transport','Entertainment','Shopping']),between(4200,34000))
    if(trips.includes(i)||random()<0.25)add('Travel',between(33000,137000))
   }
  }
  db.month=month.value='2026-12'
  db.targets={2026:2400000}
  db.balances={'2025-12-31':600000,'2026-12-31':2284200}
  db.statements=[{bank:'Chase',card:'1111',close:'2026-12-31',rows,gross:sum(rows)}]
  zoomMonth=0;dailySpending=true;render()
 })
 if(await page.locator('#daily [data-day]').count()!==365)throw Error('Expected the full year')
 await page.mouse.move(1,1)
 await page.locator('article.balance').screenshot({path:'docs/screenshots/daily-spending-year.png'})
 await page.close()
}

;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 await yearChart(browser)
 if(process.argv.includes('--year-only'))return
 const p=await browser.newPage({viewport:{width:1280,height:956},timezoneId:'America/Los_Angeles'})
 await p.route(/^https?:/,route=>route.abort())
 await p.clock.setFixedTime(new Date('2026-06-24T20:00:00Z'))
 await p.goto(pathToFileURL(resolve('ui/index.html')).href)
 await p.click('[data-setup="close"]')
 await p.evaluate(()=>{
  db.month=month.value='2026-06'
  db.targets={2026:2400000}
  db.balances={'2025-12-31':600000}
  db.income=[['Design studio',265000,'Twice monthly'],['Tutoring',45000,'Monthly']]
  db.fixed=[['Rent',165000,1],['Electricity',8500,6],['Spotify',1199,9],['Netflix',1799,16],['GitHub',400,12]]
  db.spendingCap=140000
  const date=(d,m=6)=>'2026-0'+m+'-'+String(d).padStart(2,'0')
  const entries=[['Maple Coffee','Dining'],['Harbor Market','Groceries'],['City Metro','Transport'],['Corner Books','Shopping'],['Studio Cinema','Entertainment'],['Green Basket','Groceries'],['Parkside Noodles','Dining']]
  const card=[],checking=[]
  for(let d=1;d<=23;d++){
   for(let i=0;i<1+(d*7%4);i++){
    const [name,cat]=entries[(d*3+i)%entries.length]
    const row={date:date(d),name,cat,amount:375+(d*729+i*1391)%3770}
    ;(i===0?checking:card).push(row)
   }
  }
  const subs=[[9,'Spotify',1199],[12,'GitHub',400],[16,'Netflix',1799],[19,'Disney Plus',999]]
  const recurring=m=>subs.map(([d,name,amount])=>({date:date(d,m),name,amount,cat:'Services'}))
  card.push(...recurring(6))
  const deposits=[{name:'Design studio',job:'Design studio',amount:265000,date:date(15)},{name:'Tutoring',job:'Tutoring',amount:45000,date:date(20)}]
  const statement=(bank,card,close,rows)=>({bank,card,close,rows,gross:sum(rows)})
  db.statements=[{...statement('Wells Fargo Checking','0000',date(23),checking),start:date(1),deposits,balance:1594000,excluded:[],credit:sum(deposits)},statement('Chase','1111',date(23),card),statement('Chase','1111',date(23,5),recurring(5))]
  zoomMonth=6;dailySpending=true;render()
 })
 const shot=async name=>{
  await p.setViewportSize({width:1280,height:({'daily-spending':825,categories:845,monthlies:1100,goals:590})[name]})
  await p.mouse.move(1,1)
  await p.evaluate(()=>Promise.all([...document.images].map(img=>img.decode().catch(()=>{}))))
  if(await p.locator('article[role=alert]').count())throw Error('Page failed to render')
  await p.screenshot({path:'docs/screenshots/'+name+'.png'})
 }
 await shot('daily-spending')
 await p.click('#theme')
 await p.click('[data-action="page:1"]')
 await p.locator('.editCat').first().click()
 await shot('categories')
 await p.click('#cancelEdit')
 await p.click('[data-action="page:3"]')
 await shot('monthlies')
 await p.click('#theme')
 await p.click('[data-action="page:4"]')
 await shot('goals')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
