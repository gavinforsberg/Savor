'use strict';
const $ = s => document.querySelector(s);
const esc = (s='') => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ic = (name,size=19) => '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
const button = (act,icon,label,cls='',id='',tip='') => `<button type="button" data-action="${act}" data-id="${esc(id)}" class="${cls}" ${tip?'title="'+esc(tip)+'" aria-label="'+esc(tip)+'"':''}>${icon?ic(icon):''}${esc(label)}</button>`;
const count = (n,noun) => n+' '+noun+(n===1?'':'s');
const titleOf = id => state.recipes.find(r=>r.id===id);
const cats=()=>[...new Set(state.recipes.map(r=>r.category))].sort((a,b)=>a.localeCompare(b));
const cleanLines = s=>s.split(/\r?\n|[\u2028\u2029]/).map(s=>s.trim()).filter(Boolean);
const dialog=$('#dialog');
const view=$('#view');
const toolbar=$('#toolbar');
let state, page='all', category='', query='', sort='recent', layout='grid', activeId='', step=0;
let checks=new Set(), scrollYBefore=0, wake=null, toastTimer, pending=false, modal='', draftPhoto='', pasted='', dirty=false, restored, photoBusy=false;
function notify(msg) {
  const el=$('#toast'); el.textContent=msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),3000);
}
function hint(msg) {
  const el=$('#hint');
  if(dialog.open&&el){el.textContent=msg; el.scrollIntoView({block:'nearest'});}
  else notify(msg);
}
function valid(data) {
  const str=s=>typeof s==='string';
  const strings=a=>Array.isArray(a)&&a.every(str);
  const id=s=>str(s)&&/^[a-zA-Z0-9-]{1,70}$/.test(s);
  return data?.version===1 && Array.isArray(data.recipes) && Array.isArray(data.list)
  && data.recipes.every(r=>r && id(r.id)&&str(r.title)&&r.title.trim()&&str(r.category)&&r.category.trim()&&
      strings(r.ingredients)&&strings(r.steps)&&str(r.source)&&str(r.notes)&&typeof r.favorite==='boolean'
      && (!r.photo || (str(r.photo)&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(r.photo))))
  && new Set(data.recipes.map(r=>r.id)).size===data.recipes.length
  && data.list.every(i=>i&&id(i.id)&&str(i.text)&&str(i.from)&&typeof i.done==='boolean')
  && new Set(data.list.map(i=>i.id)).size===data.list.length;
}
async function commit(next) {
  if(pending)return false;
  pending=true;status('Saving…');
  try {
    if(!valid(next))throw Error('Invalid data');
    const warning=await savor.write(JSON.stringify(next));
    state=next;pending=false;status(warning?'Recovery copy failed':'Saved locally',warning);
    return true;
  }catch(e){
    console.error(e);pending=false;status('Save failed',true);
    hint('Could not save. Check free space and try again.');return false;
  }
}
function art(r) {
  const picture = r.photo ? '<img alt="" src="'+r.photo+'">' : '<div class="no-photo">'+ic('chef-hat',48)+'</div>';
  return '<div class="photo" aria-hidden="true">'+picture+'</div>';
}
function favorite(r) {
  const msg=r.favorite?'Remove '+r.title+' from favorites':'Add '+r.title+' to favorites';
  return button('favorite','heart','','heart icon'+(r.favorite?' liked':''),r.id,msg);
}
function meta(r) {
  return `<div class="meta">${ic('shopping-basket',16)}${count(r.ingredients.length,'ingredient')}<b>·</b>${ic('list-ordered',16)}${count(r.steps.length,'step')}</div>`;
}
let saveStatus='Saved locally', saveError=false;
function status(message,error=false) {
  saveStatus=message;saveError=error;
  const label=$('#saveStatus');
  if(label){
    label.classList.toggle('failed',error);
    label.innerHTML=ic(error?'circle-alert':pending?'clock':'circle-check',16)+esc(message);
  }
}
function navigation() {
  const nav=(action,icon,label,active)=>`<button data-action="${action}" ${active?'aria-current="page"':''}>${ic(icon,18)}${label}</button>`;
  $('#top').innerHTML=`<div class="bar">
    <button class="brand" data-action="all"><img alt="" src="mark.svg">Savor</button>
    <nav aria-label="Cookbook">
      ${nav('all','book-open','Recipes',page==='all'||page==='category')}
      ${nav('favorites','heart','Favorites',page==='favorites')}
      ${nav('list','shopping-basket','Shopping list',page==='list')}
    </nav>
    <div class="tools"><span id="saveStatus" role="status"></span>
      <div class="pop"><button class="outline" data-action="files" aria-controls="files" aria-expanded="false">File ${ic('chevron-down',15)}</button>
        <div class="menu" id="files" hidden>
        ${button('export','download','Export backup')}
        ${button('import','upload','Import cookbook')}
        ${button('recover','archive-restore','Import recovery copy')}
        ${button('folder','folder-open','Show data folder')}
        ${activeId||page==='list'?'<hr>'+button('print','printer',activeId?'Print recipe':'Print shopping list'):''}
        <hr>${button('about','circle-help','About Savor')}
        </div>
      </div>
    </div>
  </div>`;
  status(saveStatus,saveError);
}
window.addEventListener('beforeunload',e=>{if(dirty||pending){e.preventDefault();e.returnValue=false}});
function dismissFiles() {
  if(!$('#files'))return;
  $('#files').hidden=true;
  $('[data-action=files]').setAttribute('aria-expanded','false');
}
function browse() {
  activeId='';navigation();
  const heading=page==='category'?category:page==='favorites'?'Favorites':'All recipes';
  const chooser=page==='favorites'?'<h1>Favorites</h1>':`<h1 class="chooser"><span>${esc(heading)}</span>${ic('chevron-down',23)}
    <select aria-label="Recipe category" id="categoryFilter"><option value="">All recipes</option>
      ${cats().map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')}</select></h1>`;
  toolbar.innerHTML=chooser+'<div class="spacer"></div>'+button('paste','clipboard-paste','Paste recipe','outline')+button('new','plus','New recipe','primary');
  if($('#categoryFilter')){
    $('#categoryFilter').value=page==='category'?category:'';
    $('#categoryFilter').onchange=e=>go(e.target.value?'category':'all',e.target.value);
  }
  view.innerHTML=`<div class="heading">
    <label class="search">${ic('search',20)}<input type="search" id="query" placeholder="Search recipes or ingredients" aria-label="Search recipes or ingredients" value="${esc(query)}"><kbd>/</kbd></label>
    <div class="spacer"></div><span id="total"></span>
    <label class="sort">${ic('arrow-down-wide-narrow',18)}<span id="sortText"></span>${ic('chevron-down',15)}
    <select id="sort" aria-label="Sort recipes"><option value="recent">Recently added</option><option value="az">Name A–Z</option><option value="za">Name Z–A</option><option value="short">Fewest steps</option></select></label>
    <div class="layout">${button('grid','layout-grid','','icon','','Grid view')}${button('rows','list','','icon','','List view')}</div></div>
    <div id="cards"></div>`;
  $('#sort').value=sort;
  $('#sort').onchange=e=>{sort=e.target.value; cards()};
  $('#query').oninput=e=>{query=e.target.value;cards()};
  cards();
}
function cards() {
  const words=query.trim().toLowerCase().split(/\s+/);
  let recipes=state.recipes.filter(r=>(page==='all'||(page==='favorites'?r.favorite:r.category===category)) &&
    words.every(w=>[r.title,r.category,...r.ingredients,r.notes,...r.steps].join(' ').toLowerCase().includes(w)));
  if(sort!=='recent') recipes.sort((a,b)=>sort==='short'?a.steps.length-b.steps.length:(sort==='az'?1:-1)*a.title.localeCompare(b.title));
  $('#sortText').textContent=$('#sort').selectedOptions[0].textContent;
  $('#total').textContent=count(recipes.length,'recipe');
  $('.layout').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.action===layout));
  const box=$('#cards');
  box.className=layout;
  box.innerHTML=recipes.map(r=>`<article class="card">
    ${art(r)}<div class="copy"><div class="kicker">${esc(r.category)}</div>
    <h2><button class="open" data-action="open" data-id="${r.id}">${esc(r.title)}</button></h2>${meta(r)}</div>
    ${favorite(r)}</article>`).join('');
  if(!recipes.length) box.innerHTML=query.trim()?empty('search','No matching recipes','Try a different ingredient or recipe name.',button('clear','x','Clear search','outline')):
    page==='favorites'?empty('heart','No favorites yet','Use the heart on a recipe to keep it here.',button('all','book-open','Browse recipes','outline')):
    empty('book-open','Your cookbook is empty','Paste a recipe or write one from scratch.',button('startImport','upload','Import from backup','outline'));
}
function empty(icon,title,text,cta=''){
  return `<div class="empty">${ic(icon,36)}<h2>${title}</h2><p>${text}</p>${cta}</div>`;
}
function ingredients(r) {
  return `<section class="ingredients"><div class="group"><h2>Ingredients</h2>
    ${checks.size?button('reset','rotate-ccw','Reset','subtle'):''}</div>
    ${r.ingredients.map((s,i)=>`<label><input type="checkbox" data-index="${i}" ${checks.has(i)?'checked':''}><span>${esc(s)}</span></label>`).join('')||'<p>No ingredients listed.</p>'}
    ${r.ingredients.length?button('basket','shopping-basket','Add to shopping list','outline wide'):''}</section>`;
}
function detail() {
  navigation();
  const r=titleOf(activeId);
  toolbar.innerHTML=button('back','arrow-left','Back','plain')+'<div class="spacer"></div>'+
    button('delete','trash-2','','icon danger','','Delete recipe')+button('print','printer','','icon','','Print recipe')+
    button('copy','copy','','icon','','Copy recipe')+button('edit','pencil','Edit','outline')+
    (r.steps.length?button('cook','play','Cook mode','primary'):'');
  view.innerHTML=`<div class="detail">
    <div class="hero">${art(r)}<div><div class="kicker">${esc(r.category)}</div><h1>${esc(r.title)}</h1>${meta(r)}</div>${favorite(r)}</div>
    <div class="columns">${ingredients(r)}
    <section class="steps"><h2>Directions</h2>
      <ol>${r.steps.map((s,i)=>'<li><strong>'+(i+1)+'</strong><span>'+esc(s)+'</span></li>').join('')||'<li>No directions listed.</li>'}</ol>
      ${r.notes?'<div class="notes"><h2>Notes</h2><p>'+esc(r.notes)+'</p></div>':''}
      ${r.source?'<p class="source">Source · '+esc(r.source)+'</p>':''}
    </section></div></div>`;
  bindChecks();
}
function bindChecks() {
  $('.ingredients').onchange=e=>{
    const i=Number(e.target.dataset.index);
    if(e.target.checked) checks.add(i); else checks.delete(i);
    const parent=$('.ingredients');
    parent.outerHTML=ingredients(titleOf(activeId));bindChecks();
    $('[data-index="'+i+'"]').focus({preventScroll:true});
  };
}
function cook() {
  const r=titleOf(activeId);
  document.body.classList.add('cooking');
  toolbar.innerHTML=button('exit','x','Exit cook mode','outline')+'<div class="spacer"></div><strong>'+esc(r.title)+'</strong>';
  view.innerHTML=`<div class="columns cook">${ingredients(r)}
    <section class="bigstep"><div class="kicker">Step ${step+1} of ${r.steps.length}</div>
      <progress value="${step+1}" max="${r.steps.length}"></progress>
      <p>${esc(r.steps[step])}</p>
      <div class="group">${step?button('previous','arrow-left','Previous','outline'):''}<div class="spacer"></div>
      ${step===r.steps.length-1?button('exit','check','Finish','primary'):button('next','arrow-right','Next step','primary next')}</div>
    </section></div>`;
  bindChecks();
  $('main').scrollTop=0;
}
async function keepAwake(){
  if(!wake&&document.body.classList.contains('cooking')&&document.visibilityState==='visible'){
    try {
      const lock=await navigator.wakeLock.request('screen');
      if(!document.body.classList.contains('cooking')) return lock.release();
      wake=lock; lock.onrelease=()=>{if(wake===lock) wake=null};
    }catch{}
  }
}
document.addEventListener('visibilitychange',keepAwake);
function shopping() {
  navigation();
  toolbar.innerHTML=button('all','arrow-left','All recipes','plain')+'<div class="spacer"></div>'+
    (state.list.length?button('print','printer','','icon','','Print list')+button('copyList','copy','Copy list','outline'):'');
  const done=state.list.filter(i=>i.done).length;
  view.innerHTML=`<div class="shopping"><div class="heading"><h1>Shopping list</h1><span id="total">${state.list.length-done}</span><div class="spacer"></div>
    ${done?button('removeDone','check','Clear checked','outline'):''}</div>
    <form id="addItem" class="group"><input aria-label="Shopping item" placeholder="Add an item" required maxlength="600">${button('addItem','plus','Add','primary')}</form>
    <div class="shoppingItems">${state.list.map(i=>`<div class="group">
      <label><input type="checkbox" data-shop="${i.id}" ${i.done?'checked':''}><span>${esc(i.text)}</span></label>
      <small>${esc(i.from)}</small>${button('drop','x','','icon',i.id,'Remove '+i.text)}</div>`).join('')||empty('shopping-basket','Your list is empty','Add an item above or select ingredients from a recipe.')}</div></div>`;
  $('#addItem').onsubmit=e=>{e.preventDefault();act('addItem')};
  $('.shoppingItems').onchange=async e=>{
    const next=state.list.map(i=>i.id===e.target.dataset.shop?{...i,done:e.target.checked}:i);
    await commit({...state,list:next}); shopping();
  };
}

