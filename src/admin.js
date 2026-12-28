const workspace=document.getElementById('workspace');
const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined&&text!==null)x.textContent=text;if(cls)x.className=cls;return x;};
async function api(path,method='GET',body){
  const r=await fetch(path,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
  const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');return j;
}
function label(text,control){const l=el('label',text);l.append(control);return l;}
const button=(text,cls)=>{const b=el('button',text,cls);b.type='button';return b;};
function input(type,value=''){const i=el('input');i.type=type;i.value=value;return i;}
function select(options,value){const s=el('select');for(const [v,n] of options){const o=el('option',n);o.value=v;s.append(o);}s.value=value;return s;}
const multi=(options,values)=>{const s=el('select');s.multiple=true;s.size=Math.min(5,Math.max(2,options.length));for(const o of options){const x=el('option',o.name);x.value=o.id;x.selected=values.includes(o.id);s.append(x);}return s;};
const picked=s=>Array.from(s.selectedOptions,x=>x.value);
function passwordPanel(toggle,secure){
  const form=el('form',null,'panel password-panel');
  form.id='change-password';form.hidden=true;
  toggle.setAttribute('aria-controls',form.id);
  toggle.setAttribute('aria-expanded','false');
  const current=input('password'),next=input('password'),confirm=input('password');
  current.autocomplete='current-password';
  for(const field of [next,confirm]){
    field.autocomplete='new-password';field.minLength=12;field.maxLength=256;
  }
  for(const field of [current,next,confirm])field.required=true;
  const submit=el('button','Update password','primary'),cancel=button('Cancel','secondary');
  submit.type='submit';
  const status=el('p','','status');status.setAttribute('role','status');
  form.append(el('h2','Change admin password'),
    el('p','Use 12 to 256 characters. All admins will be signed out. Save any frame edits first.','muted'));
  if(!secure&&location.protocol!=='https:'&&!['localhost','127.0.0.1','[::1]'].includes(location.hostname))
    form.append(el('p','This connection is unencrypted. Use HTTPS to protect your passwords.','muted'));
  form.append(label('Current password',current),label('New password',next),
    label('Confirm new password',confirm),submit,cancel,status);
  function show(open){
    form.reset();status.textContent='';form.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    (open?current:toggle).focus();
  }
  toggle.onclick=()=>show(form.hidden);
  cancel.onclick=()=>show(false);
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    if(next.value!==confirm.value){status.textContent='New passwords do not match';confirm.focus();return;}
    submit.disabled=toggle.disabled=cancel.disabled=true;
    status.textContent='Saving…';
    try{
      await api('/api/manage/password','POST',{
        currentPassword:current.value,newPassword:next.value,confirmPassword:confirm.value
      });
      form.reset();
      await login('Password changed. Sign in with your new password.');
    }catch(err){
      current.value='';status.textContent=err.message;current.focus();
    }finally{submit.disabled=toggle.disabled=cancel.disabled=false;}
  });
  return form;
}
async function login(message=''){
  workspace.replaceChildren();const form=el('form',null,'panel login'),pass=input('password');pass.required=true;pass.autocomplete='current-password';const submit=el('button','Unlock settings');submit.type='submit';const status=el('p','','status');status.setAttribute('role','status');status.textContent=message;form.append(el('h2','Admin sign-in'),label('Password',pass),submit,status);workspace.append(form);form.addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/login','POST',{password:pass.value});pass.value='';await load();}catch(err){status.textContent=err.message;}});pass.focus();
}
async function load(){
  const session=await api('/api/session');if(session.locked){workspace.textContent='Live configuration is locked. Restore FRAME_ADMIN_PASSWORD and restart on the private server.';return;}if(!session.authenticated)return login();
  const [state,frames,demo]=await Promise.all([api('/api/manage/connection'),api('/api/manage/frames'),api('/api/manage/catalog?source=demo')]);
  const header=el('section',null,'toolbar'), count=el('p',frames.length+' configured frames','muted'),add=button('+ New frame','primary');
  header.append(count,add);
  let passwordForm;
  if(session.requiresLogin){
    const toggle=button('Change password','secondary');
    passwordForm=passwordPanel(toggle,session.secure);
    header.append(toggle);
    const logout=button('Sign out','secondary');logout.onclick=async()=>{await api('/api/logout','POST',{});await load();};header.append(logout);}
  const connection=el('section',null,'panel connection');
  const badge=el('span',state.connected?'Connected • '+state.version:'Not connected','badge '+(state.connected?'success':''));
  connection.append(el('h2','Immich connection'),badge,el('p',session.liveConnectionEnabled?'Connect a self-hosted Immich server with a read-only API key. The key is kept on the server.':'Synthetic mode. Configure FRAME_ADMIN_PASSWORD in the private server environment before enabling a live connection.','muted'));
  if(session.liveConnectionEnabled){
    const form=el('form',null,'connection-form'),url=input('url',state.origin||''),key=input('password');url.placeholder='https://immich.example.internal';url.required=true;key.required=true;key.autocomplete='off';key.placeholder='Read-only API key';const save=el('button','Test & save connection','primary');save.type='submit';const status=el('p','','status');status.setAttribute('role','status');
    form.append(label('Final server URL',url),label('API key (never displayed after saving)',key),save,status);
    form.addEventListener('submit',async e=>{
      e.preventDefault();if(state.connected&&!window.confirm('Replace this connection? Existing Immich source selections will be cleared to avoid using photos from the wrong server.'))return;
      save.disabled=true;status.textContent='Verifying version and source catalog…';
      try{const r=await api('/api/manage/connection','POST',{url:url.value,key:key.value});key.value='';status.textContent='Connected: '+r.albumCount+' albums and '+r.peopleCount+' named people';await load();}
      catch(err){status.textContent=err.message;}finally{key.value='';save.disabled=false;}
    });connection.append(form);
  }
  if(!session.liveConnectionEnabled){
    const form=el('div',null,'connection-form'),url=input('url'),key=input('password');url.placeholder='https://immich.example.internal';key.placeholder='Read-only API key';url.disabled=true;key.disabled=true;
    const locked=button('Test & save connection','primary');locked.disabled=true;
    form.append(label('Final server URL',url),label('API key',key),locked);connection.append(form);
  }
  let liveCatalog;const catalog=async source=>source==='demo'?demo:(liveCatalog??=(api('/api/manage/catalog?source=immich')));
  const grid=el('section',null,'profiles');workspace.replaceChildren(header,connection,grid);
  if(passwordForm)header.after(passwordForm);
  let creating=false;
  add.onclick=async()=>{if(creating)return;creating=true;add.disabled=true;const card=await makeCard({name:'',fit:'contain',interval:15,enabled:true,source:'demo',albums:[],people:[],allPeople:false},true,catalog,state,session.displayOrigin);grid.prepend(card);card.querySelector('input').focus();const cancel=button('Cancel','secondary');cancel.onclick=()=>{card.remove();creating=false;add.disabled=false;};card.append(cancel);};
  for(const frame of frames)grid.append(await makeCard(frame,false,catalog,state,session.displayOrigin));
}
async function makeCard(frame,isNew,catalog,state,displayOrigin){
  const card=el('article',null,'card'),title=el('h2',isNew?'Create frame':frame.name),badge=el('span',isNew?'New':frame.enabled?'Enabled':'Disabled','badge '+(frame.enabled?'success':''));
  const top=el('div',null,'card-heading');top.append(title,badge);card.append(top);
  const preview=el('div','No matching images','preview');
  const previewText=el('p','Saved display preview','muted small');card.append(preview,previewText);
  if(!isNew&&frame.enabled){
    try{const token=frame.displayPath.slice('/display/'.length);const d=await api('/api/display/'+token);if(d.images.length){preview.textContent='';preview.style.backgroundImage='url("'+d.images[0]+'")';preview.style.backgroundSize=frame.fit;
      if(d.display?.clock){const clock=el('span',new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit',hour12:d.display.clockFormat!=='24h'}),'preview-clock');preview.append(clock);}
      if(d.display&&(d.display.date||d.display.people||d.display.location||d.display.caption)){api('/api/photo-info/'+d.images[0].slice('/media/'.length)).then(m=>{const parts=[m.date,m.people?.join(', '),m.location,m.caption].filter(Boolean);if(parts.length)preview.append(el('span',parts.join(' | '),'preview-overlay'));}).catch(()=>{});}
      }}
    catch{preview.textContent='Source unavailable';}
  }else preview.textContent=isNew?'Save to preview':'Frame disabled';
  const appearance=frame.display||{clock:true,date:false,people:false,location:false,caption:false,transition:'fade',duration:800,backdrop:'blur',clockFormat:'12h',overlaySize:'medium'};
  const appearanceFields=el('fieldset'),appearanceGrid=el('div',null,'appearance-options');
  appearanceFields.append(el('legend','Display appearance'),el('p','Choose what appears on this frame. Photo date, names, locations and captions are off until you enable them.','muted small'),appearanceGrid);
  const switches={};
  for(const [id,text] of [['clock','Clock and current date'],['date','Photo capture date'],['people','Recognized people'],['location','Photo city, region and country'],['caption','Photo description']]){
    const c=input('checkbox');c.checked=appearance[id];switches[id]=c;const l=el('label',null,'check-option');l.append(c,document.createTextNode(text));appearanceGrid.append(l);
  }
  const transition=select([['fade','Crossfade'],['slide','Slide'],['cut','Instant cut']],appearance.transition);
  const duration=input('number',String(appearance.duration));duration.min='200';duration.max='2500';duration.step='100';duration.required=true;
  const backdrop=select([['blur','Blurred photo backdrop'],['solid','Black backdrop']],appearance.backdrop);
  const clockFormat=select([['12h','12-hour'],['24h','24-hour']],appearance.clockFormat);
  const overlaySize=select([['small','Small'],['medium','Medium'],['large','Large']],appearance.overlaySize);
  appearanceFields.append(label('Transition',transition),label('Transition duration (ms)',duration),label('Fit backdrop',backdrop),label('Clock format',clockFormat),label('Overlay text size',overlaySize));
  const form=el('form'),name=input('text',frame.name);name.required=true;name.maxLength=80;name.placeholder='e.g. Living room';
  const fit=select([['contain','Fit entire image'],['cover','Fill screen']],frame.fit);
  const interval=input('number',String(frame.interval));interval.min='2';interval.max='300';interval.required=true;
  const source=select([['demo','Synthetic sample library'],['immich','Immich library']],frame.source);
  source.querySelector('option[value="immich"]').disabled=!state.connected;
  const enabled=input('checkbox');enabled.checked=frame.enabled;
  const all=input('checkbox');all.checked=frame.allPeople;
  const sources=el('fieldset'),legend=el('legend','Photo sources'),sourceHelp=el('p','Select any album or named person. All selected people must match if that option is enabled. No selection means no photos.','muted small');
  sources.append(legend,sourceHelp);
  const holder=el('div');sources.append(holder,label('Require all selected people',all));
  let albums,people;
  const save=el('button',isNew?'Create frame':'Save changes','primary');save.type='submit';
  const status=el('p','','status');status.setAttribute('role','status');
  const controls=el('div',null,'actions');controls.append(save);
  async function refreshSources(values){
    save.disabled=true;holder.replaceChildren(el('p','Loading sources…'));
    try{
      const c=await catalog(source.value);
      albums=multi(c.albums,values.albums);people=multi(c.people,values.people);
      holder.replaceChildren(label('Albums',albums),label('People',people));save.disabled=false;
    }catch(err){holder.replaceChildren(el('p',err.message,'status'));save.disabled=true;}
  }
  form.append(label('Frame name',name),label('Image fit',fit),label('Seconds per image',interval),label('Library',source),sources,appearanceFields,label('Frame enabled',enabled),controls,status);
  card.append(form);await refreshSources(frame);
  source.onchange=()=>{all.checked=false;refreshSources({albums:[],people:[]});};
  fit.onchange=()=>{preview.style.backgroundSize=fit.value;previewText.textContent='Fit preview • save to apply';};
  form.addEventListener('submit',async e=>{
    e.preventDefault();save.disabled=true;
    const payload={name:name.value,fit:fit.value,interval:Number(interval.value),enabled:enabled.checked,source:source.value,albums:picked(albums),people:picked(people),allPeople:all.checked,revision:frame.revision,display:{...Object.fromEntries(Object.entries(switches).map(([id,c])=>[id,c.checked])),transition:transition.value,duration:Number(duration.value),backdrop:backdrop.value,clockFormat:clockFormat.value,overlaySize:overlaySize.value}};
    try{await api(isNew?'/api/manage/frames':'/api/manage/frames/'+frame.id,isNew?'POST':'PUT',payload);await load();}
    catch(err){status.textContent=err.message;save.disabled=false;}
  });
  if(!isNew){
    const share=el('div',null,'share'),url=input('url',(displayOrigin||location.origin)+frame.displayPath);url.readOnly=true;
    const copy=button('Copy URL','secondary');copy.onclick=async()=>{try{await navigator.clipboard.writeText(url.value);copy.textContent='Copied';}catch{url.select();copy.textContent='Select and copy';}};
    const link=el('a','Open display','link');link.href=(displayOrigin||location.origin)+frame.displayPath;link.target='_blank';link.rel='noopener';
    const rotate=button('Regenerate URL','secondary');rotate.onclick=async()=>{if(!window.confirm('This invalidates the old frame URL immediately. Continue?'))return;try{await api('/api/manage/frames/'+frame.id+'/rotate','POST',{revision:frame.revision});await load();}catch(err){status.textContent=err.message;}};
    share.append(label('Unique display URL',url),copy,link,rotate);card.append(share);
  }
  return card;
}
load().catch(err=>{workspace.textContent=err.message;});
