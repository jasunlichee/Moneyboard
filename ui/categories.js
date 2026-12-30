// Match the merchant across banks, ignoring order IDs and location suffixes.
// Payment platforms can cover many different sellers, so matches are always opt-in.
function merchantKey(name){
 const clean=name.normalize('NFKD').toUpperCase().replace(/[^A-Z0-9]+/g,' ').trim()
 for(const brand of ['PSA CARD','TEMU','PAYPAL','EBAY','AMAZON','STARBUCKS','COSTCO','TARGET','NETFLIX','SPOTIFY','DOORDASH','WALMART','APPLE COM BILL']){
  const pattern=brand.replaceAll(' ',' *')
  if(new RegExp('(?:^| )'+pattern+'(?= |[0-9]|$)').test(clean))return brand
 }
 const words=clean.replace(/^(?:WWW|SQ|TST|SP) /,'').split(' ').filter(w=>!/[0-9]/.test(w)&&w.length>1)
 return words.slice(0,2).join(' ')||clean
}
function categoryButton(r){
 return '<button class="editCat" data-action="editcat:'+r.id+'" title="Change category and find similar transactions">'+esc(r.cat)+' ▾</button>'
}
function transactionRows(){
 return db.statements.flatMap((s,i)=>s.rows.map((r,j)=>({...r,id:i+':'+j,bank:s.bank,card:s.card,cat:r.cat||classify(r.name)}))).sort((a,b)=>b.date.localeCompare(a.date))
}
function categoryDialog(id){
 const rows=transactionRows()
 const original=rows.find(r=>r.id===id)
 if(!original)return
 const key=merchantKey(original.name)
 const matches=rows.filter(r=>r.id!==id&&key&&merchantKey(r.name)===key)
 const saved=db.merchantDefaults?.find(([merchant])=>merchant===key)?.[1]
 const dialog=$('#categoryEditor')
 const details=r=>'<span class="grow">'+merchantLabel(r)+'<small>'+r.date+' · '+bankBadge(r)+' · '+esc(r.cat)+'</small></span><b class="amount">'+cash(r.amount)+'</b>'
 dialog.innerHTML='<form id="editForm"><h2 id="editorTitle">Change category</h2><div class="line source">'+details(original)+'</div>'+
 '<div class="choice"><div id="existingChoice"><label>Move to<select id="newCategory">'+
 categories.map((name,i)=>({name,i})).sort((a,b)=>a.name.localeCompare(b.name)).map(({name,i})=>'<option value="'+i+'" '+(name===original.cat?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>'+
 '<button type="button" id="editAppearance" aria-expanded="false" aria-controls="categoryDetails">Edit style</button>'+
 '<button type="button" id="addCategory">＋ Add new category</button></div>'+
 '<div id="createHeading" hidden><b>New category</b><button type="button" id="useExisting">Use existing category</button></div>'+
 '<div id="categoryDetails" hidden><label hidden id="customLabel">Category name<input id="customName" maxlength="40" placeholder="e.g. Collectibles"></label>'+
 '<label>Icon<select id="categoryIcon"></select></label><label>Color<select id="categoryColor"></select></label></div></div>'+
 '<label class="remember"><input type="checkbox" id="rememberMerchant" '+(saved?'checked':'')+'> Remember this category for future '+esc(key)+' transactions</label>'+
 '<div class="row"><b>Similar transactions · '+matches.length+'</b>'+(matches.length?'<button type="button" id="selectMatches">Add all</button>':'')+'</div>'+
 '<p>Across all months and accounts. Only checked matches will move with the original.</p>'+
 '<div class="matchList">'+matches.map((r,i)=>'<label class="line"><input type="checkbox" value="'+i+'">'+details(r)+'</label>').join('')+'</div>'+
 '<div class="row actions"><span class="grow" id="selectionTotal" aria-live="polite"></span><button type="button" id="cancelEdit">Cancel</button><button class="apply">Apply</button></div></form>'
 const boxes=[...dialog.querySelectorAll('.matchList input[type=checkbox]')]
 const picker=$('#newCategory'),custom=$('#customName')
 const icon=$('#categoryIcon'),color=$('#categoryColor'),styles=ThriftyCategoryStyles
 for(const name of styles.icons)icon.add(new Option(name.replaceAll('.',' '),name))
 for(const [key,swatch] of Object.entries(styles.colors)){
  const option=new Option(swatch.name,key)
  option.style.backgroundColor=swatch.hex
  color.add(option)
 }
 let creating=false,base
 const canonical=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 const categoryName=()=>creating?custom.value.trim():categories[+picker.value]
 const styleChanged=()=>icon.value!==base.icon||color.value!==(base.colorHex?'custom':base.theme)
 function preview(){
  const style={icon:icon.value,theme:color.value==='custom'?base.theme:color.value,isCustom:true}
  if(color.value==='custom')style.colorHex=base.colorHex
  color.style.backgroundColor=styles.color(categoryName(),style)
  color.style.color=styles.foreground(categoryName(),style)
  return style
 }
 function loadAppearance(){
  const name=categoryName()
  base=creating?{icon:'tag',theme:'porange'}:styles.resolve(name,db.categoryAppearances?.[name])
  color.querySelector('[value="custom"]')?.remove()
  if(base.colorHex)color.add(new Option('Custom','custom'))
  icon.value=base.icon
  color.value=base.colorHex?'custom':base.theme
  preview()
 }
 function setMode(create,edit=false){
  creating=create
  $('#existingChoice').hidden=create
  $('#createHeading').hidden=!create
  $('#categoryDetails').hidden=!(create||edit)
  $('#customLabel').hidden=!create
  custom.disabled=!create
  custom.required=create
  picker.disabled=create
  $('#editAppearance').setAttribute('aria-expanded',String(edit))
  $('#editAppearance').textContent=edit?'Cancel style':'Edit style'
  custom.setCustomValidity('')
  loadAppearance()
  update()
 }
 $('#addCategory').onclick=()=>{setMode(true);custom.focus()}
 $('#useExisting').onclick=()=>{setMode(false);picker.focus()}
 $('#editAppearance').onclick=()=>setMode(false,$('#categoryDetails').hidden)
 picker.onchange=()=>setMode(false)
 color.onchange=preview
 const selected=()=>[original,...boxes.filter(b=>b.checked).map(b=>matches[+b.value])]
 function update(){
  const picked=selected()
  $('#selectionTotal').textContent=picked.length+' selected · '+cash(sum(picked))
  if(boxes.length)$('#selectMatches').textContent=boxes.every(b=>b.checked)?'Clear matches':'Add all'
  dialog.querySelector('.apply').disabled=creating?!custom.value.trim():!styleChanged()&&picked.every(r=>r.cat===categories[+picker.value])&&$('#rememberMerchant').checked===!!saved
 }
 if(boxes.length)$('#selectMatches').onclick=()=>{
  const check=!boxes.every(b=>b.checked)
  boxes.forEach(b=>b.checked=check)
  update()
 }
 $('#cancelEdit').onclick=()=>dialog.close()
 dialog.oninput=update
 dialog.onchange=update
 $('#editForm').onsubmit=e=>{
  e.preventDefault()
  const category=categoryName()
  if(!category)return
  if(creating){
   if(categories.some(c=>canonical(c)===canonical(category))){
    custom.setCustomValidity('This category already exists. Choose it from the existing categories.')
    custom.reportValidity()
    return
   }
   if(canonical(category)==='credits'){custom.setCustomValidity('Credits is reserved for refunds. Choose another name.');custom.reportValidity();return}
   categories.push(category)
   ;(db.customCategories??=[]).push(category)
  }
  if(creating||styleChanged()){
   const style=preview()
   db.categoryAppearances??={}
   db.categoryStyleChanges??={}
   db.categoryAppearances[category]=style
   db.categoryStyleChanges[category]=style
  }
  db.merchantDefaults=(db.merchantDefaults||[]).filter(([merchant])=>merchant!==key)
  if(key&&$('#rememberMerchant').checked)db.merchantDefaults.push([key,category])
  const chosen=selected()
  for(const r of chosen){
   const [i,j]=r.id.split(':')
   db.statements[i].rows[j].cat=category
  }
  const scroll=$('.itemList')?.scrollTop||0
  dialog.close()
  render()
  if($('.itemList'))$('.itemList').scrollTop=scroll
  notice.textContent=chosen.length+' transaction'+(chosen.length===1?'':'s')+' categorized as '+category+'.'
 }
 custom.oninput=()=>custom.setCustomValidity('')
 setMode(false)
 dialog.showModal()
}

function purchaseCard(row){
 const style=ThriftyCategoryStyles.resolve(row.cat,db.categoryAppearances?.[row.cat])
 const date=new Date(row.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'})
 return '<div class="line purchaseCard" style="--purchaseColor:'+ThriftyCategoryStyles.color(row.cat,style)+';--purchaseText:'+ThriftyCategoryStyles.foreground(row.cat,style)+';--purchaseIconFilter:'+(ThriftyCategoryStyles.foreground(row.cat,style)==='#ffffff'?'invert(1)':'none')+'">'+
 '<img class="purchaseIcon" src="category-icons/'+style.icon+'.png" alt="">'+
 '<div class="purchaseInfo">'+merchantLabel(row)+'<small class="purchaseMeta">'+categoryButton(row)+' '+bankBadge(row)+matchedLabel(row)+'</small></div>'+
 '<div class="purchaseNumbers"><time datetime="'+esc(row.date)+'">'+esc(date)+'</time><b class="amount'+(row.amount<0?' credit':'')+'">'+cash(row.amount)+'</b></div></div>'
}
