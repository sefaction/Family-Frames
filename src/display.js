(function(){
  'use strict';
  var box=document.getElementById('display'), stage=document.getElementById('slide'), state=document.getElementById('state');
  var clock=document.getElementById('clock'), clockDate=document.getElementById('clockDate'), clockTime=document.getElementById('clockTime');
  var info=document.getElementById('photoInfo'), controls=document.getElementById('displayControls'), pause=document.getElementById('pause');
  var token=box.getAttribute('data-token'), timer=null, controlTimer=null, seq=0, current='', active=null, paused=false, config=null, nextDue=0, displayGeneration=0;
  var defaults={clock:true,date:false,transition:'fade',duration:800,backdrop:'blur',clockFormat:'12h',overlaySize:'medium'};
  function options(c){return c&&c.display||defaults;}
  function clean(n){while(n.firstChild)n.removeChild(n.firstChild);}
  function request(path,callback){
    var xhr=new XMLHttpRequest();xhr.open('GET',path,true);xhr.timeout=10000;
    xhr.onload=function(){try{callback(xhr.status,xhr.status===200?JSON.parse(xhr.responseText):null);}catch(e){callback(0,null);}};
    xhr.onerror=xhr.ontimeout=function(){callback(0,null);};xhr.send();
  }
  function schedule(ms){clearTimeout(timer);timer=setTimeout(function(){load(paused||Date.now()<nextDue?0:1);},ms);}
  function hold(c){nextDue=Date.now()+c.interval*1000;schedule(Math.min(4000,c.interval*1000));}
  function neutral(message){widgets(null);PhotoStyle.stop(active);displayGeneration++;current='';side='';active=null;clean(stage);clean(info);clock.style.display='none';state.textContent=message;state.style.display='block';}
  function two(n){return n<10?'0'+n:String(n);}
  function updateClock(){
    var o=options(config),d=new Date(),h=d.getHours(),t;
    clock.style.display=config&&!config.sleeping&&o.clock?'block':'none';
    box.setAttribute('data-overlay-enabled',config&&(o.clock||o.date||o.age||o.people||o.location||o.caption)?'yes':'no');
    clockDate.textContent=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]+', '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+' '+d.getDate();
    t=o.clockFormat==='24h'?two(h)+':'+two(d.getMinutes()):(h%12||12)+':'+two(d.getMinutes())+(h<12?' AM':' PM');
    clockTime.textContent=t;
  }
  function row(text,kind){
    if(!text)return;
    var el=document.createElement('div');el.className='metadata-row '+kind;el.textContent=text;info.appendChild(el);
  }
  function updateInfo(url,generation){
    clean(info);
    var o=options(config);if(!o.age&&!o.date&&!o.people&&!o.location&&!o.caption)return;
    request('/api/photo-info/'+url.slice('/media/'.length),function(status,data){
      if(status!==200||!data||generation!==displayGeneration||current!==url)return;
      clean(info);
      if(o.date&&data.date){var parts=data.date.split('-'),m=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(parts[1])-1];row(m?m+' '+Number(parts[2])+', '+parts[0]:data.date,'capture-date');}
      var ages=o.age&&Array.isArray(data.ages)?data.ages:[];
      if(o.people&&Array.isArray(data.people)){
        row(data.people.map(function(name,i){return ages[i]?name+' · '+ages[i]:name;}).join(' / '),'people');
      }else if(ages.length)row(ages.filter(Boolean).join(' / '),'ages');
      if(o.location)row(data.location,'place');
      if(o.caption)row(data.caption,'caption');
    });
  }
  function backdrop(img,layer){
    // Render a low-resolution copy of the already loaded picture. Never issue a second media request.
    try{var canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
      var ctx=canvas.getContext('2d'),scale=Math.max(160/img.naturalWidth,90/img.naturalHeight),w=img.naturalWidth*scale,h=img.naturalHeight*scale;
      ctx.drawImage(img,(160-w)/2,(90-h)/2,w,h);canvas.className='photo-backdrop';layer.appendChild(canvas);
    }catch(e){}
  }
  var started=0,side='';
  function present(img,url,c,other){
    var style=c.style||{},meta=c.layout&&c.layout[url.split('/').pop()];
    PhotoStyle.stop(active);widgets(c);started=Date.now();
    side=other?other.getAttribute('src'):'';
    var supportsFit='objectFit' in img.style;
    if(supportsFit)PhotoStyle.position(img,style,c.fit,meta,c.interval);
    if(paused)img.style.animationPlayState='paused';
    PhotoStyle.overlay(clock,style.clockCorner||'bl',style,img);
    PhotoStyle.overlay(info,style.infoCorner||'br',style,img);
    PhotoStyle.fade(info,style.fadeAfter,started,paused);
    var o=options(c),layer=document.createElement('div'),old=active,transition=o.transition||'fade',duration=Math.min(o.duration||800,Math.max(0,c.interval*1000-100));
    if(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches)transition='cut';
    layer.className='photo-layer entering '+transition;
    img.className='frame-picture '+(c.fit==='cover'?'fit-cover':'fit-contain');
    if(!supportsFit){var scale=(!style.smartFit&&c.fit==='cover'?Math.max:Math.min)(box.clientWidth/img.naturalWidth,box.clientHeight/img.naturalHeight);img.style.width=Math.ceil(img.naturalWidth*scale)+'px';img.style.height=Math.ceil(img.naturalHeight*scale)+'px';img.style.left='50%';img.style.top='50%';img.style.transform='translate(-50%,-50%)';}
    if(o.backdrop==='blur'&&c.fit!=='cover')backdrop(img,layer);
    layer.appendChild(img);
    if(other){
      other.className='frame-picture';
      PhotoStyle.split(img,other);layer.appendChild(other);
    }
    layer.style.transitionDuration=transition==='cut'?'0ms':duration+'ms';
    // Keep at most the current and next photos; remove an interrupted prior outgoing transition.
    while(stage.firstChild&&stage.firstChild!==old)stage.removeChild(stage.firstChild);
    stage.appendChild(layer);active=layer;current=url;state.style.display='none';updateClock();
    if(old&&transition==='cut'){stage.removeChild(old);}
    else if(old){old.style.transitionDuration=duration+'ms';}
    // Force the starting style to be applied before the new layer enters.
    void layer.offsetWidth;layer.className='photo-layer visible '+transition;
    if(old&&old.parentNode===stage){old.className='photo-layer outgoing '+transition;
      setTimeout(function(){if(old.parentNode===stage&&old!==active)stage.removeChild(old);},duration+80);}
    if(!other&&!c.pinned)PhotoStyle.motion(layer,c,url,paused);
    updateInfo(url,++displayGeneration);
  }
  var back=[],forward=[],recent=[],failed=[],confirmed='';
  function report(url,c){
    // Fire and forget. Older displays must keep playing even if history is offline.
    try{
      var xhr=new XMLHttpRequest();
      xhr.open('POST','/api/shown/'+token,true);
      confirmed='';
      xhr.onload=function(){if(current===url&&xhr.status===200)confirmed=url;};
      xhr.timeout=5000;
      xhr.setRequestHeader('Content-Type','application/json');
      xhr.send(JSON.stringify({asset:url.slice(url.lastIndexOf('/')+1),revision:c.revision,story:Boolean(c.story),pair:side?side.split('/').pop():undefined}));
    }catch(e){}
  }
  function markFailed(url){
    failed.push({url:url,until:Date.now()+60000});
    if(failed.length>60)failed.shift();
  }
  function choose(images,direction){
    failed=failed.filter(function(item){return (!current||item.until>Date.now())&&images.indexOf(item.url)!==-1;});
    var skip=failed.map(function(item){return item.url;});
    if(skip.length===images.length){failed=[];skip=[];}
    var trail=direction<0?back:forward;
    while(trail.length){
      var url=trail[trail.length-1];
      if(url!==current&&images.indexOf(url)!==-1&&skip.indexOf(url)===-1)return url;
      trail.pop();
    }
    // The server puts unplayed and least-recently-shown photos first.
    // Break ties locally when a report was dropped or is still in flight.
    var best='',score=Infinity;
    for(var i=0;i<images.length;i++){
      var candidate=images[i],rank=recent.indexOf(candidate);
      if(candidate===current||candidate===side||skip.indexOf(candidate)!==-1)continue;
      if(direction<0&&i===images.length-1)return candidate;
      if(rank<score){score=rank;best=candidate;}
      if(config.chronological||config.ranked&&confirmed===current)break;
    }
    return best||(images.indexOf(current)!==-1?current:images[0]);
  }
  function remember(old,url,direction){
    var trail=direction<0?back:forward,opposite=direction<0?forward:back;
    if(trail[trail.length-1]===url)trail.pop();
    if(old&&old!==url){
      opposite.push(old);
      if(opposite.length>20)opposite.shift();
    }
    var pos=recent.indexOf(url);
    if(pos!==-1)recent.splice(pos,1);
    recent.push(url);
    if(recent.length>60)recent.shift();
  }
  var ribbon=document.createElement('div'),messageTimer;
  ribbon.className='ribbon';box.appendChild(ribbon);
  function widgets(c){
    clearTimeout(messageTimer);
    ribbon.textContent='';ribbon.className='ribbon message';
    if(!c||c.sleeping)return;
    var regular=(c.widgets||[]).join(' · ');
    var style=c.style||{};
    function normal(){
      ribbon.className='ribbon'+((style.clockCorner||'bl')[0]==='b'&&(style.infoCorner||'br')[0]==='b'?' top':
        (style.clockCorner||'bl')[0]==='t'&&(style.infoCorner||'br')[0]==='t'?' bottom':' message');
      ribbon.textContent=regular;
    }
    var remaining=c.deadline-Date.now();
    if(c.message&&remaining>0){
      ribbon.textContent=c.message;
      messageTimer=setTimeout(normal,remaining);
    }else normal();
  }
  var retries=0;
  function load(direction){
    clearTimeout(timer);var generation=++seq,requested=Date.now();
    request('/api/display/'+token+'?smart=1&player=1',function(status,c){
      if(generation!==seq)return;
      if(status!==200||!c||!Array.isArray(c.images)){
        config=null;neutral(status===404?'Frame link expired or disabled':status===0?'Network unavailable. Reconnecting.':'Source unavailable. Reconnecting.');
        schedule(Math.min(30000,2000*Math.pow(2,Math.min(4,retries++))));return;
      }
      retries=0;
      if(c.message)c.deadline=requested+c.ttl;
      var oldConfig=config,old=current;config=c;
      widgets(c);
      box.className=c.sleeping?'display quiet':'display';
      if(c.sleeping){neutral('');schedule(4000);return;}
      if(oldConfig&&oldConfig.pinned&&!c.pinned&&!paused)direction=1;
      if(oldConfig&&oldConfig.story&&!c.story&&c.pinned){oldConfig=null;}
      box.setAttribute('data-overlay-size',options(c).overlaySize||'medium');updateClock();
      if(!c.images.length){neutral('No matching images');widgets(c);schedule(4000);return;}
      if(oldConfig&&oldConfig.revision!==c.revision){neutral('Updating frame.');old='';back=[];forward=[];recent=[];failed=[];}
      var index=c.images.indexOf(old);
      if(c.story&&(!oldConfig||!oldConfig.story)){neutral('Starting story.');index=-1;old='';}
      if(oldConfig&&oldConfig.story&&old&&direction===0&&index===-1&&oldConfig.revision===c.revision){
        schedule(paused?4000:Math.min(4000,Math.max(50,nextDue-Date.now())));return;
      }
      if(side&&c.images.indexOf(side)===-1){neutral('Updating frame.');side='';index=-1;}
      if(oldConfig&&oldConfig.season!==c.season&&active){
        var photo=active.querySelector('img');
        PhotoStyle.overlay(clock,c.style.clockCorner,c.style,photo);
        PhotoStyle.overlay(info,c.style.infoCorner,c.style,photo);
      }
      if(direction===0&&index!==-1){schedule(paused?4000:Math.min(4000,Math.max(50,nextDue-Date.now())));return;}
      var next=choose(c.images,direction);
      if(next===current&&active){
        if(c.story&&confirmed!==current)report(current,c);
        hold(c);return;
      }
      var img=new Image(),deadline=setTimeout(function(){if(generation===seq){seq++;markFailed(next);neutral('Image unavailable. Reconnecting.');schedule(4000);}},10000);
      img.alt='';
      img.onload=function(){
        clearTimeout(deadline);if(generation!==seq)return;
        var pair=PhotoStyle.pair(c,next,box),finished=false,limit;
        function ready(other){
          if(finished||generation!==seq)return;
          finished=true;clearTimeout(limit);
          present(img,next,c,other);remember(old,next,direction);report(next,c);hold(c);
        }
        if(!pair)return ready(null);
        var second=new Image();
        second.alt='';
        second.onload=function(){ready(second.naturalHeight>second.naturalWidth&&img.naturalHeight>img.naturalWidth?second:null);};
        second.onerror=function(){ready(null);};
        limit=setTimeout(function(){ready(null);},2500);
        second.src=pair;
      };
      img.onerror=function(){clearTimeout(deadline);if(generation!==seq)return;markFailed(next);neutral('Image unavailable. Reconnecting.');schedule(4000);};
      img.src=next;
    });
  }
  function showControls(){controls.className='display-controls shown';clearTimeout(controlTimer);controlTimer=setTimeout(function(){if(!paused)controls.className='display-controls';},3000);}
  box.addEventListener('mousemove',showControls);box.addEventListener('touchstart',showControls);controls.addEventListener('focusin',showControls);
  document.getElementById('previous').onclick=function(){showControls();load(-1);};
  document.getElementById('next').onclick=function(){showControls();load(1);};
  pause.onclick=function(){paused=!paused;
    PhotoStyle.fade(info,config&&config.style&&config.style.fadeAfter,started,paused);
    if(paused)PhotoStyle.stop(active);
    if(active&&active.querySelector('img'))active.querySelector('img').style.animationPlayState=paused?'paused':'running';
    pause.textContent=paused?'▶':'Ⅱ';pause.setAttribute('aria-label',paused?'Resume slideshow':'Pause slideshow');showControls();load(paused?0:1);};
  document.addEventListener('keydown',function(e){if(e.target&&e.target.tagName==='BUTTON')return;if(e.key==='ArrowLeft')load(-1);else if(e.key==='ArrowRight')load(1);else if(e.key===' '){e.preventDefault();pause.click();}});
  var session=Math.random().toString(36).slice(2)+Math.random().toString(36).slice(2);
  var ack='',pending=false;
  function heartbeat(){
    if(!config||pending)return;
    var revision=config.revision,start=Date.now();
    try{
      var x=new XMLHttpRequest();
      x.open('POST','/api/heartbeat/'+token,true);x.timeout=4500;
      x.setRequestHeader('Content-Type','application/json');
      x.onerror=x.ontimeout=function(){pending=false;};
      x.onload=function(){
        pending=false;
        if(x.status!==200||!config||config.revision!==revision||config.sleeping||config.pinned)return;
        var command;
        try{command=JSON.parse(x.responseText).command;}catch(e){return;}
        if(!command||command.id===ack||Date.now()-start>=command.ttl)return;
        ack=command.id;
        if(command.action==='next'||command.action==='previous')load(command.action==='next'?1:-1);
        else if((command.action==='resume'&&paused)||(command.action==='pause'&&!paused))pause.click();
      };
      pending=true;
      x.send(JSON.stringify({revision:revision,client:session,paused:paused,sleeping:Boolean(config.sleeping),
        asset:current?current.split('/').pop():null,ack:ack}));
    }catch(e){pending=false;}
  }
  window.addEventListener('online',function(){if(!config)load(0);});
  setInterval(heartbeat,3500);setInterval(updateClock,1000);load(1);
}());
