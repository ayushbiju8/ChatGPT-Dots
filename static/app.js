'use strict';
const $ = (id) => document.getElementById(id);
const names = {gemini:'Google Gemini',nvidia:'NVIDIA NIM',groq:'Groq',openrouter:'OpenRouter',ollama:'Ollama (local)',demo:'Demo (testing only)'};
let current = null, lastList = '', lastProfiles = '', toastTimer, installPrompt;
const make = (tag, text='', classes='') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (classes) e.className = classes;
  return e;
};
const format = (seconds) => new Date(seconds * 1000).toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
function announce(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
}
async function api(path, payload) {
  const opts = payload === undefined ? {} : {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)};
  const response = await fetch('/api/'+path, {...opts,cache:'no-store',signal:AbortSignal.timeout(9000)});
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'), {status:response.status});
  return data;
}
function setPaired(on) {
  $('pair').hidden = on;
  $('workspace').hidden = !on;
  if (!on) {
    current = null;
    lastList = lastProfiles = '';
    for (const id of ['chat-feed','tasks-feed','profiles','provider']) $(id).replaceChildren();
    for (const id of ['code','key','message','task-text','notes','model','due']) $(id).value = '';
    $('status').textContent = 'Your personal assistant';
  }
}
function renderEntries(entries) {
  const chat = $('chat-feed'), tasks = $('tasks-feed');
  if (!entries.some(v => v.kind==='chat')) {
    const intro = make('div','','intro');
    intro.append(make('h2','What’s on your mind?'),make('p','Start a conversation here, or use Activity to queue work and reminders.'));
    chat.replaceChildren(intro);
  } else chat.replaceChildren();
  tasks.replaceChildren();
  for (const item of entries) {
    if (item.kind === 'chat') {
      const prompt = make('div',item.prompt,'bubble mine');
      chat.append(prompt);
      const answer = make('div','','bubble');
      const label = item.state === 'complete' ? (names[item.provider] || 'Gideon') : item.state;
      answer.append(make('span',label,'meta'), document.createTextNode(item.answer || (item.state==='queued'?'Waiting on the laptop…':'Thinking…')));
      chat.append(answer);
      continue;
    }
    const card = make('article','','card');
    card.append(make('span',item.kind+' · '+item.state,'tag'),make('h2',item.prompt),make('small',format(item.kind==='reminder'?item.due:item.created),'meta'));
    if (item.answer) card.append(make('p',item.answer,'task-result'));
    if (item.state === 'queued') {
      const button=make('button','Cancel','quiet');
      button.onclick = () => api('cancel',{id:item.id}).then(refresh).catch(e=>announce(e.message));
      card.append(button);
    }
    tasks.prepend(card);
  }
  if (!tasks.children.length) tasks.append(make('p','No tasks yet.'));
}
function setProviderFields() {
  if (!current) return;
  const id = $('provider').value;
  const existing = current.profiles.find(x => x.id === id);
  $('model').value = existing?.model || current.defaults[id] || '';
  $('priority').value = existing?.priority || (current.profiles.length + 1);
  $('key').value = '';
}
function renderProfiles(data) {
  if (!$('provider').options.length) {
    for (const provider of Object.keys(data.defaults)) {
      const option = make('option',names[provider] || provider);
      option.value = provider; $('provider').append(option);
    }
    setProviderFields();
  }
  $('profiles').replaceChildren();
  for (const p of data.profiles) {
    const row = make('div','','row');
    row.append(make('span',p.priority+'. '+names[p.id]+' · '+p.model));
    const remove = make('button','Remove','quiet');
    remove.onclick=()=>api('providers',{id:p.id,remove:true}).then(refresh).then(setProviderFields).catch(e=>announce(e.message));
    row.append(remove); $('profiles').append(row);
  }
}
let refreshing = false;
async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const data = await api('state');
    const initial = !current;
    current = data;
    setPaired(true);
    $('status').textContent='Laptop connected';
    const list = JSON.stringify(data.entries), cfg = JSON.stringify(data.profiles);
    if (list!==lastList) { renderEntries(data.entries); lastList=list; }
    if (initial || cfg!==lastProfiles) { renderProfiles(data); lastProfiles=cfg; }
    if (initial) $('notes').value = data.notes;
  } catch (e) {
    if (e.status===401) setPaired(false);
    else $('status').textContent='Laptop unreachable · retrying';
  } finally { refreshing = false; }
}
function submit(id, handler) {
  const form=$(id);
  form.addEventListener('submit',async (event)=>{
    event.preventDefault();
    const button=form.querySelector('button');
    button.disabled=true;
    try { await handler(); } catch(e) { announce(e.message); }
    finally { button.disabled=false; }
  });
}
submit('login',async()=>{await api('login',{code:$('code').value.trim()});$('code').value='';await refresh();});
submit('send',async()=>{await api('entries',{kind:'chat',prompt:$('message').value});$('message').value='';await refresh();$('send').scrollIntoView({block:'end'});});
submit('task-form',async()=>{
  const kind=$('kind').value;
  const due=kind==='reminder'?Math.floor(new Date($('due').value).getTime()/1000):null;
  await api('entries',{kind,prompt:$('task-text').value,due});
  $('task-text').value='';await refresh();announce('Queued on your laptop.');
});
submit('provider-form',async()=>{
  await api('providers',{id:$('provider').value,model:$('model').value.trim(),key:$('key').value.trim(),priority:Number($('priority').value)});
  $('key').value=''; await refresh();announce('Provider saved.');
});
submit('notes-form',async()=>{await api('notes',{text:$('notes').value});announce('Context saved.');});
$('kind').onchange=()=>{const on=$('kind').value==='reminder';$('due-field').hidden=!on;$('due').required=on;};
$('provider').onchange=setProviderFields;
$('logout').onclick=()=>api('logout',{}).then(()=>setPaired(false)).catch(e=>announce(e.message));
document.querySelectorAll('[data-panel]').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('[data-panel]').forEach(btn=>{
    const active=btn===b;$(btn.dataset.panel).hidden=!active;btn.setAttribute('aria-pressed',String(active));
  });
}));
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').onclick=async()=>{ if(installPrompt){await installPrompt.prompt();installPrompt=null;$('install').hidden=true;} };
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
document.addEventListener('visibilitychange',()=>{if(!document.hidden) refresh();});
setInterval(()=>{if(!document.hidden) refresh();},2500);
refresh();
