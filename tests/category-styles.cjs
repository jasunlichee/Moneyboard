const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{
 const page=await browser.newPage({viewport:{width:1210,height:830}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto('file://'+process.cwd()+'/ui/index.html')
 await page.evaluate(()=>{localStorage.moneyboard=JSON.stringify({setupComplete:true,month:'2026-01',income:[],fixed:[],goals:[],expected:[],plans:{},statements:[{bank:'Synthetic',card:'0000',close:'2026-01-31',gross:1500,rows:[{name:'SYNTHETIC GROCER',date:'2026-01-10',amount:500,cat:'Groceries'},{name:'SYNTHETIC PHARMACY',date:'2026-01-09',amount:500,cat:'Health'},{name:'SYNTHETIC UTILITY',date:'2026-01-08',amount:500,cat:'Utilities'}]}],categoryAppearances:{Groceries:{icon:'tag',theme:'porange'}}})})
 await page.reload()
 const catalog=await page.evaluate(()=>({colors:Object.keys(ThriftyCategoryStyles.colors).length,icons:ThriftyCategoryStyles.icons.length,groceries:ThriftyCategoryStyles.resolve('Groceries',db.categoryAppearances.Groceries)}))
 assert.equal(catalog.colors,24);assert.equal(catalog.icons,50);assert.equal(catalog.groceries.icon,'cart')
 await page.click('[data-action="page:1"]')
 assert.equal(await page.locator('.editCat img').count(),3)
 await page.locator('.editCat').first().click()
 await page.click('#editAppearance')
 assert.equal(await page.locator('#customLabel').isVisible(),false)
 await page.selectOption('#categoryIcon','shield')
 await page.selectOption('#categoryColor','magenta')
 assert(await page.locator('#editForm .apply').isEnabled())
 await page.click('#editForm .apply')
 let style=await page.evaluate(()=>db.categoryAppearances.Groceries)
 assert.equal(style.icon,'shield');assert.equal(style.theme,'magenta');assert.equal(style.isCustom,true)
 await page.reload()
 style=await page.evaluate(()=>db.categoryAppearances.Groceries)
 assert.equal(style.theme,'magenta')
 const pending=await page.evaluate(()=>db.categoryStyleChanges.Groceries)
 assert.equal(pending.icon,'shield')
 await page.click('[data-action="page:1"]')
 assert.equal(await page.locator('.purchaseCard').count(),3)
 const layout=await page.locator('.purchaseCard').first().evaluate(card=>{
  const icon=card.querySelector('.purchaseIcon'),info=card.querySelector('.purchaseInfo'),numbers=card.querySelector('.purchaseNumbers')
  return {icon:icon.getBoundingClientRect().right,info:info.getBoundingClientRect().left,infoRight:info.getBoundingClientRect().right,numbers:numbers.getBoundingClientRect().left,source:icon.getAttribute('src'),color:getComputedStyle(card).backgroundColor,date:!!card.querySelector('.purchaseNumbers time'),amount:!!card.querySelector('.purchaseNumbers .amount')}
 })
 assert(layout.icon<=layout.info);assert(layout.infoRight<=layout.numbers);assert(layout.source.endsWith('shield.png'));assert.equal(layout.color,'rgb(229, 168, 213)');assert(layout.date&&layout.amount)
 await page.evaluate(()=>{db.categoryAppearances.Health={icon:'cross.case',theme:'rose',isCustom:true,colorHex:'#102AEF'};render()})
 const exact=await page.locator('.purchaseCard').nth(1).evaluate(card=>({background:getComputedStyle(card).backgroundColor,text:getComputedStyle(card).color}))
 assert.equal(exact.background,'rgb(16, 42, 239)');assert.equal(exact.text,'rgb(255, 255, 255)')
 for(const view of [1,0]){
  await page.click('[data-action="page:'+view+'"]')
  for(let theme=0;theme<2;theme++){
   const dates=await page.locator('.purchaseCard time').evaluateAll(nodes=>nodes.map(n=>{
    const style=getComputedStyle(n)
    return [style.backgroundColor,style.padding,style.color===getComputedStyle(n.closest('.purchaseCard')).color]
   }))
   assert.equal(dates.length,3)
   for(const date of dates)assert.deepEqual(date,['rgba(0, 0, 0, 0)','0px',true])
   await page.click('#theme')
  }
 }
 await page.click('[data-action="page:1"]')
 await page.locator('.editCat').nth(1).click()
 await page.click('#editAppearance')
 assert.equal(await page.inputValue('#categoryColor'),'custom')
 await page.selectOption('#categoryIcon','heart')
 await page.click('#editForm .apply')
 assert.equal(await page.evaluate(()=>db.categoryAppearances.Health.colorHex),'#102AEF')
 assert.deepEqual(errors,[])
 console.log('PASS: 24 colors, 50 icons, placeholder upgrade, style-only editing, reload persistence and pending sync styles')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
