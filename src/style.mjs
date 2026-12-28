export const styleDefaults={smartFit:false,portraits:false,motion:false,font:'system',ink:'auto',
  clockCorner:'bl',infoCorner:'br',fadeAfter:0};
export function validStyle(p){
  return ['smartFit','portraits','motion'].every(k=>typeof p[k]==='boolean')&&
    ['system','serif','mono'].includes(p.font)&&['auto','white','cream','black'].includes(p.ink)&&
    ['tl','tr','bl','br'].includes(p.clockCorner)&&['tl','tr','bl','br'].includes(p.infoCorner)&&
    p.clockCorner!==p.infoCorner&&[0,3,5,10,20].includes(p.fadeAfter);
}
export function style(p){return Object.fromEntries(Object.keys(styleDefaults).map(k=>[k,p[k]]));}
export function framing(store,frame,data,ids){
  const p=frame.preferences;
  if(!p.smartFit&&!p.portraits)return {};
  const layout={};
  const manual=store.points(frame.id);
  for(const id of ids){
    const a=data.details.get(id),exif=a?.exifInfo||{};
    const item={};
    const orientation=Number(exif.orientation);
    const w=exif.exifImageWidth||a?.width,h=exif.exifImageHeight||a?.height;
    if(p.portraits&&w>0&&h>0&&orientation>=1&&orientation<=8)
      item.portrait=orientation>=5?w>h:h>w;
    if(p.smartFit){
      if(manual.has(id))item.focus=manual.get(id);
      else if(orientation===1&&Array.isArray(a?.people)){
        const faces=a.people.filter(person=>person&&!person.isHidden).flatMap(person=>Array.isArray(person.faces)?person.faces:[]);
        const boxes=faces.map(f=>!f||!(f.imageWidth>0&&f.imageHeight>0)?[NaN]:[f.boundingBoxX1/f.imageWidth,f.boundingBoxY1/f.imageHeight,
          f.boundingBoxX2/f.imageWidth,f.boundingBoxY2/f.imageHeight]);
        if(boxes.length&&boxes.every(b=>b.every(v=>v>=0&&v<=1)&&b[0]<b[2]&&b[1]<b[3])){
          // Only a coarse crop target leaves the server. Keep wide groups fully visible.
          const left=Math.min(...boxes.map(b=>b[0])),right=Math.max(...boxes.map(b=>b[2]));
          const top=Math.min(...boxes.map(b=>b[1])),bottom=Math.max(...boxes.map(b=>b[3]));
          if(right-left<0.45&&bottom-top<0.45)
            item.focus=[Math.round((left+right)*10)*5,Math.round((top+bottom)*10)*5];
        }
      }
    }
    layout[id]=item;
  }
  return {layout};
}

export function focusStore(db){
  db.exec(`CREATE TABLE IF NOT EXISTS focus(frame_id TEXT REFERENCES frames(id) ON DELETE CASCADE,
    asset TEXT,x INTEGER,y INTEGER,PRIMARY KEY(frame_id,asset));
    CREATE TRIGGER IF NOT EXISTS focus_reset AFTER UPDATE OF source ON frames WHEN OLD.source!=NEW.source
    BEGIN DELETE FROM focus WHERE frame_id=OLD.id;END;
    CREATE TRIGGER IF NOT EXISTS focus_provider AFTER UPDATE ON provider
    BEGIN DELETE FROM focus WHERE frame_id IN (SELECT id FROM frames WHERE source='immich');END;`);
  return {
    points:id=>new Map(db.prepare('SELECT asset,x,y FROM focus WHERE frame_id=?').all(id).map(row=>[row.asset,[row.x,row.y]])),
    focus(frame,seq,point){
      const ref=db.prepare('SELECT asset FROM playback WHERE frame_id=? AND seq=?').get(frame.id,seq);
      if(!ref)return false;
      if(point===null)db.prepare('DELETE FROM focus WHERE frame_id=? AND asset=?').run(frame.id,ref.asset);
      else if(Array.isArray(point)&&point.length===2&&point.every(v=>Number.isInteger(v)&&v>=0&&v<=100))
        db.prepare('INSERT OR REPLACE INTO focus VALUES(?,?,?,?)').run(frame.id,ref.asset,...point);
      else return false;
      db.prepare('UPDATE frames SET revision=revision+1 WHERE id=?').run(frame.id);
      return true;
    }
  };
}
