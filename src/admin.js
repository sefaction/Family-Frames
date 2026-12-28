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
      form.closest('dialog')?.close();
      await login('Password changed. Sign in with your new password.');
    }catch(err){
      current.value='';status.textContent=err.message;current.focus();
    }finally{submit.disabled=toggle.disabled=cancel.disabled=false;}
  });
  return form;
}
async function login(message=''){
  workspace.replaceChildren();const form=el('form',null,'panel login'),pass=input('password');pass.required=true;pass.autocomplete='current-password';const submit=el('button','Unlock settings');submit.type='submit';const status=el('p','','status');status.setAttribute('role','status');status.textContent=message;form.append(el('h2','Admin sign-in'),label('Password',pass),submit,status);workspace.append(brand(),form);form.addEventListener('submit',async e=>{e.preventDefault();try{await api('/api/login','POST',{password:pass.value});pass.value='';await load();}catch(err){status.textContent=err.message;}});pass.focus();
}

function brand(){
  const title=el('div','Family Frames','brand');
  title.prepend(el('span',null,'mark'));
  return title;
}
function action(text,fn,cls='secondary'){
  const b=button(text,cls);
  b.onclick=fn;
  return b;
}
function panel(title){
  const dialog=el('dialog',null,'panel');
  dialog.setAttribute('aria-label',title);
  const bar=el('div',null,'bar');
  bar.append(el('h2',title),action('Close',()=>dialog.close(),'plain'));
  dialog.append(bar);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
function settings(session,state){
  const dialog=panel('Settings');
  const connection=el('section',null,'connection');
  connection.append(el('h3','Immich connection'));
  dialog.append(connection);
  if(!session.liveConnectionEnabled){
    connection.append(el('p','Sample mode. Configure a private admin password on the server to connect to Immich.'));
    return;
  }
  connection.append(el('p',state.connected?'Configured with Immich '+state.version+'. Replacing the connection clears saved Immich photo selections.':'Use a read-only API key. It stays on your server.'));
  const form=el('form'),url=input('url',state.origin||''),key=input('password');
  url.required=key.required=true;
  key.autocomplete='off';
  const submit=el('button','Test & save connection','primary'),status=el('p','','status');
  status.setAttribute('role','status');
  form.append(label('Server URL',url),label('Read-only API key',key),submit,status);
  form.onsubmit=async e=>{
    e.preventDefault();
    if(state.connected&&!confirm('Replace the connection and clear Immich selections on every frame?'))return;
    submit.disabled=true;
    status.textContent='Checking the library…';
    try{
      const result=await api('/api/manage/connection','POST',{url:url.value,key:key.value});
      dialog.close();
      await load('Connected to Immich. '+result.albumCount+' albums and '+result.peopleCount+' named people.');
    }catch(err){status.textContent=err.message;}
    finally{key.value='';submit.disabled=false;}
  };
  connection.append(form);
  const toggle=button('Change password','secondary');
  dialog.append(el('h3','Account'),toggle,passwordPanel(toggle,session.secure));
}
function playerPanel(frame){
  const dialog=panel('Player controls'),note=el('p'),state=el('p'),notice=el('p','','status');
  const photo=el('img',null,'now-photo'),buttons=el('div',null,'actions'),controls=el('div',null,'actions');
  const base='/api/manage/frames/'+frame.id;
  let busy=false,last=null,timer;
  photo.hidden=true;photo.alt='Reported photo';
  photo.onerror=()=>{photo.hidden=true;note.textContent='Reported photo unavailable';};
  for(const name of ['Previous','Pause','Resume','Next'])buttons.append(action(name,()=>refresh(name.toLowerCase())));
  const wake=action('Wake for 30 minutes',()=>refresh('wake'));
  const resume=action('Follow schedule',()=>refresh('schedule'));
  const release=action('Release pin',()=>refresh('release'));
  const dismiss=action('Dismiss message',()=>refresh('dismiss'));
  const send=action('Send a note',()=>{
    const modal=panel('Temporary message'),field=input('text'),preview=el('p','','message-preview');
    const minutes=select([['1','1 minute'],['5','5 minutes'],['15','15 minutes'],['30','30 minutes']],'5');
    field.maxLength=120;
    const confirm=action('Confirm and send',async()=>{
      if(!field.value.trim())return;
      confirm.disabled=true;
      try{
        await api(base+'/control','POST',{action:'message',revision:frame.revision,text:field.value,minutes:Number(minutes.value),confirm:true});
        modal.close();await refresh();
      }catch(err){preview.textContent=err.message;confirm.disabled=false;}
    },'primary');
    confirm.hidden=true;
    field.oninput=()=>{confirm.hidden=true;preview.textContent='';};
    modal.append(label('Message for '+frame.name,field),label('Show for',minutes),action('Preview message',()=>{
      preview.textContent=field.value.trim();confirm.hidden=!preview.textContent;
    }),preview,confirm);
  });
  controls.append(wake,resume,release,send,dismiss);
  dialog.append(el('h3',frame.name),state,photo,note,buttons,controls,notice);
  async function refresh(action){
    if(busy||!dialog.open)return;
    busy=true;clearTimeout(timer);
    try{
      const r=await api(base+'/control',action?'POST':'GET',action?{action,minutes:30,revision:frame.revision}:undefined);
      if(!dialog.open)return;
      state.textContent=r.status+(r.lastSeen?' · Last seen '+new Date(r.lastSeen).toLocaleTimeString():'');
      if(r.current){
        if(last!==r.current.seq){last=r.current.seq;photo.hidden=false;photo.src=base+'/history/'+last;}
        note.textContent=photo.hidden?'Photo unavailable':'Reported at '+new Date(r.current.shownAt).toLocaleTimeString();
      }else{
        last=null;photo.hidden=true;
        note.textContent=r.clients>1?'Several displays are using this link. Use a different frame for each player.':'No current photo reported.';
      }
      for(const b of buttons.children)b.disabled=r.clients!==1||r.status==='Sleeping'||r.sleeping||Boolean(r.pin)||r.command?.status==='pending';
      dismiss.hidden=!r.message;
      release.hidden=!r.pin;resume.hidden=!r.wake;wake.hidden=!r.sleeping;
      notice.textContent=[r.message&&'Message until '+new Date(r.message).toLocaleTimeString(),r.command&&r.command.action+' · '+r.command.status,
        r.pin&&'Pinned until '+new Date(r.pin).toLocaleTimeString(),
        r.wake&&'Awake until '+new Date(r.wake).toLocaleTimeString()].filter(Boolean).join(' · ');
    }catch(err){notice.textContent=err.message;photo.hidden=true;state.textContent='Status unavailable';last=null;}
    finally{busy=false;if(dialog.open)timer=setTimeout(()=>refresh(),3500);}
  }
  dialog.addEventListener('close',()=>clearTimeout(timer));refresh();
}

async function recentPhotos(frame,hidden=false){
  const dialog=panel(hidden?'Hidden photos':'Recently shown');
  dialog.classList.add('history');
  const note=el('p','Loading recent photos…');
  note.setAttribute('role','status');
  dialog.append(el('h3',frame.name),note);
  const root='/api/manage/frames/'+frame.id,base=root+(hidden?'/hidden':'/history');
  const tools=el('div',null,'actions');
  const switchList=action(hidden?'Recent photos':'Hidden photos',()=>{
    dialog.close();recentPhotos(frame,!hidden);
  },'plain');
  const change=action(hidden?'Restore photo':'Hide on this frame',async()=>{
    if(busy||!selected)return;
    await apply(hidden?'restore':'hide',selected);
  });
  const focus=action('Set focus',()=>{
    if(!selected||busy)return;
    const modal=panel('Photo focus'),image=el('img',null,'focus-image'),message=el('p','Tap the subject, then save. Turn on Smart fit in Look to use this point.');
    image.src=base+'/'+selected;image.alt='Photo to focus';
    let point=[50,50];
    const x=input('range','50'),y=input('range','50');
    function update(){
      point=[Number(x.value),Number(y.value)];
      message.textContent='Focus at '+point.join('%, ')+'%. Enable Smart fit in Look.';
    }
    image.onclick=e=>{
      const rect=image.getBoundingClientRect();
      x.value=Math.round(100*(e.clientX-rect.left)/rect.width);
      y.value=Math.round(100*(e.clientY-rect.top)/rect.height);update();
    };
    x.oninput=y.oninput=update;
    async function set(point){
      if(busy)return;busy=true;
      try{
        await api(root+'/focus','POST',{seq:selected,revision:frame.revision,point});
        await load('Focus updated. Enable Smart fit in Look.');
      }catch(err){message.textContent=err.message;}finally{busy=false;}
    }
    modal.append(image,message,label('Across',x),label('Down',y),action('Save focus',()=>set(point)),action('Reset',()=>set(null),'plain'));
  },'plain');
  const pin=action('Pin photo',()=>{
    if(busy||!selected)return;
    const modal=panel('Pin photo'),minutes=select([['5','5 minutes'],['15','15 minutes'],['30','30 minutes'],['60','1 hour'],['120','2 hours']],'15');
    const note=el('p','Quiet hours still apply. Release early from Player.');
    modal.append(label('Show for',minutes),note,action('Pin to frame',async()=>{
      if(busy)return;
      busy=true;
      try{
        await api(root+'/control','POST',{revision:frame.revision,action:'pin',seq:selected,minutes:Number(minutes.value)});
        modal.close();dialog.close();playerPanel(frame);
      }catch(err){note.textContent=err.message;}finally{busy=false;}
    }));
  });
  pin.hidden=true;if(!hidden)tools.append(pin);
  focus.hidden=true;
  if(!hidden)tools.append(focus);
  let selected=null,busy=false;
  change.hidden=true;
  tools.append(switchList,change);dialog.append(tools);
  async function apply(method,seq){
    busy=true;change.disabled=switchList.disabled=true;
    try{
      const result=await api(root+'/'+method,'POST',{seq,revision:frame.revision});
      frame={...frame,revision:result.revision};
      await load('',null,false,dialog);
      if(!dialog.open)return;
      dialog.querySelector('.recent-grid')?.remove();
      change.hidden=focus.hidden=pin.hidden=true;
      note.textContent=method==='hide'?'Hidden on this frame. Originals are unchanged.':'Photo restored to the eligible pool.';
      if(method==='hide'){
        const undo=action('Undo',()=>{if(!busy)apply('restore',result.seq);});
        tools.append(undo);
      }else{dialog.close();recentPhotos(frame,hidden);}
    }catch(err){note.textContent=err.message;}
    finally{busy=false;change.disabled=switchList.disabled=false;}
  }
  try{
    const rows=await api(base);
    if(!dialog.open)return;
    if(!rows.length){
      note.textContent=hidden?'No photos hidden on this frame.':'No photos reported yet. Open or refresh the display to start recording.';
      return;
    }
    note.textContent=hidden?'Select a hidden item to restore it.':'Last '+rows.length+' distinct photos reported by this frame. Select a photo for a larger view.';
    const grid=el('div',null,'recent-grid');
    dialog.append(grid);
    for(const row of rows){
      const when=hidden?'Hidden photo '+row.seq:new Date(row.shownAt).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
      const tile=button('','recent-photo'),photo=el('img');
      photo.alt='';photo.loading='lazy';
      photo.onerror=()=>{
        tile.disabled=!hidden;
        photo.replaceWith(el('span','Unavailable'));
      };
      photo.src=base+'/'+row.seq;
      tile.append(photo,el('span',when));
      tile.onclick=()=>{
        const expanded=tile.getAttribute('aria-expanded')==='true';
        selected=expanded?null:row.seq;
        change.hidden=focus.hidden=pin.hidden=expanded;
        for(const other of grid.children){
          other.hidden=!expanded&&other!==tile;
          other.setAttribute('aria-expanded',String(!expanded&&other===tile));
        }
        note.textContent=expanded?'Select a photo for a larger view.':'Select again to return to recent photos.';
        dialog.scrollTop=0;
      };
      grid.append(tile);
    }
  }catch(err){note.textContent=err.message;}
}

function pairing(frame,origin,created=false){
  const dialog=panel(created?'3 of 3 · Pair your frame':'Pairing');
  const url=input('url',(origin||location.origin)+frame.displayPath);
  url.readOnly=true;
  const actions=el('div',null,'actions'),status=el('p','','status');
  status.setAttribute('role','status');
  const copy=action('Copy URL',async()=>{
    try{await navigator.clipboard.writeText(url.value);status.textContent='Copied.';}
    catch{url.select();status.textContent='Copy the selected URL.';}
  },'primary');
  const link=el('a','Open display','secondary');
  link.href=url.value;link.target='_blank';link.rel='noopener noreferrer';
  actions.append(copy);
  if(frame.enabled)actions.append(link);
  const rotate=action('Regenerate URL',async()=>{
    if(!confirm('Immediately revoke the old link? You will need to pair this frame again.'))return;
    rotate.disabled=true;
    try{
      const saved=await api('/api/manage/frames/'+frame.id+'/rotate','POST',{revision:frame.revision});
      dialog.close();
      await load('Private link replaced.',saved.id);
    }catch(err){status.textContent=err.message;rotate.disabled=false;}
  },'danger');
  dialog.append(el('h3',frame.name),el('p',frame.enabled?'Enter this link in the frame browser. Anyone with it can view this frame’s photos, messages and enabled widgets. Keep it private.':'Enable this frame before opening its private link.'),label('Private display URL',url),actions,status,rotate);
}

// Always use the saved display authorization. A dashboard visit is not device activity.
function preview(frame,drafting=false){
  const box=el('div',null,'preview'),note=el('span','Saved preview','note');
  const image=el('img'),clock=el('span',null,'clock'),details=el('span',null,'details');
  const empty=el('div',null,'empty');
  const next=button('Next photo','plain');
  let images=[],index=0,info={},generation=0;
  const ribbon=el('div',null,'ribbon');
  let look=frame.display,fit=frame.fit,style=frame.preferences||{},config={},started=0,companion=null;
  function neutral(message){
    empty.replaceChildren(el('span',null,'mark'),el('strong',message));
    box.replaceChildren(empty);
    note.textContent=message==='No matching photos'?'0 photos':'Preview unavailable';
    next.hidden=true;
  }
  function paint(display,size,draft){
    if(draft)style=draft;
    look=display;fit=size;
    image.style.objectFit=fit;
    box.dataset.backdrop=fit==='contain'?look.backdrop:'solid';
    box.dataset.size=look.overlaySize;
    clock.replaceChildren();
    if(look.clock){
      const now=new Date();
      clock.append(el('small',now.toLocaleDateString([],{weekday:'short',month:'short',day:'numeric'})),
        now.toLocaleTimeString([],{hour:'numeric',minute:'2-digit',hour12:look.clockFormat!=='24h'}));
    }
    const ages=look.age&&info.ages||[];
    const labels=look.people&&info.people
      ?info.people.map((name,i)=>ages[i]?name+' · '+ages[i]:name):ages.filter(Boolean);
    details.textContent=[look.date&&info.date,labels.join(' / '),look.location&&info.location,look.caption&&info.caption].filter(Boolean).join(' · ');
    const url=images[index];
    if(!url||!image.naturalWidth)return;
    if(!drafting&&config.season)style=config.style;
    ribbon.className='ribbon'+(style.clockCorner?.[0]==='b'&&style.infoCorner?.[0]==='b'?' top':
      style.clockCorner?.[0]==='t'&&style.infoCorner?.[0]==='t'?' bottom':' message');
    PhotoStyle.overlay(clock,style.clockCorner||'bl',style,image);
    PhotoStyle.overlay(details,style.infoCorner||'br',style,image);
    PhotoStyle.position(image,style,fit,config.layout?.[url.split('/').pop()],frame.interval);
    PhotoStyle.fade(details,style.fadeAfter,started,false);
    const second=PhotoStyle.pair({...config,style},url,box);
    if(companion&&companion.getAttribute('src')!==second){
      companion.remove();companion=null;image.style.width='';image.style.left='';
    }
    if(second&&!companion&&image.naturalHeight>image.naturalWidth){
      const b=el('img');companion=b;b.alt='';
      b.onload=()=>{
        if(companion!==b||b.naturalWidth>=b.naturalHeight)return;
        PhotoStyle.split(image,b);box.append(b);
      };
      b.src=second;
    }else if(companion?.isConnected)PhotoStyle.split(image,companion);
  }
  function show(){
    const id=++generation,url=images[index];
    PhotoStyle.stop(box);
    companion=null;image.style.width='';image.style.left='';
    info={};
    next.hidden=true;
    box.replaceChildren(el('span','Loading photo…'));
    image.alt='';
    image.onerror=()=>neutral('Photo unavailable');
    image.onload=()=>{
      const background=el('canvas');
      background.width=160;background.height=96;
      const scale=Math.max(160/image.naturalWidth,96/image.naturalHeight);
      const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
      background.getContext('2d')?.drawImage(image,(160-w)/2,(96-h)/2,w,h);
      ribbon.textContent=(config.widgets||[]).join(' · ');
      box.replaceChildren(background,image,clock,details,ribbon);started=Date.now();
      paint(look,fit);
      if(drafting&&!companion&&!config.pinned)PhotoStyle.motion(box,config,url,false);
      note.textContent='Saved preview · '+(index+1)+' of '+images.length+(frame.source==='immich'?' sampled':'');
      next.hidden=images.length<2;
    };
    image.src=url;
    if(['date','people','age','location','caption'].some(k=>frame.display[k])){
      api('/api/photo-info/'+url.slice('/media/'.length)).then(data=>{
        if(id===generation){info=data;paint(look,fit);}
      }).catch(()=>{});
    }
  }
  next.hidden=true;
  next.onclick=()=>{index=(index+1)%images.length;show();};
  if(!frame.enabled)neutral('Frame disabled');
  else if(!frame.people.length&&!frame.albums.length)neutral('No matching photos');
  else{
    box.append(el('span','Loading preview…'));
    api('/api'+frame.displayPath+'?smart=1'+(drafting?'&layout=1':'')).then(data=>{
      config=data;images=data.images;
      if(images.length)show();else neutral('No matching photos');
    }).catch(()=>neutral('Source unavailable'));
  }
  return {box,note,next,paint};
}

async function load(message='',pairId=null,created=false,keep=null){
  document.querySelectorAll('dialog[open]').forEach(dialog=>{if(dialog!==keep)dialog.close();});
  try{
    const session=await api('/api/session');
    if(session.locked){workspace.textContent='Configuration locked. Restore the server password setting and restart.';return;}
    if(!session.authenticated){keep?.close();return login();}
    const [state,frames]=await Promise.all([api('/api/manage/connection'),api('/api/manage/frames')]);
    const header=el('header'),tools=el('div',null,'actions');
    tools.append(action('Settings',()=>settings(session,state),'plain'));
    if(session.requiresLogin)tools.append(action('Sign out',async()=>{
      try{await api('/api/logout','POST',{});await load();}
      catch(err){alert(err.message);}
    },'plain'));
    header.append(brand(),tools);
    const bar=el('div',null,'bar intro'),library=el('div',null,'library');
    library.append(el('h1','Your frames'),el('span',state.connected?'Immich configured':session.liveConnectionEnabled?'Immich not connected':'Sample library','connection-state'));
    bar.append(library,action('+ New frame',()=>editor(null,frames,state),'primary'));
    const grid=el('section',null,'gallery');
    workspace.replaceChildren(header,bar);
    if(message){
      const notice=el('p',message,'notice');
      notice.setAttribute('role','status');
      workspace.append(notice);
    }
    workspace.append(grid);
    if(!frames.length)grid.append(el('p','Create a frame to choose your first photos.'));
    for(const frame of frames){
      const card=el('article'),view=preview(frame),top=el('div',null,'bar');
      const title=el('div'),edit=action('Edit',()=>editor(frame,frames,state));
      edit.setAttribute('aria-label','Edit '+frame.name);
      const summary=[frame.source==='demo'?'Sample':'Immich',
        frame.people.length?frame.people.length+(frame.people.length===1?' person':' people'):'',
        frame.albums.length?frame.albums.length+(frame.albums.length===1?' album':' albums'):'',
        frame.interval+' sec'].filter(Boolean);
      title.append(el('h2',frame.name),el('p',summary.join(' · ')));
      top.append(title,edit);
      const bottom=el('div',null,'bar foot');
      const actions=el('div',null,'actions');
      if(frame.enabled)actions.append(action('Player',()=>playerPanel(frame),'plain'));
      if(frame.enabled)actions.append(action('History',()=>recentPhotos(frame),'plain'));
      actions.append(action('Pairing',()=>pairing(frame,session.displayOrigin),'plain'));
      bottom.append(view.note,actions);
      const media=el('div',null,'media');
      media.append(view.box,el('span',frame.enabled?'Enabled':'Disabled','badge'));
      card.append(media,top,bottom);
      grid.append(card);
    }
    window.scrollTo(0,0);
    const paired=frames.find(f=>f.id===pairId);
    if(paired)pairing(paired,session.displayOrigin,created);
  }catch(err){
    workspace.replaceChildren(el('p',err.message),action('Retry',()=>load()));
  }
}

function check(text,checked){
  const field=input('checkbox');
  field.checked=checked;
  const row=el('label',null,'check');
  row.append(field,el('span',text));
  return {field,row};
}

function storyPanel(frame,people){
  const dialog=panel('Photo stories'),results=el('div',null,'story-grid');
  const mode=select([['growing','Growing up'],['same','Same age'],['then','Then and now'],['day','On this day'],['birthday','Birthday today']],'growing');
  const options=people.map(p=>[p.id,p.name]);
  const who=select(options,frame.preferences.birthday||options[0]?.[0]);
  const other=select(options,options[1]?.[0]);
  const from=input('number',12),to=input('number',24);
  for(const field of [from,to]){field.min=0;field.max=1560;}
  const subjects=label('Person',who),compare=el('div');
  compare.append(label('Compare with',other),label('From age (months)',from),label('Through age (months)',to));
  const note=el('p','', 'status');
  note.setAttribute('role','status');
  let ids=[],version=0;
  const run=async action=>{
    const request=++version;
    note.textContent='Checking saved photos…';
    const startable=['then','same','growing'].includes(mode.value);
    try{
      const data=await api('/api/manage/frames/'+frame.id+'/story','POST',{
        action,mode:mode.value,revision:frame.revision,person:who.value,second:other.value,
        from:from.valueAsNumber,to:to.valueAsNumber,ids
      });
      if(!dialog.open||version!==request)return;
      if(action==='dismiss'){dialog.close();await load('Birthday mode dismissed for today.');return;}
      if(action==='cancel'||action==='start'){
        note.textContent=action==='start'?'Playing once, then returning to normal rotation.':'Story stopped. Normal rotation will resume.';
        start.hidden=true;return;
      }
      ids=data.ids;results.replaceChildren();
      note.textContent=ids.length?ids.length+' matching photos.':'No suitable photos in the saved sample.';
      for(const id of ids){
        const image=el('img');
        image.alt='Story preview';image.src='/media/'+frame.displayPath.split('/').pop()+'/'+id;
        image.onerror=()=>{if(version===request){start.hidden=true;note.textContent='A photo is unavailable. Preview again.';}};
        results.append(image);
      }
      start.hidden=!startable||!ids.length;
    }catch(err){if(version===request){start.hidden=true;note.textContent=err.message;}}
  };
  const start=action('Play once',()=>run('start'),'primary');
  const controls=el('div',null,'actions');
  controls.append(action('Preview story',()=>run('preview')),start,action('Stop story',()=>run('cancel'),'plain'));
  if(frame.preferences.birthday)controls.append(action('Dismiss birthday today',()=>run('dismiss'),'plain'));
  function reset(){
    version++;ids=[];results.replaceChildren();start.hidden=true;note.textContent='';
    compare.hidden=mode.value!=='same';subjects.hidden=mode.value==='day';
    start.textContent=mode.value==='then'?'Pin pair for one pass':'Play once';
  }
  dialog.append(el('p','Uses the saved frame selection. Both photos play in sequence. Name and age labels follow Look settings.'),label('Story',mode),subjects,compare,controls,note,results);
  dialog.addEventListener('input',reset);reset();
}

function photoFields(frame,state,changed){
  const section=el('section'),source=select([['demo','Sample library'],['immich','Immich']],frame.source);
  source.options[1].disabled=!state.connected;
  const search=input('search'),lists=el('div',null,'lists'),summary=el('p',null,'summary');
  search.placeholder='Search albums and people';
  search.setAttribute('aria-label',search.placeholder);
  const all=check('Require all selected people',frame.allPeople);
  const retry=action('Retry',()=>refresh());
  const p=frame.preferences||{},birthday=select([['','Off']],'');
  const groupCount=select(Array.from({length:13},(_,i)=>[String(i),i?String(i):'Any photo']),String(p.minPeople||0));
  const memories=check('On this day',p.memories);
  const zone=input('text',p.zone||Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');
  zone.maxLength=80;zone.required=true;
  const calendar=el('details');
  calendar.append(el('summary','Memories and birthdays'),label('Time zone (e.g. America/Chicago)',zone),memories.row,
    label('Birthday spotlight',birthday),el('p','Give a person extra turns on their birthday. Leap days use February 28 in shorter years.'));
  const reminders=el('select');reminders.multiple=true;reminders.size=4;
  const ahead=select([1,3,7,14,30].map(n=>[String(n),n+' days']),String(p.daysAhead||7));
  calendar.append(label('Birthday reminders · include names',reminders),label('Look ahead',ahead),
    el('p','Choose up to 20 names. Only people in eligible photos with a known birthday qualify. Clear selections to disable.'));
  let people=[];
  const stories=action('Photo stories',()=>storyPanel(frame,people));
  section.append(label('Library',source),search,lists,all.row,summary,retry);
  if(frame.id){
    section.append(label('Minimum visible people per photo',groupCount),
      el('p','Only photos with enough distinct people qualify. Missing face information can leave this frame empty.'),calendar);
    if(frame.enabled)section.append(stories);
  }
  let version=0,ready=false;
  const picks={demo:{albums:[],people:[],allPeople:false},immich:{albums:[],people:[],allPeople:false}};
  picks[frame.source]={albums:frame.albums.slice(),people:frame.people.slice(),allPeople:frame.allPeople};
  function describe(){
    const {albums,people,allPeople}=picks[source.value];
    const rule=[];
    if(albums.length)rule.push('any selected album ('+albums.length+')');
    if(people.length)rule.push(people.length===1?'the selected person':(allPeople?'all':'any')+' selected people ('+people.length+')');
    summary.textContent=rule.length?'Show photos matching '+rule.join(' or ')+'.':'No sources selected. This frame will show no photos.';
    all.row.hidden=people.length<2;
  }
  function filter(){
    const query=search.value.trim().toLowerCase();
    for(const group of lists.querySelectorAll('fieldset')){
      let count=0;
      for(const row of group.querySelectorAll('label')){
        row.hidden=!row.textContent.toLowerCase().includes(query);
        if(!row.hidden)count++;
      }
      group.querySelector('p').hidden=count>0;
    }
  }
  function group(key,title,options){
    const group=el('fieldset'),values=picks[source.value][key];
    group.append(el('legend',title));
    const ids=new Set(options.map(option=>option.id));
    // Missing entries stay selected until the owner explicitly removes them.
    const missing=values.filter(id=>!ids.has(id)).map(id=>({id,name:'Unavailable selection (uncheck to remove)'}));
    for(const {name,id} of [...missing,...options]){
      const {row,field}=check(name,values.includes(id));
      field.onchange=()=>{
        if(field.checked)values.push(id);else values.splice(values.indexOf(id),1);
        describe();
      };
      group.append(row);
    }
    group.append(el('p','No matches'));
    return group;
  }
  async function refresh(){
    const seq=++version;
    ready=false;retry.hidden=true;stories.disabled=true;
    search.value='';search.disabled=true;
    all.field.checked=picks[source.value].allPeople;
    lists.replaceChildren(el('p','Loading sources…'));
    describe();changed();
    try{
      const catalog=await api('/api/manage/catalog?source='+source.value);
      if(seq!==version)return;
      people=catalog.people;
      reminders.replaceChildren(...people.map(person=>new Option(person.name,person.id,false,source.value===frame.source&&p.reminders?.includes(person.id))));
      birthday.replaceChildren(new Option('Off',''),...people.map(p=>new Option(p.name,p.id)));
      birthday.value=source.value===frame.source?p.birthday||'':'';
      stories.disabled=source.value!==frame.source;
      lists.replaceChildren(group('albums','Albums',catalog.albums),group('people','People',catalog.people));
      search.disabled=false;ready=true;filter();
    }catch(err){
      if(seq!==version)return;
      lists.replaceChildren(el('p',err.message,'status'));retry.hidden=false;
    }
    changed();
  }
  source.onchange=refresh;
  all.field.onchange=()=>{picks[source.value].allPeople=all.field.checked;describe();};
  search.oninput=filter;
  return {section,refresh,calendar:()=>({zone:zone.value.trim(),memories:memories.field.checked,
    reminders:Array.from(reminders.selectedOptions,o=>o.value),daysAhead:Number(ahead.value),
    birthday:birthday.value,minPeople:Number(groupCount.value),dismissed:birthday.value===p.birthday?p.dismissed||'':''}),ready:()=>ready,value:()=>({source:source.value,...picks[source.value]})};
}

function editor(saved,frames,state){
  const frame=saved||{name:'',source:state.connected?'immich':'demo',enabled:true,
    fit:'contain',interval:20,people:[],albums:[],allPeople:false,
    display:{clock:false,date:false,age:false,people:false,location:false,caption:false,
      clockFormat:'12h',overlaySize:'medium',transition:'fade',duration:800,backdrop:'blur'}};
  const form=el('form',null,'editor'),heading=el('div',null,'bar intro'),toolbar=el('div',null,'actions');
  const status=el('p','','status'),save=el('button',saved?'Apply to frame':'Create frame','primary');
  status.setAttribute('role','status');
  const name=input('text',frame.name);
  name.required=true;name.maxLength=80;name.placeholder='Living room';
  const enabled=check('Frame enabled',frame.enabled);
  const fit=select([['contain','Fit entire image'],['cover','Fill screen']],frame.fit);
  const interval=input('number',frame.interval);
  interval.min=2;interval.max=300;interval.required=true;
  const look=el('section'),timing=el('section'),device=el('section');
  const fields={},appearance=frame.display;
  function option(key,title,choices,container=look){
    fields[key]=select(choices,appearance[key]);
    container.append(label(title,fields[key]));
  }
  look.append(label('Image fit',fit));
  option('backdrop','Fit backdrop',[['blur','Soft blur'],['solid','Black']]);
  const overlays=el('div',null,'overlays');
  for(const [key,text] of [['clock','Clock and date'],['date','Capture date'],['people','People'],['age','Age at capture'],['location','Location'],['caption','Caption']]){
    const {row,field}=check(text,appearance[key]);
    fields[key]=field;overlays.append(row);
  }
  look.append(el('h3','On the photo'),overlays,
    el('p','Age uses birthdays for named people in Immich. Turn on People to include names. Missing ages are skipped.'));
  option('clockFormat','Clock format',[['12h','12-hour'],['24h','24-hour']]);
  option('overlaySize','Text size',[['small','Small'],['medium','Medium'],['large','Large']]);
  timing.append(label('Seconds per photo',interval));
  option('transition','Transition',[['fade','Crossfade'],['slide','Slide'],['cut','Instant cut']],timing);
  fields.duration=input('number',appearance.duration);
  fields.duration.min=200;fields.duration.max=2500;fields.duration.step=100;fields.duration.required=true;
  timing.append(label('Transition duration (ms)',fields.duration));
  device.append(label('Frame name',name),enabled.row);
  if(saved){
    device.append(el('h3','Remove this frame'),el('p','Deletes this profile, its history and its display link. Your Immich photos stay untouched.'),
      action('Delete frame',()=>{
        if(busy)return;
        const dialog=panel('Delete “'+saved.name+'”?');
        const warning=el('p','This cannot be undone. The display link will stop working. No photos will be deleted from Immich.');
        const cancel=action('Cancel',()=>dialog.close());
        const remove=action('Delete permanently',async()=>{
          if(busy)return;
          busy=true;remove.disabled=true;
          try{
            await api('/api/manage/frames/'+saved.id,'DELETE',{name:saved.name,revision:saved.revision});
            dialog.close();await load('Frame deleted.');
          }catch(err){warning.textContent=err.message;busy=false;remove.disabled=false;}
        },'danger');
        dialog.append(warning,cancel,remove);cancel.focus();
      },'danger'));
  }
  const prefs=frame.preferences||{};
  const clips=check('Muted short videos and Live Photos',prefs.clips);
  timing.append(clips.row,el('p','Up to 12 seconds or the slide duration. Preview after saving. Unsupported clips keep their still image.'));
  const quiet=check('Quiet hours',prefs.quiet);
  const hours=el('details'),times={};
  hours.append(el('summary','Sleep schedule'),quiet.row,el('p','Black screen only. Uses the time zone under Photos. Equal times skip the period.'));
  for(const [key,title] of [['weeknight','Monday–Friday from'],['weekday','Until'],['weekendNight','Saturday–Sunday from'],['weekendDay','Until']]){
    times[key]=input('time',prefs[key]);times[key].required=Boolean(saved);hours.append(label(title,times[key]));
  }
  timing.append(hours);
  const schedule=()=>saved?{quiet:quiet.field.checked,...Object.fromEntries(Object.entries(times).map(([k,f])=>[k,f.value]))}:{};
  const events=el('details'),weather=check('Show local weather',prefs.weather);
  const lat=input('number',prefs.lat??''),lon=input('number',prefs.lon??'');
  lat.min=-90;lat.max=90;lon.min=-180;lon.max=180;lat.step=lon.step='0.1';
  const unit=select([['fahrenheit','Fahrenheit'],['celsius','Celsius']],prefs.unit);
  function enableWeather(){
    for(const field of [lat,lon,unit]){field.disabled=!weather.field.checked;field.required=weather.field.checked;}
  }
  weather.field.onchange=enableWeather;enableWeather();
  const attribution=el('a','Weather by Open-Meteo');attribution.href='https://open-meteo.com/';
  attribution.target='_blank';attribution.rel='noopener noreferrer';
  events.append(el('summary','Weather'),weather.row,el('p','Enabling sends these approximate coordinates to Open-Meteo from the server. Round to one decimal.'),
    label('Latitude',lat),label('Longitude',lon),label('Temperature',unit),attribution);
  const season=el('details'),theme=select([['none','No seasonal theme'],['winter','Winter'],['autumn','Autumn'],['spring','Spring']],prefs.theme);
  const start=input('date',prefs.start),end=input('date',prefs.end),annual=check('Repeat every year',prefs.annual);
  const photosOnly=check('Show a chronological collection',prefs.collection);
  const first=input('date',prefs.first),last=input('date',prefs.last);
  const windowDates=()=>({start:start.value,end:end.value,first:first.value,last:last.value});
  const previewEvent=action('Preview event',async()=>{
    const modal=panel('Event preview'),images=el('div',null,'story-grid');
    const example=el('div','Sample photo · '+theme.selectedOptions[0].textContent,'event-example '+theme.value);
    const message=el('p','Uses the current saved photo sources.');
    modal.append(example,message,images);
    if(!photosOnly.field.checked)return;
    try{
      const data=await api('/api/manage/frames/'+frame.id+'/story','POST',{
        action:'preview',mode:'collection',revision:frame.revision,...windowDates()
      });
      message.textContent=data.ids.length?data.ids.length+' photos in capture order.':'No matching photos. Normal rotation will continue.';
      for(const id of data.ids){
        const img=el('img');img.loading='lazy';img.alt='Event preview';
        img.src='/media/'+frame.displayPath.split('/').pop()+'/'+id;images.append(img);
      }
    }catch(err){message.textContent=err.message;}
  });
  season.append(el('summary','Seasonal themes and collections'),label('Theme',theme),label('Show from',start),label('Through',end),
    annual.row,photosOnly.row,label('Photos taken from',first),label('Photos taken through',last),previewEvent,
    action('End event',()=>{theme.value='none';photosOnly.field.checked=false;dirty=true;season.dispatchEvent(new Event('change'));},'plain'),
    el('p','Set one event per frame. Pins and one-time stories take priority. Apply to save or end the event.'));
  if(saved)look.append(events,season);
  const extras=()=>saved?{...windowDates(),theme:theme.value,annual:annual.field.checked,collection:photosOnly.field.checked,
    weather:weather.field.checked,unit:unit.value,lat:weather.field.checked?lat.valueAsNumber:null,lon:weather.field.checked?lon.valueAsNumber:null}:{};
  const appearanceControls={};
  function styleValues(){
    return Object.fromEntries(Object.entries(appearanceControls).map(([k,f])=>[k,
      f.type==='checkbox'?f.checked:k==='fadeAfter'?Number(f.value):f.value]));
  }
  function styling(key,text,choices){
    const field=select(choices,String(prefs[key]));
    appearanceControls[key]=field;
    look.append(label(text,field));
  }
  const presets=el('div',null,'style-presets');
  function preset(title,options){
    presets.append(action(title,()=>{
      const values=title==='Restore saved'?{...prefs,...frame.display}:options;
      for(const [key,field] of Object.entries({...appearanceControls,...fields})){
        if(!Object.hasOwn(values,key))continue;
        if(field.type==='checkbox')field.checked=Boolean(values[key]);
        else field.value=String(values[key]);
      }
      dirty=true;form.dispatchEvent(new Event('change'));
    },'plain'));
  }
  preset('Gallery',{font:'system',ink:'auto',clock:false,fadeAfter:5,clockCorner:'bl',infoCorner:'br',overlaySize:'small',motion:false});
  preset('Story',{font:'serif',ink:'cream',clock:false,fadeAfter:0,clockCorner:'tl',infoCorner:'bl',overlaySize:'medium',motion:true});
  preset('Clock',{font:'mono',ink:'white',clock:true,fadeAfter:3,clockCorner:'tl',infoCorner:'br',overlaySize:'large',motion:false});
  preset('Restore saved',{});
  look.prepend(presets);
  for(const [key,title] of [['smartFit','Smart fit · use focus or show the full photo'],['portraits','Pair portraits on wide screens'],['motion','Gentle zoom and pan']]){
    const {row,field}=check(title,prefs[key]);appearanceControls[key]=field;look.append(row);
  }
  styling('font','Typeface',[['system','Clean'],['serif','Serif'],['mono','Monospace']]);
  styling('ink','Text color',[['auto','Automatic contrast'],['white','White'],['cream','Warm white'],['black','Black']]);
  const corners=[['tl','Top left'],['tr','Top right'],['bl','Bottom left'],['br','Bottom right']];
  styling('clockCorner','Clock position',corners);
  styling('infoCorner','Details position',corners);
  styling('fadeAfter','Hide details after',[[0,'Keep visible'],[3,'3 seconds'],[5,'5 seconds'],[10,'10 seconds'],[20,'20 seconds']]);
  const {clockCorner,infoCorner}=appearanceControls;
  for(const [field,other] of [[clockCorner,infoCorner],[infoCorner,clockCorner]])
    field.onchange=()=>{if(field.value===other.value)other.value=field.value[0]+(field.value[1]==='l'?'r':'l');};
  const balance=check('Balance people and years',prefs.balance);
  const burst=check('Space out similar shots',prefs.spaceBursts);
  const fresh=select([['0','Normal rotation'],['3','Every third photo'],['5','Every fifth photo'],['10','Every tenth photo']],String(prefs.newEvery||0));
  timing.append(el('h3','Smart rotation'),balance.row,burst.row,label('Give new matches priority',fresh),
    el('p','New means first seen in this frame’s sample in the past day. This includes older photos that were just tagged.'));
  const template=select([['','Gallery defaults'],...frames.map(f=>[f.id,f.name])],'');
  if(!saved){
    device.append(label('Copy a look from',template),
      el('p','Reuse fit, backdrop and timing. Photo sources, personal details and the private link stay separate.'));
  }
  const tabs=el('div',null,'tabs'),content=el('div',null,'controls');
  let busy=false,dirty=false,active=0;
  const view=saved?preview(frame,true):null;
  const photos=photoFields(frame,state,()=>{save.disabled=busy||!photos.ready();});
  const pages=saved?[['Photos',photos.section],['Look',look],['Timing',timing],['Device',device]]
    :[['1 · Name',device],['2 · Photos',photos.section]];
  const next=action('Choose photos',()=>{if(name.reportValidity())switchTo(1);},'primary');
  function switchTo(index){
    active=index;
    pages.forEach(([,section],i)=>{
      section.hidden=i!==index;
      tabs.children[i].setAttribute('aria-pressed',String(i===index));
    });
    next.hidden=Boolean(saved)||active!==0;
    save.hidden=!next.hidden;
  }
  for(const [index,[title,section]] of pages.entries()){
    tabs.append(action(title,()=>switchTo(index),'plain'));
    content.append(section);
  }
  const back=action('Cancel',()=>{
    if(!dirty||confirm('Discard your changes?'))load();
  },'plain');
  toolbar.append(back,next,save);
  heading.append(el('h1',saved?frame.name:'New frame'),toolbar);
  form.append(heading,status);
  if(view){
    const side=el('aside'),foot=el('div',null,'bar');
    foot.append(view.note,view.next);
    side.append(view.box,foot,el('p','Preview uses saved photos and available details. Source changes and new metadata appear after saving.'));
    form.append(side);
    const update=()=>{
      fields.backdrop.disabled=fit.value==='cover';
      fields.clockFormat.disabled=!fields.clock.checked;
      fields.duration.disabled=fields.transition.value==='cut';
      view.paint(display(),fit.value,styleValues());
    };
    form.addEventListener('change',update);
    update();
  }
  function display(){
    return Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,
      f.type==='checkbox'?f.checked:f.type==='number'?Number(f.value):f.value]));
  }
  form.oninput=e=>{if(e.target.type!=='search')dirty=true;};
  form.onkeydown=e=>{if(e.key==='Enter'&&e.target.type==='search')e.preventDefault();};
  content.prepend(tabs);
  form.append(content);
  form.noValidate=true;
  form.onsubmit=async e=>{
    e.preventDefault();
    if(busy)return;
    if(!saved&&active===0){next.click();return;}
    if(!photos.ready())return;
    name.setCustomValidity(name.value.trim()?'':'Enter a frame name.');
    const invalid=form.querySelector('input:invalid,select:invalid');
    if(invalid){
      switchTo(pages.findIndex(([,section])=>section.contains(invalid)));
      invalid.reportValidity();return;
    }
    const copied=!saved&&frames.find(f=>f.id===template.value);
    const options=display();
    if(options.transition==='cut')options.duration=appearance.duration;
    if(copied){
      for(const key of ['transition','duration','backdrop','overlaySize'])options[key]=copied.display[key];
    }
    const payload={preferences:{clips:clips.field.checked,...extras(),...schedule(),...(saved?styleValues():{}),...photos.calendar(),balance:balance.field.checked,spaceBursts:burst.field.checked,newEvery:Number(fresh.value)},name:name.value,enabled:enabled.field.checked,fit:copied?copied.fit:fit.value,
      interval:copied?copied.interval:Number(interval.value),display:options,...photos.value(),revision:frame.revision};
    busy=true;save.disabled=back.disabled=true;
    status.textContent='Saving…';
    try{
      const result=await api('/api/manage/frames'+(saved?'/'+frame.id:''),saved?'PUT':'POST',payload);
      await load(saved?'Changes saved.':'Frame created.',saved?null:result.id,!saved);
    }catch(err){status.textContent=err.message;busy=false;back.disabled=false;save.disabled=!photos.ready();}
  };
  name.oninput=()=>name.setCustomValidity('');
  workspace.replaceChildren(brand(),form);
  switchTo(0);photos.refresh();
  window.scrollTo(0,0);
  if(saved)tabs.firstChild.focus({preventScroll:true});else name.focus();
}
load();
