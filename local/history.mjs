import {DatabaseSync} from 'node:sqlite';
import {mkdirSync} from 'node:fs';
import {dirname} from 'node:path';

// Stores only the normalized public response, never provider credentials or raw metadata.
export function createHistory(path=':memory:') {
  if(path!==':memory:')mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000; PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS saved_searches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query TEXT NOT NULL, freshness TEXT NOT NULL,
      fetched_at TEXT NOT NULL, payload TEXT NOT NULL,
      UNIQUE(query,freshness)
    );`);
  const parse=row=>row?{...JSON.parse(row.payload),savedSearchId:row.id,fromHistory:true,freshness:row.freshness}:null;
  return {
    find(query,freshness){return parse(db.prepare('SELECT * FROM saved_searches WHERE query=? AND freshness=?').get(query,freshness));},
    get(id){return parse(db.prepare('SELECT * FROM saved_searches WHERE id=?').get(id));},
    list(filter=''){
      return db.prepare(`SELECT id,query,freshness,fetched_at AS fetchedAt,json_array_length(json_extract(payload,'$.results')) AS resultCount
        FROM saved_searches WHERE instr(lower(query),lower(?))>0 ORDER BY fetched_at DESC,id DESC LIMIT 100`).all(filter);
    },
    save(input,result){
      // Whitelist the public response fields; raw provider JSON is never persisted.
      const payload={status:result.status,provider:result.provider,mode:result.mode,query:input.query,displayedQuery:result.displayedQuery,sourceUrl:result.sourceUrl,fetchedAt:result.fetchedAt??new Date().toISOString(),results:result.results,suggestion:result.suggestion??null};
      db.prepare(`INSERT INTO saved_searches(query,freshness,fetched_at,payload) VALUES(?,?,?,?)
        ON CONFLICT(query,freshness) DO UPDATE SET fetched_at=excluded.fetched_at,payload=excluded.payload`).run(input.query,input.freshness,payload.fetchedAt,JSON.stringify(payload));
      return this.find(input.query,input.freshness);
    },
    delete(id){return Number(db.prepare('DELETE FROM saved_searches WHERE id=?').run(id).changes)>0;},
    clear(){db.exec('DELETE FROM saved_searches');},
    close(){db.close();}
  };
}
