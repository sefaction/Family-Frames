const root=document.getElementById('profiles');
const el=(tag,text,cls)=>{const e=document.createElement(tag); if(text)e.textContent=text;if(cls)e.className=cls;return e;};
async function load(){
  const response=await fetch('/api/profiles'); if(!response.ok)throw Error('Could not load profiles');
  const profiles=await response.json(); root.replaceChildren();
  profiles.forEach(profile=>{
    const card=el('article',null,'card');
    const heading=el('h2',profile.id==='empty'?'Empty demo': 'Demo '+profile.id);
    const preview=el('div',profile.images.length?'':'No matching images','preview');
    if(profile.images.length)preview.style.backgroundImage='url("'+profile.images[0]+'")';
    const form=el('form');
    const fitLabel=el('label','Image fit'),fit=el('select');
    ['contain','cover'].forEach(v=>{const o=el('option',v==='contain'?'Fit entire image':'Fill screen');o.value=v;fit.append(o);});
    fit.value=profile.fit;fitLabel.append(fit);
    const intervalLabel=el('label','Seconds per image'),interval=el('input');interval.type='number';interval.min='2';interval.max='300';interval.required=true;interval.value=profile.interval;intervalLabel.append(interval);
    const status=el('p','','status');status.setAttribute('role','status');
    const updatePreview=()=>{preview.style.backgroundSize=fit.value;status.textContent='Unsaved settings';};
    preview.style.backgroundSize=profile.fit;
    fit.addEventListener('change',updatePreview);interval.addEventListener('input',updatePreview);
    const save=el('button','Save settings');save.type='submit';
    const link=el('a','Open display');link.href='/frame/'+profile.id;link.target='_blank';link.rel='noopener';
    form.append(fitLabel,intervalLabel,save,link,status);
    form.addEventListener('submit',async ev=>{
      ev.preventDefault();save.disabled=true;
      try{
        const r=await fetch('/api/frame/'+profile.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({fit:fit.value,interval:Number(interval.value)})});
        const j=await r.json();if(!r.ok)throw Error(j.error);
        status.textContent='Saved for this frame';
      }catch(err){status.textContent=err.message;}finally{save.disabled=false;}
    });
    card.append(heading,preview,form);root.append(card);
  });
}
load().catch(err=>{root.textContent=err.message;});
