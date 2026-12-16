import { createHash, randomUUID } from 'node:crypto'
import { normalizeTrip, quote, requireValue } from './pricing.mjs'
import { chinaDay } from './operations.mjs'

const digest = value => createHash('sha256').update(value).digest('hex')
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export function createPlans(leads,enqueueNotification) {
  const {db}=leads
  db.exec(`CREATE TABLE IF NOT EXISTS visits(day TEXT,visitor TEXT,PRIMARY KEY(day,visitor));
    CREATE TABLE IF NOT EXISTS page_views(day TEXT PRIMARY KEY,views INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS vehicle_interest(
      day TEXT NOT NULL, vehicle_id TEXT NOT NULL, visitor TEXT NOT NULL,
      PRIMARY KEY(day,vehicle_id,visitor));
    CREATE TABLE IF NOT EXISTS plans(
      id TEXT PRIMARY KEY, visitor TEXT NOT NULL, request_key TEXT NOT NULL, fingerprint TEXT NOT NULL,
      source TEXT NOT NULL, created_at INTEGER NOT NULL, payload TEXT NOT NULL, lead_id TEXT,
      follow_status TEXT NOT NULL DEFAULT '待联系',note TEXT NOT NULL DEFAULT '', UNIQUE(visitor,request_key));
    CREATE INDEX IF NOT EXISTS plans_by_time ON plans(created_at);`)
  db.prepare('INSERT OR IGNORE INTO page_views VALUES(?,0)').run(chinaDay())
  // Pre-upgrade consultations remain visible in the private customer list.
  db.exec(`INSERT OR IGNORE INTO plans(id,visitor,request_key,fingerprint,source,created_at,payload,lead_id)
    SELECT id,'legacy',id,fingerprint,'legacy',created_at,payload,id
    FROM leads WHERE json_type(payload,'$.quote')='object' AND json_type(payload,'$.planId') IS NULL;`)
  function owner(req,res) {
    const raw=req.headers.cookie?.match(/(?:^|;\s*)qinan_visitor=([\da-f-]{36})(?:;|$)/i)?.[1]
    if(raw && uuid.test(raw)) return digest(raw)
    const token=randomUUID()
    const secure=req.socket.encrypted || req.headers['x-forwarded-proto']==='https'
    res.setHeader('Set-Cookie','qinan_visitor='+token+'; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000'+(secure?'; Secure':''))
    return digest(token)
  }
  function visit(visitor,pageView=false) {
    const day=chinaDay()
    db.prepare('INSERT OR IGNORE INTO visits(day,visitor) VALUES(?,?)').run(day,visitor)
    if(pageView) db.prepare('INSERT INTO page_views VALUES(?,1) ON CONFLICT(day) DO UPDATE SET views=views+1').run(day)
  }
  function recordInterest(visitor,vehicleId){
    db.prepare('INSERT OR IGNORE INTO vehicle_interest VALUES(?,?,?)').run(chinaDay(),vehicleId,visitor)
  }
  function view(row) {
    return {id:row.id,source:row.source,createdAt:row.created_at,...JSON.parse(row.payload),submitted:!!row.lead_id}
  }
  function get(id,visitor) {
    return db.prepare('SELECT * FROM plans WHERE id=? AND visitor=?').get(id,visitor)
  }
  function generate(data,visitor,rules) {
    requireValue(typeof data.key==='string' && uuid.test(data.key),'请重新生成方案')
    requireValue(['self','advisor'].includes(data.source),'请从选车或智能诊断进入')
    const trip=normalizeTrip(data.trip)
    const fingerprint=digest(JSON.stringify([data.cart,trip,data.source]))
    const prior=db.prepare('SELECT * FROM plans WHERE visitor=? AND request_key=?').get(visitor,data.key)
    if(prior) {
      requireValue(prior.fingerprint===fingerprint,'方案已更改，请重新生成')
      return view(prior)
    }
    const quoteResult=quote(rules,data.cart,trip)
    const vehicleIds = new Set(quoteResult.lines.map(line=>line.id))
    const photos = rules.vehicles
      .filter(vehicle=>vehicleIds.has(vehicle.id))
      .map(({id,image,caption})=>({id,image,caption}))
    const payload={trip,quote:quoteResult,cart:{head:data.cart.head,tails:data.cart.tails},photos}
    const id=randomUUID()
    db.prepare('INSERT INTO plans(id,visitor,request_key,fingerprint,source,created_at,payload) VALUES(?,?,?,?,?,?,?)')
      .run(id,visitor,data.key,fingerprint,data.source,Date.now(),JSON.stringify(payload))
    return view(get(id,visitor))
  }
  function submit(plan,raw) {
    const {name,phone,wechat,note=''}=raw??{}
    requireValue(typeof name==='string' && name.trim() && name.length<=60,'请填写姓名（最多 60 字）')
    requireValue(typeof phone==='string' && /^1[3-9]\d{9}$/.test(phone.trim()),'请填写有效的手机号码')
    requireValue(typeof wechat==='string' && wechat.trim().length>=2 && wechat.length<=80,'请填写微信号')
    requireValue(typeof note==='string' && note.length<=600,'备注最多 600 字')
    const contact={name:name.trim(),phone:phone.trim(),wechat:wechat.trim(),note:note.trim()}
    const key='plan:'+plan.id
    const hash=leads.fingerprint(contact)
    db.exec('SAVEPOINT submission')
    try{
      const prior=leads.existing(key,hash)
      const consultation={...JSON.parse(plan.payload),planId:plan.id,source:plan.source,contact,preferences:[]}
      const id=prior || leads.save(key,hash,consultation)
      if(!prior) enqueueNotification?.(id,consultation)
      db.prepare('UPDATE plans SET lead_id=? WHERE id=?').run(id,plan.id)
      db.exec('RELEASE submission')
      return {id,planId:plan.id,prior:!!prior}
    }catch(error){db.exec('ROLLBACK TO submission; RELEASE submission');throw error}
  }
  return {owner,visit,recordInterest,view,get,generate,submit}
}
