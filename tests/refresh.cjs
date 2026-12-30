const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const nodes={},events={}
let scans=0,release
const document={
 querySelector:key=>nodes[key]??={style:{}},
 addEventListener(){}
}
const window={
 addEventListener:(type,fn)=>events[type]=fn,
 __TAURI__:{core:{invoke:async cmd=>{
  assert.equal(cmd,'statement_files')
  scans++
  if(scans===1)await new Promise(resolve=>release=resolve)
  return []
 }}}
}
const ctx=vm.createContext({window,document,localStorage:{},setInterval(){}})
for(const file of ['folder','planning','monthlies','balance','merchant-model','merchants','categories','app'])vm.runInContext(fs.readFileSync('ui/'+file+'.js','utf8'),ctx)
const tick=()=>new Promise(resolve=>setImmediate(resolve))
async function test(){
 const button=nodes['#refresh']
 const pending=button.onclick()
 assert.equal(button.disabled,true)
 release()
 await pending
 assert.equal(scans,2)
 assert.equal(button.disabled,false)
 for(const modifier of ['ctrlKey','metaKey']){
  let prevented=false
  events.keydown({key:'r',[modifier]:true,preventDefault(){prevented=true}})
  assert.ok(prevented)
  await tick()
 }
 events.keydown({key:'r',preventDefault(){assert.fail()}})
 assert.equal(scans,4)
 assert.match(nodes['#notice'].textContent,/Refreshed/)
 console.log('Refresh button, queued refresh, Ctrl+R and Cmd+R passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
