// Calendar dates stay in the photo's local day. Never convert to server time.
function calendar(value,allowTime=false){
  if(typeof value!=='string')return null;
  const match=/^(\d{4})-(\d{2})-(\d{2})(.*)$/.exec(value);
  if(!match)return null;
  const [,y,m,d,time]=match;
  if(time&&(!allowTime||!/^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?$/.test(time)))return null;
  if(+y<1000||+m<1||+m>12||+d<1||+d>days(+y,+m))return null;
  return {year:+y,month:+m,day:+d};
}

const days=(year,month)=>new Date(Date.UTC(year,month,0)).getUTCDate();

export function ageAtCapture(birthday,capture){
  const birth=calendar(birthday),photo=calendar(capture,true);
  if(!birth||!photo)return null;
  let total=(photo.year-birth.year)*12+photo.month-birth.month;
  // In shorter months use the last day, including Feb 28 for leap-day births.
  if(photo.day<Math.min(birth.day,days(photo.year,photo.month)))total--;
  if(total<0||total>=131*12)return null;
  if(total===0)return 'Under 1 month';
  const years=Math.floor(total/12),months=total%12;
  const labels=[];
  if(years)labels.push(years+(years===1?' year':' years'));
  if(months)labels.push(months+(months===1?' month':' months'));
  return labels.join(', ');
}
