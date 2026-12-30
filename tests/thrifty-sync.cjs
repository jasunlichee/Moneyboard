const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage({viewport:{width:1210,height:830}})
 p.setDefaultTimeout(4000)
 const errors=[],writes=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.clock.setFixedTime(new Date('2026-12-29T20:00:00Z'))
 await p.goto('file://'+process.cwd()+'/ui/index.html')
 await p.click('[data-setup="close"]')
 await p.evaluate(()=>{
  db.targets={2026:500000}
  db.balances={'2025-12-31':0}
  db.income=[['Job',350000,'Twice monthly']]
  db.fixed=[['Rent',200000,1]]
  db.merchantDefaults=[['CAFE','Dining']]
  db.statements=[{bank:'Chase',card:'1234',close:'2026-12-12',rows:[{date:'2026-12-10',name:'Cafe',amount:1234,original:'DO NOT UPLOAD',cat:'Dining'}]}]
  window.__TAURI__={core:{invoke:async(cmd,{provider})=>{if(cmd!=='provider_login')throw Error(cmd);window.used=provider;return JSON.stringify({idToken:'PRIVATE',refreshToken:'SECRET',expiresIn:3600})}}}
  window.fetch=async(url,opts={})=>{
   const data=await window.fake(url,opts)
   return {ok:data.status===undefined,status:data.status||200,json:async()=>data}
  }
  render()
 })
 let denyHistory=true,mismatch=false,wait=false,release
 const purchase=(id,name,cost)=>({mapValue:{fields:{id:{stringValue:id},name:{stringValue:name},category:{stringValue:'Dining'},cost:{doubleValue:cost},date:{timestampValue:'2026-12-10T18:00:00Z'}}}})
 await p.exposeFunction('fake',async(url,opts)=>{
  if(url==='thrifty-firebase.json')return {apiKey:'test',projectId:'test'}
  if(url.includes('signInWithPassword'))return {idToken:'PRIVATE',refreshToken:'SECRET',expiresIn:3600}
  if(url.includes('accounts:lookup'))return {users:[{localId:'test-owner',email:'synthetic@example.com'}]}
  assert(url.includes('/users/test-owner'))
  assert.equal(opts.headers.Authorization,'Bearer PRIVATE')
  if(url.includes('/statements/')&&denyHistory)return {status:403,error:{message:'Missing or insufficient permissions.'}}
  if(opts.method){writes.push({url,body:JSON.parse(opts.body)});return {}}
  if(wait)await new Promise(resolve=>{release=resolve})
  return {updateTime:'2026-12-28T00:00:00Z',fields:{
   id:{stringValue:mismatch?'other':'test-owner'},budget:{doubleValue:1500},
   months:{arrayValue:{values:[{mapValue:{fields:{purchases:{arrayValue:{values:[purchase('bill','Bilt Rent',2000),purchase('one','Cafe',12.34),purchase('two','Cafe',12.34)]}}}}}]}}
  }}
 })
 await p.click('[data-action="page:4"]')
 await p.click('#connectThrifty')
 await p.screenshot({path:'target/thrifty-account.png'})
 await p.fill('#thriftyEmail','synthetic@example.com')
 await p.fill('#thriftyPassword','private-password')
 await p.click('#thriftyConnect .primary')
 await p.waitForSelector('#thriftyReview')
 assert.equal(await p.inputValue('#thriftyPassword'),'')
 assert.equal(writes.length,0)
 await p.click('#thriftySubmit')
 await p.waitForFunction(()=>document.querySelector('#thriftyStatus').textContent.includes('Synced at'))
 assert.equal(writes.length,1)
 assert.deepEqual(Object.keys(writes[0].body.fields),['budget','moneyboardBillIDs'])
 assert.equal(writes[0].body.fields.budget.doubleValue,1000)
 assert.equal(writes[0].body.fields.moneyboardBillIDs.arrayValue.values[0].stringValue,'bill')
 assert(writes[0].url.includes('currentDocument.updateTime'))
 assert.match(await p.innerText('.goalCaption'),/24.68/)
 assert.match(await p.innerText('.goalNumbers'),/2,024.68/)
 assert.doesNotMatch(await p.evaluate(()=>JSON.stringify(localStorage)),/PRIVATE|SECRET|private-password|Bilt Rent/)
 await p.click('#thriftyDisconnect')
 assert.match(await p.innerText('.goalCaption'),/12.34/)
 mismatch=true
 await p.click('#appleLogin')
 await p.waitForFunction(()=>document.querySelector('#thriftyStatus').textContent.includes('no compatible'))
 assert.equal(writes.length,1)
 mismatch=false
 for(const provider of ['apple','google']){
  await p.click('#'+provider+'Login')
  await p.waitForSelector('#thriftyReview')
  assert.equal(await p.evaluate(()=>window.used),provider)
  if(provider==='apple'){
   await p.check('#shareHistory')
   await p.click('#thriftySubmit')
   await p.waitForFunction(()=>document.querySelector('#thriftyStatus').textContent.includes('Firestore denied the statement upload'))
   assert.match(await p.innerText('#thriftyStatus'),/Budget and purchases synced. 0 of 1/)
   assert.equal(writes.length,2)
   assert.match(await p.innerText('.goalCaption'),/24.68/)
   denyHistory=false
   await p.click('#thriftySubmit')
   await p.waitForFunction(()=>document.querySelector('#thriftyStatus').textContent.includes('1 statements shared'))
   assert.equal(writes.splice(2,1)[0].body.fields.budget.doubleValue,1000)
   assert.equal(writes.length,3)
   assert.equal(writes[1].body.fields.moneyboardRulesJSON.stringValue,'[["CAFE","Dining"]]')
   assert(!JSON.stringify(writes[2]).includes('DO NOT UPLOAD'))
   assert.match(writes[2].url,/statements\/[0-9a-f]{64}$/)
  }else{
   wait=true
   await p.click('#thriftySubmit')
   while(!release)await new Promise(r=>setTimeout(r,15))
  }
  await p.click('#thriftyDisconnect')
 }
 release()
 await p.waitForFunction(()=>!document.querySelector('#thriftySubmit').disabled)
 assert.equal(writes.length,3)
 assert.deepEqual(errors,[])
 console.log('PASS: synthetic email, Apple, Google, account mismatch, masked budget, bills, statement opt-in, duplicates and disconnect')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
