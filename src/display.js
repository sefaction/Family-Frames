(function(){
  'use strict';
  var box=document.getElementById('display'), slide=document.getElementById('slide'), state=document.getElementById('state');
  var token=box.getAttribute('data-token'), timer=null, index=0, lastKey='';
  function schedule(ms){clearTimeout(timer);timer=setTimeout(load,ms);}
  function neutral(message){slide.style.backgroundImage='none';state.textContent=message;state.style.display='block';}
  function load(){
    var xhr=new XMLHttpRequest();xhr.open('GET','/api/display/'+token,true);xhr.timeout=10000;
    xhr.onload=function(){
      if(xhr.status!==200){neutral(xhr.status===404?'Frame link expired or disabled':'Source unavailable. Reconnecting…');schedule(4000);return;}
      try{
        var config=JSON.parse(xhr.responseText),key=JSON.stringify(config.images);
        if(key!==lastKey){index=0;lastKey=key;}
        slide.style.backgroundSize=config.fit;
        if(!config.images.length){neutral('No matching images');schedule(4000);return;}
        var next=config.images[index%config.images.length], img=new Image();
        img.onload=function(){slide.style.backgroundImage='url("'+next+'")';state.style.display='none';index=(index+1)%config.images.length;schedule(config.interval*1000);};
        img.onerror=function(){neutral('Image unavailable. Reconnecting…');schedule(4000);};
        img.src=next;
      }catch(e){failure();}
    };
    function failure(){neutral('Reconnecting…');schedule(4000);}
    xhr.onerror=failure;xhr.ontimeout=failure;xhr.send();
  }
  load();
}());