function openModal(kind,title,content,footer) {
  modal=kind;
  dialog.className=kind;
  dialog.innerHTML=`<div class="dialog-head group"><h2 id="modalTitle">${esc(title)}</h2><div class="spacer"></div>${button('cancel','x','','icon','','Close')}</div>
    <div class="dialog-body">${content}</div><div id="hint" role="alert"></div>
    <footer class="group">${footer}</footer>`;
  if(!dialog.open)dialog.showModal();
  $('.dialog-body').scrollTop=0;
  (dialog.querySelector('[autofocus]')||dialog.querySelector('button')).focus();
}
const cancel=button('cancel','','Cancel','plain');
const space='<div class="spacer"></div>';
function closeModal(){
  modal='';dialog.close();dialog.innerHTML='';dirty=false;pasted='';restored=null;draftPhoto='';
}
function ask(title,text,ok,actName,danger=false) {
  openModal('ask',title,'<p>'+esc(text)+'</p>',space+cancel+button(actName,'',ok,danger?'primary red':'primary'));
}
function cancelModal(){
  if(pending||photoBusy)return;
  if((modal==='edit'||modal==='paste')&&dirty) {
    $('#hint').innerHTML='Discard unsaved changes? '+button('discard','','Discard','plain danger')+button('continue','','Keep editing','plain');
  } else closeModal();
}
dialog.oncancel=e=>{e.preventDefault();cancelModal()};
dialog.oninput=()=>{if(modal==='edit'||modal==='paste')dirty=true;$('#hint').textContent=''};
function pasteModal() {
  openModal('paste','Paste recipe',`<p>Copy one recipe from a website or your notes. Paste the text below, then review the ingredients and directions.</p>
    <textarea id="raw" autofocus placeholder="Paste recipe text here">${esc(pasted)}</textarea>`,
    space+cancel+button('parse','arrow-right','Review recipe','primary next'));
}
function editModal(r={},fromPaste=false) {
  draftPhoto=r.photo||'';
  const current=r.category||(page==='category'?category:'');
  openModal('edit',r.id?'Edit recipe':fromPaste?'Review recipe':'New recipe',`
    <form id="editor">
    <div class="fields">
    <label>Recipe name<input id="title" required autofocus placeholder="Give your recipe a name" value="${esc(r.title)}"></label>
    <label>Category<input id="category" placeholder="Choose or type" list="categories" value="${esc(current)}"></label></div>
    <datalist id="categories">${cats().map(c=>'<option value="'+esc(c)+'"></option>').join('')}</datalist>
    <div class="fields equal">
      <label>Ingredients <small>One per line</small><textarea id="ing" placeholder="Enter ingredients">${esc(r.ingredients?.join('\n'))}</textarea></label>
      <label>Directions <small>One step per line</small><textarea id="directions" placeholder="Enter directions">${esc(r.steps?.join('\n'))}</textarea></label>
    </div>
    <label>Notes<textarea id="notes" placeholder="Tips, substitutions or times">${esc(r.notes)}</textarea></label>
    <label>Source<input id="source" placeholder="Link or cookbook name" value="${esc(r.source)}"></label>
    <div class="group" id="upload"><input type="file" accept="image/jpeg,image/png,image/webp" hidden id="photoFile"><div class="group" id="preview"></div></div>
    </form>`,(fromPaste?button('returnPaste','arrow-left','Original text','plain'):'')+space+cancel+button('save','check','Save recipe','primary',r.id));
  $('#editor').onsubmit=e=>{e.preventDefault();act('save',r.id)};
  $('#photoFile').onchange=async e=>{
    const file=e.target.files[0]; if(!file)return;
    photoBusy=true;
    try {
      const bitmap=await createImageBitmap(file);
      const c=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(bitmap.width,bitmap.height));
      c.width=Math.max(1,Math.round(scale*bitmap.width));c.height=Math.max(1,Math.round(scale*bitmap.height));
      c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
      draftPhoto=c.toDataURL('image/jpeg',0.85);updatePreview();dirty=true;
    }catch{hint('Choose a JPEG, PNG or WebP image.')}
    finally{photoBusy=false;e.target.value=''}
  };
  updatePreview();
}
function updatePreview() {
  $('#preview').innerHTML=(draftPhoto?'<img src="'+draftPhoto+'" alt="Custom photo">':'')+
    button('choose','image-plus',draftPhoto?'Change photo':'Add photo','outline')+
    (draftPhoto?button('removePhoto','x','Remove','plain'):'');
}
async function saveRecipe(id) {
  if(photoBusy)return hint('The photo is still loading.');
  const r={id:id||crypto.randomUUID(),title:$('#title').value.trim(),category:$('#category').value.trim()||'Other',
    ingredients:cleanLines($('#ing').value),steps:cleanLines($('#directions').value),
    notes:$('#notes').value.trim(),source:$('#source').value.trim(),photo:draftPhoto,favorite:titleOf(id)?.favorite||false};
  if(!r.title){$('#title').focus();return hint('Give this recipe a name.')}
  if(!r.ingredients.length&&!r.steps.length)return hint('Add at least one ingredient or direction.');
  const recipes=id?state.recipes.map(old=>old.id===id?r:old):[r,...state.recipes];
  if(await commit({...state,recipes})){
    closeModal();
    if(!id||page==='category'&&r.category!==category){page='all';category='';query='';scrollYBefore=0}
    activeId=r.id;checks.clear();navigation();detail();$('main').scrollTop=0;notify('Recipe saved');
  }
}
function basket() {
  const r=titleOf(activeId);
  openModal('basket','Add to shopping list','<p>Select the ingredients you need.</p>'+r.ingredients.map((s,i)=>
    '<label><input type="checkbox" value="'+i+'" '+(!checks.has(i)?'checked':'')+'><span>'+esc(s)+'</span></label>').join(''),
    button('toggleAll','','Toggle all','plain')+space+cancel+button('addSelected','plus','Add items','primary'));
}
function about(){
  openModal('about','Savor 2.0',`<p>Your cookbook is saved locally in SQLite. Use <b>File → Export backup</b> to move it to another computer.</p>
    <p>Up to seven daily recovery copies are kept on this computer. They can include deleted recipes. Keep personal backups private.</p>
    <p>Use <b>Paste recipe</b> to separate copied text into editable ingredients and steps. A link is saved as a source. Savor works offline.</p>`,space+button('cancel','','Done','primary'));
}
async function importCookbook(recovery) {
  try {
    const text=await savor.import(recovery);
    if(text===null)return;
    const data=JSON.parse(text);
    if(!valid(data))throw Error();
    restored=data;
    openModal('import',recovery?'Import recovery copy':'Import cookbook',
      '<p>This copy contains '+count(data.recipes.length,'recipe')+' and '+count(data.list.length,'shopping item')+'.</p><p><b>Merge</b> keeps your current recipes and adds new or changed versions. <b>Replace</b> restores everything from this copy.</p>',
      cancel+space+button('replace','','Replace…','outline danger')+button('merge','','Merge','primary'));
  } catch {hint('Choose a valid Savor JSON backup. Your cookbook has not changed.')}
}
async function mergeCookbook(){
  const additions=[];
  for(const r of restored.recipes){
    const matches=state.recipes.filter(old=>old.id===r.id||old.title===r.title);
    if(matches.some(old=>JSON.stringify({...old,id:null})===JSON.stringify({...r,id:null})))continue;
    additions.push(matches.length?{...r,id:crypto.randomUUID(),title:r.title+' (imported)'}:r);
  }
  const items=restored.list.filter(i=>!state.list.some(old=>old.text===i.text&&old.from===i.from)).map(i=>({...i,id:crypto.randomUUID()}));
  if(await commit({...state,recipes:additions.concat(state.recipes),list:state.list.concat(items)})){
    closeModal();go('all');notify(count(additions.length,'recipe')+' and '+count(items.length,'item')+' added');
  }
}
async function exportData() {
  try{
    if(await savor.backup(JSON.stringify(state,null,2)))notify('Backup exported');
  } catch {hint('Could not export. Choose another folder and try again.')}
}
function copyText(text){
  navigator.clipboard.writeText(text).then(()=>notify('Copied to clipboard')).catch(()=>notify('Clipboard unavailable. Select the text to copy it.'));
}
function go(next,id='') {
  page=next;query='';category=id;activeId='';checks.clear();
  if(page==='list')shopping();else browse();
  $('main').scrollTop=0;
}
async function act(action,id='') {
  if(pending)return;
  const r=state&&titleOf(activeId);
  switch(action){
    case 'files':{
      const menu=$('#files');
      menu.hidden=!menu.hidden;
      $('[data-action=files]').setAttribute('aria-expanded',String(!menu.hidden));
      break;
    }
    case 'folder':if(await savor.folder())notify('Could not open the data folder.');break;
    case 'about':about();break;
    case 'merge':await mergeCookbook();break;
    case 'replace':ask('Replace this cookbook?','All current recipes, favorites and shopping items will be replaced by the selected copy.','Replace cookbook','restore',true);break;
    case 'all':case 'favorites':case 'category':case 'list':go(action,id);break;
    case 'rows':case 'grid':layout=action;cards();break;
    case 'clear':query='';$('#query').value='';cards();break;
    case 'favorite':
      if(await commit({...state,recipes:state.recipes.map(a=>a.id===id?{...a,favorite:!a.favorite}:a)})){
        navigation();if(activeId)detail();else cards();
      }break;
    case 'open':scrollYBefore=$('main').scrollTop;activeId=id;checks.clear();detail();$('main').scrollTop=0;break;
    case 'back':browse();$('main').scrollTop=scrollYBefore;break;
    case 'reset':checks.clear();$('.ingredients').outerHTML=ingredients(r);bindChecks();break;
    case 'cook':step=0;cook();keepAwake();break;
    case 'previous':if(step>0)step--;cook();break;
    case 'next':if(step<r.steps.length-1)step++;cook();break;
    case 'exit':document.body.classList.remove('cooking');wake?.release();wake=null;navigation();detail();$('main').scrollTop=0;break;
    case 'print':window.print();break;
    case 'copy':copyText([r.title,r.ingredients.length?'Ingredients\n'+r.ingredients.join('\n'):'',r.steps.length?'Directions\n'+r.steps.map((s,i)=>(i+1)+'. '+s).join('\n'):'',r.notes?'Notes\n'+r.notes:'',r.source?'Source: '+r.source:''].filter(Boolean).join('\n\n'));break;
    case 'delete':ask('Delete recipe?','“'+r.title+'” will be removed from your cookbook.','Delete','confirmDelete',true);break;
    case 'confirmDelete':
      if(await commit({...state,recipes:state.recipes.filter(a=>a.id!==r.id)})){
        closeModal();if(page==='category'&&!cats().includes(category))page='all';
        browse();notify('Recipe deleted');
      }break;
    case 'basket':basket();break;
    case 'toggleAll':{
      const boxes=[...dialog.querySelectorAll('input')],all=boxes.every(b=>b.checked);boxes.forEach(b=>b.checked=!all);break;
    }
    case 'addSelected':{
      const toAdd=[...dialog.querySelectorAll('input:checked')].map(b=>r.ingredients[b.value]);
      if(!toAdd.length)return hint('Select at least one ingredient.');
      const items=toAdd.filter(text=>!state.list.some(i=>i.text===text&&i.from===r.title&&!i.done)).map(text=>({id:crypto.randomUUID(),from:r.title,text,done:false}));
      if(!items.length)return hint('These ingredients are already on your list.');
      if(await commit({...state,list:state.list.concat(items)})){closeModal();navigation();notify(count(items.length,'item')+' added to shopping list')}
      break;
    }
    case 'drop':case 'removeDone':case 'addItem':{
      const list=state.list.filter(i=>action==='removeDone'?!i.done:i.id!==id);
      if(action==='addItem'){
        const text=$('#addItem input').value.trim(); if(!text)return $('#addItem input').focus();
        list.unshift({text,id:crypto.randomUUID(),done:false,from:''});
      }
      if(await commit({...state,list})){shopping();if(action==='addItem')$('#addItem input').focus()}break;
    }
    case 'copyList':copyText(state.list.map(i=>(i.done?'☑ ':'☐ ')+i.text).join('\n'));break;
    case 'new':editModal();break;
    case 'edit':editModal(r);break;
    case 'save':await saveRecipe(id);break;
    case 'paste':pasteModal();break;
    case 'parse':{
      pasted=$('#raw').value;
      const result=parseRecipe(pasted);
      if(!result.ingredients.length&&!result.steps.length&&!result.title)return hint('Paste the recipe text, including the ingredients or steps.');
      editModal(result,true);break;
    }
    case 'returnPaste':$('#hint').innerHTML='Going back will discard edits to the fields. '+button('original','','Go back','plain danger')+button('continue','','Keep editing','plain');break;
    case 'original':pasteModal();break;
    case 'choose':$('#photoFile').click();break;
    case 'removePhoto':draftPhoto='';updatePreview();dirty=true;break;
    case 'cancel':cancelModal();break;
    case 'continue':$('#hint').textContent='';break;
    case 'discard':closeModal();break;

    case 'export':await exportData();break;
    case 'startImport':case 'import':case 'recover':await importCookbook(action==='recover');break;
    case 'restore':if(restored&&await commit(restored)){closeModal();go('all');notify('Cookbook restored')}break;
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  if(b?.dataset.action!=='files')dismissFiles();
  if(b)act(b.dataset.action,b.dataset.id);
});
document.addEventListener('keydown',e=>{
  if(dialog.open||!state)return;
  if(e.key==='Escape'&&$('#files')&&!$('#files').hidden)return dismissFiles();
  if(e.target.matches('input,textarea,select'))return;
  if(document.body.classList.contains('cooking')){
    if(e.key==='ArrowRight')act('next');
    if(e.key==='ArrowLeft')act('previous');
    if(e.key==='Escape')act('exit');
  }else if(e.key==='Escape'&&activeId)act('back');
  else if(e.key==='/'&&$('#query')){e.preventDefault();$('#query').focus()}
});
(async function start(){
  try {
    const text=await savor.read();
    const data=text==null?{version:1,recipes:[],list:[]}:JSON.parse(text);
    if(!valid(data))throw Error('Unrecognized cookbook');
    state=data;
    if(text==null)await commit(data);
    go('all');
  } catch(error) {
    console.error(error);
    view.innerHTML=empty('circle-alert','Could not open your cookbook','Your data has not been overwritten. Check storage permissions and the cookbook file, then reopen Savor.',window.savor?button('folder','folder-open','Show data folder','outline'):'');
  }
})();
