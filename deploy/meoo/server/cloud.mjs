/**
 * PostgreSQL is authoritative. SQLite is only an in-memory projection for the
 * existing synchronous pricing, reporting and contact workflows. All writes
 * of one request use one version-checked PostgreSQL transaction.
 */
import {createHash} from 'node:crypto'

// Keep both writes and reads below the REST gateway's per-request limit.
// Parts are immutable and addressed by content. Only fleet_commit publishes
// the manifest and the vehicle_photos record, so retries can reuse any parts.
const partSize=512*1024
const partKey=(id,index)=>id+'-v1-'+index
const partsEndpoint='fleet_photos?on_conflict=id&select=id'
async function eachPart(count,fn){
  for(let i=0;i<count;i+=3){
    await Promise.all(Array.from({length:Math.min(3,count-i)},(_,j)=>fn(i+j)))
  }
}

export function remote(env) {
  const key=env.SUPABASE_SERVICE_ROLE_KEY
  const url=env.SUPABASE_URL || env.SUPABASE_PUBLIC_URL
  return async (resource,body)=>{
    if(!key || !url) throw new Error('DB_ENV_'+Number(!!url)+Number(!!key))
    const response=await fetch(url.replace(/\/+$/,'')+'/rest/v1/'+resource,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json',
        ...(resource===partsEndpoint?{Prefer:'resolution=ignore-duplicates,return=representation'}:{})},
      body:body&&JSON.stringify(body)
    })
    if(!response.ok)throw new Error('DB_HTTP_'+response.status)
    const value=await response.json()
    if(!Array.isArray(value))throw new Error('DB_RESPONSE')
    return value
  }
}

const tables=['plans','leads','visits','page_views','vehicle_interest','wpush_notifications','admin_settings','admin_sessions','vehicle_photos','poster_attempts']
export function projection(db,call){
  let since=0
  const versions=new Map(), mappings=new Map()
  db.exec('CREATE TEMP TABLE dirty(kind TEXT, rid INTEGER, PRIMARY KEY(kind,rid))')
  for(const name of tables){
    const columns=db.prepare('PRAGMA table_info('+name+')').all()
    const pk=columns.filter(c=>c.pk).sort((a,b)=>a.pk-b.pk).map(c=>c.name)
    if(!pk.length) throw Error('Missing key '+name)
    const keys=columns.map(c=>c.name)
    const upsert=db.prepare('INSERT OR REPLACE INTO '+name+' VALUES ('+keys.map(()=>'?').join(',')+')')
    const select=db.prepare('SELECT * FROM '+name+' WHERE rowid=?')
    mappings.set(name,{keys,pk,select,upsert})
    for(const op of ['INSERT','UPDATE']){
      db.exec("CREATE TEMP TRIGGER track_"+name+"_"+op+" AFTER "+op+" ON "+name+
        " BEGIN INSERT INTO dirty VALUES('"+name+"',new.rowid) ON CONFLICT DO NOTHING; END")
    }
  }
  async function refresh(){
    for(;;){
      const changes=await call('fleet_records?select=kind,ref,value,rev&rev=gt.'+since+'&order=rev.asc&limit=200')
      if(!changes.length)return
      db.exec('SAVEPOINT pulling')
      try{
        for(const {kind,value} of changes){
          const m=mappings.get(kind)
          if(!m)throw Error('DB_SCHEMA')
          m.upsert.run(...m.keys.map(k=>k==='image'?Buffer.alloc(0):value[k]))
        }
        db.exec('DELETE FROM dirty; RELEASE pulling')
      }catch(e){db.exec('ROLLBACK TO pulling; RELEASE pulling');throw e}
      for(const r of changes) versions.set(r.kind+r.ref,r.rev)
      since=changes.at(-1).rev
      if(changes.length<200)return
    }
  }
  async function persist(){
    const batch=[]
    for(const {kind,rid} of db.prepare('SELECT kind,rid FROM dirty').all()){
      const m=mappings.get(kind),value=m.select.get(rid)
      if(!value)continue
      const ref=JSON.stringify(m.pk.map(k=>value[k]))
      const row={kind,ref,value,prev:versions.get(kind+ref)||0}
      if(kind==='vehicle_photos'){
        const encoded=Buffer.from(value.image).toString('base64')
        delete value.image
        if(encoded.length<=partSize)row.blob=encoded
        else{
          const count=Math.ceil(encoded.length/partSize)
          await eachPart(count,i=>call(partsEndpoint,{
            id:partKey(value.id,i),bytes:encoded.slice(i*partSize,(i+1)*partSize)
          }))
          row.blob='parts-v1:'+count
        }
      }
      batch.push(row)
    }
    if(batch.length){
      const revs=await call('rpc/fleet_commit',{batch})
      if(revs.length!==batch.length||!revs.every(Number.isSafeInteger))throw Error('DB_ACK')
      batch.forEach((r,i)=>versions.set(r.kind+r.ref,revs[i]))
      db.exec('DELETE FROM dirty')
    }
  }
  let queue=Promise.resolve()
  function run(fn){
    const work=queue.then(async()=>{
      await refresh()
      db.exec('SAVEPOINT writing')
      async function checkpoint(){
        await persist()
        db.exec('RELEASE writing; SAVEPOINT writing')
      }
      try{
        const result=await fn(checkpoint)
        await persist()
        db.exec('RELEASE writing')
        return result
      }catch(e){db.exec('ROLLBACK TO writing; RELEASE writing'); throw e}
    })
    queue=work.catch(()=>{})
    return work
  }
  async function photo(id){
    const [row]=await call('fleet_photos?select=bytes&id=eq.'+encodeURIComponent(id))
    if(!row)throw Error('DB_PHOTO_MISSING')
    const manifest=/^parts-v1:(\d+)$/.exec(row.bytes)
    let encoded=row.bytes
    if(manifest){
      const count=Number(manifest[1])
      if(count<2||count>14)throw Error('DB_PHOTO_MANIFEST')
      const pieces=new Array(count)
      await eachPart(count,async i=>{
        const [part]=await call('fleet_photos?select=bytes&id=eq.'+partKey(id,i))
        if(!part?.bytes)throw Error('DB_PHOTO_INCOMPLETE')
        pieces[i]=part.bytes
      })
      encoded=pieces.join('')
    }
    const bytes=Buffer.from(encoded,'base64')
    if(createHash('sha256').update(bytes).digest('hex')!==id)throw Error('DB_PHOTO_CORRUPT')
    return bytes
  }
  return {run,photo}
}

