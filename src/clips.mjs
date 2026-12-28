import {uuid} from './immich.mjs';

export function short(asset){
  return asset?.type==='VIDEO'&&Number.isSafeInteger(asset.duration)&&asset.duration>0&&asset.duration<=12000;
}

export function playable(asset){
  return short(asset)||asset?.type==='IMAGE'&&uuid.test(asset.livePhotoVideoId);
}

// Query video candidates under the identical album/person filter. An unsupported
// video query must never prevent the image-only batch from loading.
export async function search(client,frame,id,details,rich){
  const args=[frame.albums,frame.people,frame.allPeople,id,details,rich];
  const candidates=()=>client.select(...args,'VIDEO').catch(()=>[]);
  const pending=frame.preferences.clips&&!id?candidates():null;
  const images=await client.select(...args);
  if(!frame.preferences.clips||id&&images.length)return images;
  try{
    const videos=(await (pending||candidates())).filter(key=>short(details.get(key))).slice(0,10);
    const result=images.slice(0,60-videos.length);
    videos.forEach((key,i)=>result.splice(Math.min(i*6+5,result.length),0,key));
    return result;
  }catch{return images;}
}

export async function resolveClip(client,frame,id,allowed){
  const details=new Map();
  const ids=await search(client,frame,id,details,true);
  const parent=details.get(id);
  if(!ids.includes(id)||!playable(parent)||!allowed(parent,frame.preferences))return null;
  const key=parent.type==='VIDEO'?id:parent.livePhotoVideoId;
  // Only server-verified linkage to a currently selected parent can authorize
  // its companion. A caller cannot specify a separate video ID.
  const clip=await client.details(key);
  if(clip?.id!==key||!short(clip)||clip.isTrashed)return null;
  // Immich hides the motion component when attaching it to a Live Photo.
  // This exception never applies to an independent or caller-specified video.
  if(clip.visibility!=='timeline'&&!(parent.type==='IMAGE'&&clip.visibility==='hidden'))return null;
  if(parent.type==='IMAGE'){
    const still=await client.details(id);
    if(still?.id!==id||still.type!=='IMAGE'||still.isTrashed||still.visibility!=='timeline'||
       still.livePhotoVideoId!==key||!still.ownerId||still.ownerId!==clip.ownerId)return null;
  }
  return key;
}
