function parsePDF(s){
 if(/Wells Fargo Everyday Checking/i.test(s))return parseChecking(s)
 const bank=s.includes('Opening/Closing Date')?'Chase':/citi.com\/costco/i.test(s)?'Citi Costco':/wellsfargo/i.test(s)?'Wells Fargo':''
 const period=s.match(/(?:Opening\/Closing Date|Statement Period|Billing Period:)\s*[\d/]+\s*(?:-|to)\s*(\d\d)\/(\d\d)\/(?:20)?(\d\d)/)
 const card=s.match(/(?:XXXX XXXX XXXX |ending in:? )(\d{4})/i)?.[1]
 if(!period||!bank||!card)throw Error('Unrecognized statement or missing card details')
 const close='20'+period[3]+'-'+period[1]+'-'+period[2],rows=[]
 const cents=v=>Math.round(Number(v.replace(/[$,]/g,''))*100)
 function add(date,name,amount){
 if(/payment thank|thank you.*payment|autopay payment/i.test(name))return
 rows.push({date:(+close.slice(0,4)-(date.slice(0,2)>period[1]))+'-'+date.replace('/','-'),name:name.trim(),amount:cents(amount)})
 }
 let total=s.match(/^Purchases\s*\+?\$([\d,.]+)/mi)?.[1]
 if(bank==='Wells Fargo'){
  const layout=s.split('\n---WELLS ROWS---\n').pop()
  const heading='Purchases, Balance Transfers & Other Charges'
  let mode='',credits=0
  total=undefined
  for(const raw of layout.split('\n')){
   const line=raw.trim().replace(/\s+/g,' ')
   if(line===heading){mode='purchase';continue}
   if(line==='Other Credits'){mode='credit';continue}
   if(line.startsWith('TOTAL ')){
    if(line.startsWith('TOTAL '+heading.toUpperCase()+' FOR THIS PERIOD')){
     total=line.match(/\$([\d,]+\.\d\d)$/)?.[1]
    }
    mode=''
    continue
   }
   if(!mode)continue
   const m=line.match(/^\d{4} (\d\d\/\d\d) \d\d\/\d\d [A-Z0-9]{17} (.+?) \$?([\d,]+\.\d\d)$/)
   if(!m)continue
   if(mode==='credit')credits+=cents(m[3])
   add(m[1],m[2],(mode==='credit'?'-':'')+m[3])
  }
  const printedCredits=layout.match(/^- Other Credits\s+\$([\d,]+\.\d\d)/mi)?.[1]
  if(printedCredits&&credits!==cents(printedCredits))throw Error('Wells Fargo credits did not reconcile. Nothing imported.')
 }else if(bank==='Chase'){
  const advance=cents(s.match(/^Cash Advances \+?\$([\d,]+\.\d\d)/m)?.[1]||'0')
  const entries=[...s.matchAll(/^(\d\d\/\d\d) (.+?) (-?\$?[\d,]*\.\d\d)$/gm)]
  // Chase puts advances immediately after purchases and before bank charges.
  const activity=entries.filter(([,date,name])=>!/^(?:ANNUAL MEMBERSHIP FEE|TRANSACTION FEE|(?:CASH ADVANCE|PURCHASE) INTEREST CHARGE)$/i.test(name))
  let remaining=advance
  while(remaining>0&&activity.length){
   const amount=cents(activity.at(-1)[3])
   if(amount<=0||amount>remaining)break
   remaining-=amount
   activity.pop()
  }
  if(remaining)throw Error('Chase cash advances did not reconcile. Nothing imported.')
  for(const m of activity)add(...m.slice(1))
 }else{
  for(const m of s.matchAll(/^(\d\d\/\d\d) \d\d\/\d\d (.+?) (-?\$[\d,]+\.\d\d)$/gm))add(...m.slice(1))
 }
 const gross=rows.reduce((a,r)=>a+Math.max(0,r.amount),0)
 if(!total)throw Error(bank+' purchase total could not be read. Nothing imported.')
 if(gross!==cents(total))throw Error(bank+' purchases did not reconcile ('+gross/100+' vs '+total+'). Nothing imported.')
 return {bank,card,close,rows,gross}
}
if(typeof module!=='undefined')module.exports=parsePDF
function parseChecking(text){
 const s=text.split('\n---WELLS ROWS---\n').pop()
 const end=s.match(/^([A-Z][a-z]+) (\d+), (\d{4}) Page 1/m)
 const account=s.match(/Account number:\s*([\dXx*]+)(\d{4})/i)
 const totals=s.match(/^Totals\s+\$([\d,.]+)\s+\$([\d,.]+)/m)
 if(!end||!account||!totals)throw Error('Missing checking statement details or totals.')
 const close=new Date(end[0].split(' Page')[0]+' UTC').toISOString().slice(0,10)
 const rows=[],deposits=[],excluded=[]
 const cents=v=>Math.round(Number(v.replaceAll(',',''))*100)
 let credit=0,debit=0
 for(const line of s.split(/Transaction history\n/i).pop().split('\nTotals ')[0].split('\n')){
  const m=line.replace(/^\+ /,'').match(/^(\d{1,2})\/(\d{1,2}) (.+?)\s+([\d,]+\.\d\d)(?:\s+-?[\d,]+\.\d\d)?$/)
  if(!m)continue
  const [,mo,day,description,value]=m
  const date=(+end[3]-(+mo>+close.slice(5,7)))+'-'+mo.padStart(2,'0')+'-'+day.padStart(2,'0')
  const amount=cents(value)
  if(line.startsWith('+ ')){
   credit+=amount
   const job=(/payroll|direct deposit|edipayment/i.test(description)?description.split(/payroll|direct deposit|edipayment/i)[0].trim()||'Payroll':null)
   deposits.push({date,amount,name:job||description.split(/\bRef\b|\d{5}/i)[0].trim(),job})
   continue
  }
  debit+=amount
  const name=description.replace(/^(?:Recurring Payment|Purchase) authorized on \d+\/\d+ /i,'').split(/\bRef\b|\d{5}/i)[0].trim()
  if(/credit crd epay|online transfer|ext trnsfr|robinhood funds|credit card payment|citi card online/i.test(description)){
   excluded.push({date,amount,name})
  }else rows.push({date,amount,name,original:description,recurring:/^Recurring Payment/i.test(description)})
 }
 if(credit!==cents(totals[1])||debit!==cents(totals[2]))throw Error('Checking deposits or withdrawals did not reconcile. Nothing imported.')
 const opening=s.match(/Beginning balance on (\d+)\/(\d+)\s+(-?\$[\d,.]+)/i)
 const closing=s.match(/Ending balance on \d+\/\d+\s+(-?\$[\d,.]+)/i)
 let history={}
 if(opening&&closing){
  const start=(+end[3]-(+opening[1]>+close.slice(5,7)))+'-'+opening[1].padStart(2,'0')+'-'+opening[2].padStart(2,'0')
  const balance=cents(closing[1].replace('$',''))
  if(cents(opening[3].replace('$',''))+credit-debit!==balance)throw Error('Checking balance did not reconcile.')
  history={start,balance}
 }
 return {bank:'Wells Fargo Checking',card:account[2],close,...history,rows,deposits,excluded,credit,debit,gross:rows.reduce((sum,r)=>sum+r.amount,0)}
}
