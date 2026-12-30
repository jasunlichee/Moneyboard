// File versions change on edits or replacement. Keep only the current directory's history.
const parserVersion=5
const folderState={pending:null,status:'Checking for PDFs…',errors:[]}
function folderPanel(){
 return '<article><div class="row"><b>Automatic imports</b>'+btn('Open folder','folder')+'</div>'+
 '<p>Drop PDFs into <b>~/Moneyboard/Statements</b>. Moneyboard checks at launch and every 5 seconds while open. Originals stay in the folder.</p>'+
 '<div id="folderStatus"></div></article>'
}
function showFolderStatus(){
 const node=$('#folderStatus')
 const setupStatus=$("#setupStatus")
 if(setupStatus)setupStatus.textContent=folderState.status
 if(node)node.textContent=[folderState.status,...folderState.errors].join('\n')
}
// Preserve previously confirmed transfer classifications only in their own profile.
function loadTransferRules(){
 if(!db.transferRules){
  db.transferRules=[]
  for(const s of db.statements){
   if(!s.deposits)continue
   for(const r of s.rows){
    if(r.name!=='Tesla Car Payment'||!r.original||!/ext trnsfr/i.test(r.original))continue
    if(!transferRule(s,{name:r.original,amount:r.amount}))
     db.transferRules.push({bank:s.bank,card:s.card,source:r.original,amount:r.amount,label:r.name})
   }
  }
 }
 for(const s of db.statements)applyTransferRules(s)
}
function transferRule(s,r){
 return db.transferRules?.find(t=>t.bank===s.bank&&t.card===s.card&&t.source===r.name&&t.amount===r.amount)
}
function applyTransferRules(s){
 if(!s.excluded||!db.transferRules?.length)return
 const keep=[]
 for(const row of s.excluded){
  const rule=transferRule(s,row)
  if(rule)s.rows.push({...row,name:rule.label,original:row.original||row.name})
  else keep.push(row)
 }
 if(keep.length===s.excluded.length)return
 s.excluded=keep
 s.gross=s.rows.reduce((total,r)=>total+r.amount,0)
}
function addStatement(s){
 if(db.statements.some(t=>t.card===s.card&&t.bank===s.bank&&t.close===s.close))return false
 applyTransferRules(s)
 if(db.merchantDefaults?.length){
  const defaults=new Map(db.merchantDefaults)
  for(const row of s.rows){
   const saved=defaults.get(merchantKey(row.name))
   if(saved&&!row.cat)row.cat=saved
  }
 }
 db.statements.push(s)
 return true
}
async function scanFolder(retry=false){
 if(!window.__TAURI__)return
 if(folderState.pending){
  if(!retry)return
  await folderState.pending
 }
 const task=readStatements(retry)
 folderState.pending=task
 try{await task}finally{if(folderState.pending===task)folderState.pending=null}
}
async function readStatements(retry){
 const invoke=window.__TAURI__.core.invoke
 const added=[]
 try{
  const files=await invoke('statement_files')
  const prior=new Map(db.folderFiles||[])
  const next=[],errors=[]
  let duplicates=0,updated=false
  const needsHistory=db.statements.some(s=>s.deposits&&(s.balance==null||s.rows.some(r=>!r.original)))
  for(const [name,stamp] of files){
   let record=prior.get(name)
   // Upgrade cached statements in place without restoring removed imports or replacing edits.
   if(needsHistory&&record?.stamp===stamp&&!record.error&&record.parserVersion!==parserVersion){
    try{
     const s=parsePDF(await invoke('folder_pdf',{name,stamp}))
     const old=db.statements.find(t=>t.bank===s.bank&&t.card===s.card&&t.close===s.close)
     if(old&&s.deposits){
      if(s.balance!=null)Object.assign(old,{balance:s.balance,start:s.start})
      old.rows.forEach((r,i)=>{
       const fresh=s.rows[i]
       if(fresh?.original&&fresh.date===r.date&&fresh.amount===r.amount&&fresh.name===r.name)r.original=fresh.original
      })
      updated=true
     }
     record={...record,parserVersion}
    }catch(err){record={...record,error:String(err.message||err),parserVersion}}
   }else if(record?.stamp!==stamp || (record.error&&(retry||record.parserVersion!==parserVersion))){
    record={stamp,parserVersion}
    try{
     const s=parsePDF(await invoke('folder_pdf',{name,stamp}))
     if(addStatement(s))added.push(s)
     else record.duplicate=true
    }catch(err){record.error=String(err.message||err)}
   }
   if(record.error)errors.push(name+' · '+record.error)
   if(record.duplicate)duplicates++
   next.push([name,record])
  }
  const changed=JSON.stringify(next)!==JSON.stringify(db.folderFiles)
  db.folderFiles=next
  folderState.errors=errors
  folderState.status=files.length+' PDFs in folder · '+duplicates+' duplicates skipped · '+errors.length+' errors'
  if(changed||retry){
   localStorage.moneyboard=JSON.stringify(db)
   const messages=added.map(s=>s.bank+' · '+s.close+' · '+cash(s.gross)+(s.deposits?' checking spending verified':' purchases verified'))
   if(errors.length)messages.push('Check Statements for '+errors.length+' PDF import error(s).')
   if(messages.length||retry)notice.textContent=messages.join('\n')||'Refreshed · '+folderState.status
   if(retry||updated&&page===0||added.length&&[0,1,3,4,5].includes(page)&&document.activeElement?.id!=='search'){
    if(added.length&&page===0&&db.statements.length===added.length)month.value=added.map(s=>s.close.slice(0,7)).sort().pop()
    render()
   }
  }
 }catch(err){
  folderState.status='Folder check failed · '+String(err.message||err)
  notice.textContent=folderState.status
 }finally{
  showFolderStatus()
 }
}
