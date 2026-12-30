const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const p=await browser.newPage({viewport:{width:1210,height:850}})
 p.setDefaultTimeout(4000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('file://'+process.cwd()+'/ui/index.html')
 await p.click('[data-setup="close"]')
 await p.evaluate(()=>{
  month.value='2026-02';zoomMonth=2;dailySpending=true
  db.categoryAppearances={Shopping:{icon:'bag',theme:'cyan',colorHex:'#64A4DA'},Dining:{theme:'magenta',icon:'fork.knife',isCustom:true}}
  const rows=[]
  const add=(day,cat,amount)=>rows.push({date:'2026-02-'+String(day).padStart(2,'0'),name:cat,cat,amount})
  for(let d=1;d<=28;d++){
   if(d===11){add(d,'Shopping',500);add(d,'Dining',300);add(d,'Dining',300);continue}
   if(d===9){add(d,'Shopping',-200);continue}
   if(d===10){add(d,'Dining',2500);add(d,'Dining',1500);add(d,'Shopping',6000);add(d,'Utilities',1);add(d,'Dining',-300);continue}
   add(d,'Groceries',d*231%5000)
   if(d%3)add(d,'Dining',d*375%5700)
   if(d%2)add(d,'Transport',d*126)
  }
  db.statements=[{bank:'Chase',card:'0000',close:'2026-02-28',rows}]
  render()
 })
 const day=p.locator('[data-action="day:2026-02-10"]')
 const bar=p.locator('.spendBar[data-date="2026-02-10"]')
 assert.equal(await bar.locator('rect').count(),3)
 assert.equal(await p.locator('.spendBar').count(),27)
 const bottomUp=date=>p.locator('.spendBar[data-date="'+date+'"]').evaluate(g=>[...g.children].sort((a,b)=>b.y.baseVal.value-a.y.baseVal.value).map(r=>r.dataset.category))
 const verifyOrder=async()=>{
  assert.deepEqual(await bottomUp('2026-02-10'),['Shopping','Dining','Utilities'])
  assert.deepEqual(await bottomUp('2026-02-11'),['Dining','Shopping'])
 }
 await verifyOrder()
 const heights=await bar.evaluate(g=>Object.fromEntries([...g.children].map(n=>[n.dataset.category,n.height.baseVal.value])))
 assert(Math.abs(heights.Shopping/heights.Dining-1.5)<0.0001)
 assert.equal(await bar.locator('[data-category="Dining"]').evaluate(el=>getComputedStyle(el).fill),'rgb(229, 168, 213)')
 assert.equal(await bar.locator('[data-category="Shopping"]').getAttribute('fill'),'#64A4DA')
 await day.hover()
 assert.equal(await p.locator('#dayTip .dayAmount span').first().innerText(),'Shopping')
 assert.match(await p.innerText('#dayTip'),/Dining\s*\$40.00/)
 assert.match(await p.innerText('#dayTip'),/Utilities\s*\$0.01/)
 assert.match(await p.innerText('#readout'),/Purchases \$100.01 · Credits \$3.00/)
 await p.screenshot({path:'target/daily-light.png'})
 await day.click()
 await p.locator('h1').hover()
 assert.match(await p.innerText('.daySelection'),/Shopping\s*\$60.00/)
 await p.click('#theme')
 await p.screenshot({path:'target/daily-dark.png'})
 await p.click('[data-action="zoom:2"]')
 assert.equal(await p.locator('#daily [data-day]').count(),365)
 await verifyOrder()
 await day.hover()
 assert.equal(await p.locator('#dayTip .dayAmount span').first().innerText(),'Shopping')
 assert.match(await p.innerText('#dayTip'),/Dining\s*\$40.00/)
 await p.click('[data-action="chart:bank"]')
 assert.equal(await p.locator('.spendBar').count(),0)
 assert.deepEqual(errors,[])
 console.log('Daily stacks: colors, amounts, proportions, credits, date selection and both periods passed')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