export function durableHandler(api,cache){
  let flushing=false
  async function dispatch(){
    if(flushing)return
    flushing=true
    try{
      await cache.run(checkpoint=>api.flush(checkpoint))
    }catch{console.warn('Notification queue unavailable')}
    finally{flushing=false}
  }
  const timer=setInterval(()=>{if(api.due())void dispatch()},15000)
  timer.unref()
  return async (req,res)=>{
    const path=req.url.split('?')[0]
      const long=path==='/api/advisor'||path==='/api/admin/operations-brief'||path.endsWith('/run')||path.endsWith('/advisor/test')||path.endsWith('/wedding-poster/test')||path==='/api/admin/model-network/test'
    try{
      // Resolve long, read-only provider requests outside the write queue.
      if(long){
        await cache.run(()=>{})
        return await api.middleware(req,res)
      }
      // Do not let a slow request upload hold the database queue.
      if(req.method==='POST'){
        const limit=path==='/api/admin/photo'?5*1024*1024:path.endsWith('/wedding-poster')?6*1024*1024:path.startsWith('/api/admin/')?4*1024*1024:64000
        let size=0
        const chunks=[]
        for await(const chunk of req){
          size+=chunk.length
          if(size>limit){
            res.writeHead(413,{'Content-Type':'application/json; charset=utf-8'})
            res.end(JSON.stringify({error:'提交内容过长'}))
            return
          }
          chunks.push(chunk)
        }
        req={method:req.method,headers:req.headers,url:req.url,socket:req.socket,async *[Symbol.asyncIterator](){yield* chunks}}
      }
      const headers={}
      const reply={
        headersSent:false,
        setHeader(k,v){headers[k]=v},
        writeHead(status,h){this.status=status; Object.assign(headers,h);this.headersSent=true},
        end(body){this.body=body}
      }
      let render
      await cache.run(async()=>{
        await api.middleware(req,reply,undefined,task=>{render=task})
        if(!reply.status&&!render)throw Error('MISSING_RESPONSE')
      })
      if(render) await render()
      res.writeHead(reply.status,headers)
      res.end(reply.body)
      if(api.due())void dispatch()
    }catch(e){
      const code=/^DB_[A-Z0-9_]+$/.test(e.message)?e.message:'DB_UNAVAILABLE'
      console.warn('Storage',code,e.code||e.cause?.code||'')
      const conflict=code==='DB_HTTP_409'
      if(!res.headersSent)res.writeHead(conflict?409:503,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      const message=path==='/api/admin/photo'
        ? (code==='DB_HTTP_413'?'云端拒绝了照片大小，请换一张较小的照片重试。':'照片未能写入云端，请重新选择照片再试。')
        :'数据服务暂时不可用，请稍后重试'
      res.end(JSON.stringify({error:conflict?'有其他更新，请刷新后重试':message,code}))
    }
  }
}
