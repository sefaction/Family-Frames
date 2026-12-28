(function(scope){
  'use strict';
  function reduced(){
    return (scope.matchMedia&&scope.matchMedia('(prefers-reduced-motion: reduce)').matches)||
      (scope.navigator&&scope.navigator.hardwareConcurrency&&scope.navigator.hardwareConcurrency<3);
  }
  function sample(image,right,bottom){
    try{
      var c=document.createElement('canvas');
      c.width=6;c.height=6;
      var ctx=c.getContext('2d');
      ctx.drawImage(image,0,0,6,6);
      var pixels=ctx.getImageData(right?3:0,bottom?4:0,3,2).data,sum=0;
      for(var i=0;i<pixels.length;i+=4)sum+=pixels[i]*0.2126+pixels[i+1]*0.7152+pixels[i+2]*0.0722;
      return sum/6>160?'black':'white';
    }catch(e){return 'white';}
  }
  function overlay(node,corner,o,img){
    var s=node.style,right=corner.charAt(1)==='r',bottom=corner.charAt(0)==='b';
    s.top=bottom?'auto':'3%';s.bottom=bottom?'3%':'auto';
    s.left=right?'auto':'3%';s.right=right?'3%':'auto';
    s.textAlign=right?'right':'left';s.maxWidth='45%';s.maxHeight='41%';s.overflow='hidden';
    s.fontFamily=o.font==='serif'?'Georgia, serif':o.font==='mono'?'monospace':'Arial, sans-serif';
    var ink=o.ink==='auto'?sample(img,right,bottom):o.ink;
    s.color=ink==='cream'?'#ffeac2':ink;
    s.background=ink==='black'?'rgba(255,255,255,.76)':'rgba(0,0,0,.60)';
    s.textShadow='none';s.padding='0.32em 0.55em';s.borderRadius='0.4em';
    s.overflowWrap='break-word';
  }
  function position(img,o,fit,meta,seconds){
    if(!('objectFit' in document.documentElement.style))return;
    var s=img.style,focus=o.smartFit&&meta&&meta.focus;
    s.objectFit=o.smartFit?(focus?'cover':'contain'):fit;
    s.objectPosition=focus?focus[0]+'% '+focus[1]+'%':'50% 50%';
    s.animation=o.motion&&!focus&&!reduced()?'slow-pan '+seconds+'s ease-in-out both':'none';
  }
  function fade(node,seconds,started,paused){
    clearTimeout(node.fadeTimer);
    node.style.transition=reduced()?'none':'opacity .45s ease';
    var left=seconds*1000-(Date.now()-started);
    node.style.opacity=!seconds||paused||left>0?'1':'0';
    if(seconds&&!paused&&left>0)node.fadeTimer=setTimeout(function(){node.style.opacity='0';},left);
  }
  function pair(config,first,box){
    if(!config.style||!config.style.portraits||!config.layout||config.story||config.chronological||reduced()||
      box.clientWidth<box.clientHeight*1.25||!('objectFit' in document.documentElement.style))return '';
    var portrait=function(url){var meta=config.layout[url.split('/').pop()];return meta&&meta.portrait;};
    if(!portrait(first))return '';
    for(var i=0;i<config.images.length;i++){
      var url=config.images[i];
      if(url!==first&&portrait(url))return url;
    }
    return '';
  }
  function split(a,b){
    a.style.width='49.8%';b.style.width='49.8%';
    a.style.left='0';b.style.left='50.2%';
    a.style.objectFit=b.style.objectFit='contain';
    a.style.animation=b.style.animation='none';
  }
  function stop(layer){
    if(!layer)return;
    var video=layer.querySelector('video');
    if(!video)return;
    clearTimeout(video.deadline);
    video.onerror=video.onended=video.onloadedmetadata=video.onplaying=null;
    video.pause();video.removeAttribute('src');video.load();
    if(video.parentNode)video.parentNode.removeChild(video);
  }
  function motion(layer,c,url,paused){
    if(!layer||!c.clips||c.clips.indexOf(url.split('/').pop())===-1||reduced()||paused)return;
    var video=document.createElement('video');
    if(!video.canPlayType||!('objectFit' in video.style)||
      !(video.canPlayType('video/mp4; codecs="avc1.42E01E"')||video.canPlayType('video/webm; codecs="vp8"')))return;
    function finish(){if(video.parentNode===layer)stop(layer);}
    video.className='short-clip';video.muted=true;video.defaultMuted=true;video.volume=0;
    video.setAttribute('muted','');video.setAttribute('playsinline','');
    video.style.objectFit=c.fit==='cover'?'cover':'contain';video.style.visibility='hidden';
    video.onerror=video.onended=finish;
    video.onloadedmetadata=function(){
      if(!isFinite(video.duration)||video.duration<=0||video.duration>12.1)finish();
    };
    video.onplaying=function(){video.style.visibility='visible';};
    layer.appendChild(video);
    video.deadline=setTimeout(finish,Math.min(c.interval*1000,12500));
    video.src=url.replace('/media/','/motion/');
    try{
      var play=video.play();if(play&&play.catch)play.catch(finish);
    }catch(e){finish();}
  }
  scope.PhotoStyle={motion:motion,stop:stop,position:position,overlay:overlay,fade:fade,pair:pair,split:split};
}(window));
