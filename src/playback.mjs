// Remember only references in the private DB, never image bytes, URLs or metadata.
export function playbackStore(db){
  db.exec(`
    CREATE TABLE IF NOT EXISTS playback(
      seq INTEGER PRIMARY KEY AUTOINCREMENT,
      frame_id TEXT NOT NULL REFERENCES frames(id) ON DELETE CASCADE,
      asset TEXT NOT NULL,
      shown_at INTEGER NOT NULL,
      UNIQUE(frame_id,asset)
    );
    CREATE INDEX IF NOT EXISTS playback_recent ON playback(frame_id,seq DESC);
    CREATE TRIGGER IF NOT EXISTS playback_reset
    AFTER UPDATE ON frames
    WHEN OLD.source!=NEW.source OR OLD.albums!=NEW.albums OR OLD.people!=NEW.people
      OR OLD.all_people!=NEW.all_people OR OLD.enabled!=NEW.enabled OR OLD.token!=NEW.token
    BEGIN DELETE FROM playback WHERE frame_id=OLD.id; END;
    CREATE TRIGGER IF NOT EXISTS playback_trim AFTER INSERT ON playback
    BEGIN
      DELETE FROM playback WHERE frame_id=NEW.frame_id AND seq IN (
        SELECT seq FROM playback WHERE frame_id=NEW.frame_id ORDER BY seq DESC LIMIT -1 OFFSET 180
      );
    END;
  `);
  const recent=db.prepare('SELECT seq,asset,shown_at FROM playback WHERE frame_id=? ORDER BY seq DESC LIMIT ?');
  const record=db.prepare('INSERT OR REPLACE INTO playback(frame_id,asset,shown_at) VALUES (?,?,?)');
  return {
    trail:id=>recent.all(id,180).map(row=>row.asset),
    recent:id=>recent.all(id,20),
    shown(id,asset,companion){
      const [last]=recent.all(id,1);
      const now=Date.now();
      if(last&&last.asset===asset)return;
      // Bound writes even if a player sends duplicate or rapid reports.
      if(last&&now>=last.shown_at&&now-last.shown_at<250)return;
      if(companion&&companion!==asset)record.run(id,companion,now);
      record.run(id,asset,now);
    },
    order(id,ids){
      const ranks=new Map(recent.all(id,180).map(({asset,seq})=>[asset,seq]));
      // Stable sort preserves random provider order for unseen candidates.
      return ids.slice().sort((a,b)=>(ranks.get(a)||0)-(ranks.get(b)||0));
    }
  };
}
