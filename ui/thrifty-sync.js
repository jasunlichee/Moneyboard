// Authentication and provisional purchases are session-only. Never serialize them into db.
let phoneFeed=null
function phoneDate(date){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
function currentPurchases(remote,today=new Date()){
 const monthKey=phoneDate(today).slice(0,7),seen=new Set(),rows=[]
 for(const period of remote.months||[])for(const p of period.purchases||[]){
  const date=phoneDate(new Date(p.date))
  if(!date.startsWith(monthKey)||!p.id||seen.has(p.id)||typeof p.name!=='string'||!Number.isFinite(p.cost))continue
  seen.add(p.id)
  rows.push({date,name:p.name,amount:Math.round(p.cost*100),cat:p.category||'Other',id:'phone:'+p.id,phoneID:p.id})
 }
 return rows
}
function reconcilePhone(rows,incoming){
 // One statement row can settle only one provisional purchase.
 const pool=rows.slice(),pending=[],settled=new Map()
 for(const p of incoming){
  const key=merchantKey(p.name)
  const i=pool.findIndex(r=>r.amount===p.amount&&r.date===p.date&&key&&key===merchantKey(r.name))
  if(i===-1)pending.push(p)
  else settled.set(pool.splice(i,1)[0].id,p.phoneID)
 }
 return {pending,settled}
}
function withPhone(rows,period){
 if(!phoneFeed||period!==phoneDate(new Date()).slice(0,7))return rows
 return rows.concat(reconcilePhone(rows,phoneFeed.rows).pending)
}
;(()=>{
 const decode=v=>v?.stringValue??v?.timestampValue??v?.doubleValue??(v?.integerValue!=null?Number(v.integerValue):v?.booleanValue??(v?.arrayValue?(v.arrayValue.values||[]).map(decode):v?.mapValue?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,decode(x)])):null))
 const encode=v=>typeof v==='string'?{stringValue:v}:typeof v==='number'?{doubleValue:v}:typeof v==='boolean'?{booleanValue:v}:Array.isArray(v)?{arrayValue:{values:v.map(encode)}}:{mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]))}}
 let config,session,timer,epoch=0,active=false
 const dirtyIcons=Object.assign(Object.create(null),db.categoryStyleChanges||{})
 db.categoryStyleChanges=dirtyIcons
 const button=document.createElement('button')
 button.id='connectThrifty'
 button.textContent='Connect Thrifty'
 document.querySelector('footer').prepend(button)
 const dialog=document.createElement('dialog')
 dialog.id='thriftyAccount'
 dialog.innerHTML=`<div class="row"><h2>Thrifty account</h2><button id="thriftyClose" aria-label="Close">×</button></div>
 <form id="thriftyConnect">
 <p>Sign in with the account you use on your phone. Review the account before syncing.</p>
 <button type="button" id="googleLogin">Continue with Google</button>
 <button type="button" id="appleLogin">Continue with Apple</button>
 <label>Email<input id="thriftyEmail" type="email" autocomplete="username" required></label>
 <label>Password<input id="thriftyPassword" type="password" autocomplete="current-password" required></label>
 <button class="primary">Sign in with email</button></form>
 <div id="thriftyReview" hidden><b id="thriftyIdentity"></b><p id="thriftyScope"></p>
 <label><input type="checkbox" id="shareHistory"> Also share statement history and categories</label>
 <p>Includes merchants, transaction dates, amounts, bank names, card last four, icons and merchant rules. PDFs, wages and balances stay local.</p>
 <div class="row"><button id="thriftySubmit" class="primary">Start sync</button><button id="thriftyDisconnect">Disconnect</button></div></div>
 <details id="phonePreview" hidden><summary>This month in Thrifty</summary><div id="phoneRows"></div></details>
 <p id="thriftyStatus" role="status"></p><small>Sign-in lasts until you disconnect or quit Moneyboard.</small>`
 document.body.append(dialog)
 const el=id=>dialog.querySelector('#'+id)
 const status=s=>el('thriftyStatus').textContent=s
 button.onclick=()=>dialog.showModal()
 el('thriftyClose').onclick=()=>dialog.close()
 dialog.onclose=()=>{
  el('thriftyPassword').value=''
  if(!session&&active){epoch++;active=false;status('Sign-in canceled.');for(const b of dialog.querySelectorAll('form button'))b.disabled=false}
 }
 function disconnect(){
  epoch++;clearInterval(timer);session=null;phoneFeed=null
  el('phonePreview').hidden=true;el('phoneRows').textContent=''
  el('thriftyReview').hidden=true;el('thriftyConnect').hidden=false
  el('thriftyConnect').reset();el('shareHistory').checked=false;el('shareHistory').disabled=false
  el('thriftySubmit').textContent='Start sync';button.textContent='Connect Thrifty'
  el('thriftyIdentity').textContent='';el('thriftyScope').textContent=''
  status('Disconnected. Synced history remains in your account.');render()
 }
 el('thriftyDisconnect').onclick=disconnect
 async function json(url,options={}){
  const res=await fetch(url,{...options,signal:AbortSignal.timeout(20000)})
  if(!res.ok){
   const code=(await res.json().catch(()=>({}))).error?.message||''
   if(res.status===404)throw Error('No Thrifty profile found. Finish setup in Thrifty with this account first.')
   if(res.status===403&&url.includes('/statements/'))throw Error('Firestore denied the statement upload. Check the owner rule for users/{uid}/statements/{id}. Sync will retry automatically.')
   if(res.status===403)throw Error('Firebase denied access. Check the sign-in provider, API key restrictions and Firestore permissions.')
   if(res.status===409||code.includes('precondition'))throw Error('The account changed. Sync again to use the latest version.')
   if(url.includes('signInWithPassword'))throw Error('Email sign-in failed. Check your password or use your original provider.')
   throw Error('Firebase request failed ('+res.status+'). Try reconnecting.')
  }
  return res.status===204?{}:res.json()
 }
 const auth=(method,data)=>json('https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+config.apiKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 async function request(s,path='',options={}){
  if(Date.now()>=s.expires){
   const v=await json('https://securetoken.googleapis.com/v1/token?key='+config.apiKey,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:s.refreshToken})})
   if(v.user_id!==s.uid)throw Error('Please reconnect your account.')
   Object.assign(s,{idToken:v.id_token,refreshToken:v.refresh_token,expires:Date.now()+Number(v.expires_in)*1000-60000})
  }
  if(s.epoch!==epoch)throw Error('Disconnected.')
  return json('https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/documents/users/'+encodeURIComponent(s.uid)+path,{...options,headers:{Authorization:'Bearer '+s.idToken,'Content-Type':'application/json'}})
 }
 async function profile(s){
  const doc=await request(s)
  const user=decode({mapValue:{fields:doc.fields}})
  if(!user||user.id!==s.uid||!doc.updateTime||!Array.isArray(user.months)||!Number.isFinite(user.budget))throw Error('This account has no compatible Thrifty profile.')
  return {user,version:doc.updateTime}
 }
 async function login(provider){
  if(active||session)return
  active=true
  const attempt=++epoch
  const password=el('thriftyPassword').value
  el('thriftyPassword').value=''
  for(const b of dialog.querySelectorAll('form button'))b.disabled=true
  try{
   config=await fetch('thrifty-firebase.json').then(r=>r.json()).catch(()=>null)
   if(!config?.apiKey||!config.projectId)throw Error('This build is local only. Add the Thrifty Firebase configuration and rebuild to enable sync.')
   status(provider==='email'?'Signing in…':'Continue in your browser, then return here.')
   let result
   if(provider==='email')result=await auth('signInWithPassword',{email:el('thriftyEmail').value.trim(),password,returnSecureToken:true})
   else{
    if(!window.__TAURI__)throw Error('Open the desktop app to sign in with Google or Apple.')
    result=JSON.parse(await window.__TAURI__.core.invoke('provider_login',{provider}))
   }
   if(attempt!==epoch)return
   const {users}=await auth('lookup',{idToken:result.idToken})
   const account=users?.[0]
   if(!account?.localId||!result.refreshToken)throw Error('Sign-in could not be verified.')
   const s={epoch:attempt,uid:account.localId,idToken:result.idToken,refreshToken:result.refreshToken,expires:Date.now()+Number(result.expiresIn)*1000-60000}
   const {user}=await profile(s)
   if(attempt!==epoch)return
   session=s
   el('thriftyConnect').hidden=true;el('thriftyReview').hidden=false
   if(db.historySyncOwner&&db.historySyncOwner!==s.uid){
    el('shareHistory').disabled=true
    el('shareHistory').checked=false
   }
   el('thriftyIdentity').textContent=account.email||user.email||account.localId
   el('thriftyScope').textContent='Use Moneyboard’s '+cash(monthlyCap())+' cap in Thrifty (currently '+cash(Math.round(user.budget*100))+'). Read this month’s purchases and mark matched bills outside the cap. Updates every minute while open.'
   status(el('shareHistory').disabled?'History belongs to another account and cannot be shared here.':'Signed in. No changes sent yet.')
   button.textContent='Review Thrifty'
  }catch(e){if(attempt===epoch)status(e.message||'Sign-in expired or was canceled. Please try again.')}
  finally{if(attempt===epoch){active=false;for(const b of dialog.querySelectorAll('form button'))b.disabled=false}}
 }
 el('googleLogin').onclick=()=>login('google')
 el('appleLogin').onclick=()=>login('apple')
 el('thriftyConnect').onsubmit=e=>{e.preventDefault();return login('email')}
 async function hash(text){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')
 }
 function historyFields(user){
  const removed=new Set(user.removedCategories||[])
  const shared=[...new Set([...categories,...user.customCategories||[]])].filter(c=>!removed.has(c))
  if(!shared.includes('Uncategorized'))shared.push('Uncategorized')
  const rules=[...new Map([...JSON.parse(user.moneyboardRulesJSON||'[]'),...db.merchantDefaults||[]])]
  return {customCategories:shared,categoryAppearances:Object.fromEntries(shared.map(category=>[category,ThriftyCategoryStyles.resolve(category,dirtyIcons[category]||user.categoryAppearances?.[category]||db.categoryAppearances?.[category])])),moneyboardRulesJSON:JSON.stringify(rules)}
 }
 async function pushHistory(s,shared){
  for(const statement of db.statements){
   const payload=JSON.stringify({bank:statement.bank,card:statement.card,close:statement.close,rows:statement.rows.map(r=>{
    const cat=r.cat||classify(r.name)
    return {date:r.date,name:r.name,amount:r.amount,cat:shared.includes(cat)?cat:'Uncategorized'}
   })})
   if(new TextEncoder().encode(payload).length>900000)throw Error('One statement is too large to sync. Your local copy is kept.')
   const id=await hash(statement.bank+'|'+statement.card+'|'+statement.close),digest=await hash(payload)
   if(s.sent.get(id)===digest)continue
   await request(s,'/statements/'+id,{method:'PATCH',body:JSON.stringify({fields:{payload:encode(payload)}})})
   s.sent.set(id,digest)
  }
 }
 function canonicalJSON(value){
  const normalized=v=>Array.isArray(v)?v.map(normalized):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalized(v[k])])):v
  return JSON.stringify(normalized(value))
 }
 async function sync(){
  const s=session
  if(!s||active)return
  active=true
  el('thriftySubmit').disabled=true
  status('Syncing…')
  try{
   const {user,version}=await profile(s)
   if(s!==session)return
   const rows=currentPurchases(user),month=phoneDate(new Date()).slice(0,7)
   const imported=transactionRows().filter(r=>r.date.startsWith(month))
   const {pending,settled}=reconcilePhone(imported,rows)
   const bills=matchBills(db.fixed,imported.concat(pending)).filter(Boolean).map(r=>r.phoneID||settled.get(r.id)).filter(Boolean)
   const pendingStyles={...dirtyIcons}
   const updates={budget:monthlyCap()/100,moneyboardBillIDs:bills}
   if(s.history){
    if(db.historySyncOwner&&db.historySyncOwner!==s.uid)throw Error('History belongs to a different account.')
    db.historySyncOwner=s.uid
    localStorage.moneyboard=JSON.stringify(db)
    Object.assign(updates,historyFields(user))
   }
   const fields=Object.fromEntries(Object.entries(updates).filter(([k,v])=>canonicalJSON(user[k])!==canonicalJSON(v)).map(([k,v])=>[k,encode(v)]))
   if(Object.keys(fields).length){
    const query=new URLSearchParams({'currentDocument.updateTime':version})
    for(const key of Object.keys(fields))query.append('updateMask.fieldPaths',key)
    await request(s,'?'+query,{method:'PATCH',body:JSON.stringify({fields})})
   }
   if(s!==session)return
   el('phonePreview').hidden=!rows.length
   el('phoneRows').innerHTML=rows.map(r=>'<div class="line"><span class="grow">'+esc(r.name)+'<br><small>'+esc(r.date)+' · '+(pending.includes(r)?'Pending':'On statement')+(bills.includes(r.phoneID)?' · Bill':'')+'</small></span><b>'+cash(r.amount)+'</b></div>').join('')
   phoneFeed={rows,time:new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})}
   if(s.history){
    categories.splice(0,categories.length,...updates.customCategories)
    db.customCategories=categories.slice()
    for(const [key,style]of Object.entries(pendingStyles))if(dirtyIcons[key]===style)delete dirtyIcons[key]
    db.categoryAppearances={...updates.categoryAppearances,...dirtyIcons}
    db.merchantDefaults=JSON.parse(updates.moneyboardRulesJSON)
    for(const statement of db.statements)for(const r of statement.rows)if(user.removedCategories?.includes(r.cat))r.cat='Uncategorized'
    localStorage.moneyboard=JSON.stringify(db)
   }
   if([0,4].includes(page)&&!document.querySelector('dialog[open]:not(#thriftyAccount)'))render()
   if(s.history){
    try{await pushHistory(s,updates.customCategories)}
    catch(e){
     if(s===session){
      button.textContent='Thrifty · history pending'
      status('Budget and purchases synced. '+s.sent.size+' of '+db.statements.length+' statements shared. '+e.message)
     }
     return
    }
   }
   if(s!==session)return
   button.textContent='Thrifty · synced'
   status('Synced at '+phoneFeed.time+' · '+rows.length+' phone purchases this month · '+pending.length+' awaiting statements.'+(s.history?' '+s.sent.size+' statements shared.':''))
  }catch(e){
   if(s===session){status(e.message);button.textContent='Thrifty · retry'}
  }finally{active=false;el('thriftySubmit').disabled=false}
 }
 window.syncThrifty=()=>session?.sent?sync():undefined
 el('thriftySubmit').onclick=()=>{
  if(!session||active)return
  if(!session.sent){
   session.sent=new Map()
   session.history=el('shareHistory').checked
   el('shareHistory').disabled=true
   el('thriftySubmit').textContent='Sync now'
   timer=setInterval(sync,60000)
  }
  return sync()
 }
 const icons=ThriftyCategoryStyles.icons
 const originalCategoryButton=categoryButton
 categoryButton=function(r){
  const style=ThriftyCategoryStyles.resolve(r.cat,db.categoryAppearances?.[r.cat])
  const icon=icons.includes(style.icon)?style.icon:'tag'
  const color=ThriftyCategoryStyles.color(r.cat,style)
  const image='<img class="sharedCategoryIcon" width="16" height="16" src="category-icons/'+icon+'.png" alt=""> '
  return originalCategoryButton(r).replace('class="editCat"','class="editCat" style="background:'+color+';color:'+ThriftyCategoryStyles.foreground(r.cat,style)+'"').replace('>'+esc(r.cat), '>'+image+esc(r.cat))
 }
 if(typeof render==='function')render()
})()
