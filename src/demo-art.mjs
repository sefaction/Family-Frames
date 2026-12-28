// Self-contained sample photos for the gallery and its matching demo displays.
const palettes={
  dawn:['#eb9375','#ffe9bc','#b86964','#804055','#412f49','#241f34',826],
  forest:['#a9c4ad','#f4e8ad','#88a192','#526d69','#274949','#132f34',340],
  ocean:['#81bdcc','#fce1b3','#76a4a3','#407579','#1e4d56','#10353f',297],
  sunset:['#9f99cc','#ffccc5','#ac86a7','#71628c','#423e68','#232644',784]
};

export function demoLandscape(id){
  const [sky,glow,ridge,hills,trees,front,sun]=palettes[id];
  const coast=id==='ocean'||id==='sunset';
  const lake=Array.from({length:48},(_,i)=>{
    const x=(i*197)%1150,y=441+(i*37)%170;
    return '<path d="M'+x+' '+y+'h'+(40+i*23%110)+'"/>';
  }).join('');
  const pines=Array.from({length:42},(_,i)=>{
    const x=(i*47)%245,y=447+x*.2,scale=(1-x/290)*(.38+(i*11%20)/18);
    return '<path transform="translate('+(i%2?1200-x:x)+' '+y+') scale('+scale+')" d="M0 -144L-17 -89H-11L-24 -48H-16L-32 0H32L16 -48H24L11 -89H17Z"/>';
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720">
    <defs><linearGradient id="sky" x2="0" y2="1">
      <stop stop-color="${sky}"/><stop offset=".62" stop-color="${glow}"/><stop offset="1" stop-color="${sky}"/>
    </linearGradient></defs>
    <rect width="1200" height="720" fill="url(#sky)"/>
    <circle fill="#fff3c8" cx="${sun}" cy="210" r="93"/>
    <path stroke="${glow}" stroke-width="5" opacity=".72" d="M180 108h170m-53 13h120M752 147h150m-70 12h190"/>
    <path fill="${trees}" d="M490 150l22 6 23-10-23 17zm52-31 22 6 23-10-23 17zm57 46 22 6 23-10-23 17z"/>
    <g transform="${coast?'translate(1200 0) scale(-1 1)':''}">
      <path fill="${ridge}" d="M0 306L138 212 201 249 368 147 588 315 666 266 755 329 989 202 1200 309V460H0Z"/>
      <path fill="${glow}" d="M271 206L368 147 456 214 384 187 360 207 338 182Z"/>
      <path fill="${hills}" d="M0 259L210 323 340 262 515 355 648 308 813 384 1040 298 1200 346V462H0Z"/>
    </g>
    <path fill="${sky}" d="M0 431H1200V720H0Z"/>
    <g stroke="${glow}" stroke-width="4" opacity=".55">${lake}</g>
    <g fill="${trees}">${pines}
      <path d="M0 410L192 437 302 433 525 474 0 489ZM1200 395L966 431 905 425 722 460 1200 476Z"/>
    </g>
    <path fill="#fff4dc" d="M609 527v-96l-44 96zm7 0v-78l35 78z"/>
    <path fill="${front}" d="M554 532h108l-18 13h-72zM0 498L160 560 382 615 587 650 901 590 1200 513V720H0Z"/>
  </svg>`;
}
