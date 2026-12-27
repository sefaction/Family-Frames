(function(){
  'use strict';
  var box=document.getElementById('display'), slide=document.getElementById('slide'), state=document.getElementById('state');
  var id=box.getAttribute('data-profile'), timer=null, index=0, lastKey='';
  function schedule(ms){clearTimeout(timer);timer=setTimeout(load,ms);}
  function load(){
    var xhr=new XMLHttpRequest();xhr.open('GET','/api/frame/'+id,true);xhr.timeout=7000;
    xhr.onload=function(){
      if(xhr.status!==200){failure();return;}
      try{
        var config=JSON.parse(xhr.responseText), key=JSON.stringify(config.images);
        if(key!==lastKey){index=0;lastKey=key;}
        slide.style.backgroundSize=config.fit;
        if(!config.images.length){slide.style.backgroundImage='none';state.textContent='No matching images';state.style.display='block';schedule(4000);return;}
        slide.style.backgroundImage='url("'+config.images[index%config.images.length]+'")';
        index=(index+1)%config.images.length;state.style.display='none';schedule(config.interval*1000);
      }catch(e){failure();}
    };
    function failure(){state.textContent='Reconnecting…';state.style.display='block';schedule(4000);}
    xhr.onerror=failure;xhr.ontimeout=failure;xhr.send();
  }
  load();
}());
