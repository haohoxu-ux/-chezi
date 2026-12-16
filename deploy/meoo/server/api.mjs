import { resolve } from 'node:path'
import { readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { BASE_KM, TAIL_COUNTS, fleetPairs, loadPricing, quote, requireValue } from './pricing.mjs'
import { advise } from './advisor.mjs'
import { createLeads, makeMailer } from './leads.mjs'
import { createAdmin } from './admin.mjs'
import { createPlans } from './plans.mjs'
import { createPosters, POSTER_BODY_LIMIT } from './posters.mjs'

async function readBody(req, max=64000) {
  requireValue(req.headers['content-type']?.split(';')[0]==='application/json','请使用 JSON 提交')
  const chunks=[]
  let bytes=0
  for await(const chunk of req){
    bytes+=chunk.length
    requireValue(bytes<=max,'提交内容过长')
    chunks.push(chunk)
  }
  let data
  try { data=JSON.parse(Buffer.concat(chunks).toString()) }
  catch { throw new Error('提交内容格式无效') }
  requireValue(data && typeof data==='object' && !Array.isArray(data),'请求格式无效')
  return data
}

export function createApi({pricing,store,mailer,env=process.env,dev=false,wpushHttp}={}) {
  requireValue(!env.PRICING_MODE || ['live','preview'].includes(env.PRICING_MODE),'PRICING_MODE 应为 live 或 preview')
  const base=pricing || loadPricing({folder:env.PRICING_DIR || 'pricing',live:env.PRICING_MODE==='live'})
  const dir=resolve(env.LEAD_DATA_DIR || '.private')
  const delivery=mailer===undefined?makeMailer(env):mailer
  const leads=store || createLeads(dir,delivery)
  const adminEnv={...env}
  if(dev && !store && !env.ADMIN_PASSWORD){
    const path=resolve(dir,'admin-password.txt')
    try { writeFileSync(path,randomBytes(18).toString('base64url'),{flag:'wx', mode:0o600}) }
    catch(error){ if(error.code!=='EEXIST') throw error }
    adminEnv.ADMIN_PASSWORD=readFileSync(path,'utf8').trim()
  }
  const admin=createAdmin({db:leads.db,env:adminEnv,base,notices:{mail:!!delivery},wpushHttp})
  const plans=createPlans(leads,admin.notifications.enqueue)
  const posters=createPosters(leads.db,admin.posterSettings)
  const flush=checkpoint=>Promise.all([leads.flush(),admin.notifications.flush(checkpoint)])
  const due=()=>!!leads.db.prepare("SELECT 1 FROM wpush_notifications WHERE status IN ('queued','sending','accepted') AND next_at<=? LIMIT 1").get(Date.now())
  const timer=env.CLOUD_STORAGE?null:setInterval(()=>flush().catch(()=>{}),15000)
  timer?.unref()
  const limits=new Map()
  function allowed(path,req){
    const limit={'/api/leads':15,'/api/plans':40,'/api/advisor':45,'/api/visit':120,'/api/vehicle-interest':120,'/api/wedding-poster':10}[path]
    if(!limit || req.method!=='POST') return true
    const now=Date.now()
    const key=path+req.socket.remoteAddress
    if(limits.size>1000) for(const [id,b] of limits) if(now>=b.end) limits.delete(id)
    let bucket=limits.get(key)
    if(!bucket || now>=bucket.end) limits.set(key,bucket={end:now+60000,n:0})
    return ++bucket.n<=limit
  }
  async function middleware(req,res,next,defer){
    const path=req.url.split('?')[0]
    if(!path.startsWith('/api/')) return next()
    const send=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
      res.end(JSON.stringify(data))
    }
    try {
      const isAdmin=path.startsWith('/api/admin/')
      const host=req.headers.host?.toLowerCase()
      if(isAdmin && env.ADMIN_HOST && host!==env.ADMIN_HOST.toLowerCase()) return send(404,{error:'请使用车队管理入口'})
      if(req.method==='POST' && (req.headers['sec-fetch-site']==='cross-site' ||
          (req.headers.origin && req.headers.origin !== env.PUBLIC_ORIGIN && req.headers.origin.replace(/^https?:\/\//,'').toLowerCase()!==host))) {
        return send(403,{error:'请从本站提交'})
      }
      if(isAdmin) return await admin.handle(req,res,path,r=>readBody(r,(path.endsWith('/run')?12:4)*1024*1024),send)
      if(path.startsWith('/api/vehicle-photo/')) return await admin.photo(req,res,path)
      const posterPlan=path.match(/^\/api\/plans\/([a-f0-9-]{36})\/wedding-poster$/)?.[1]
      if(!allowed(posterPlan?'/api/wedding-poster':path,req)) return send(429,{error:'操作较频繁，请稍后重试'})
      if(req.method==='GET'){
        if(path==='/api/wedding-poster/status') return send(200,{enabled:posters.enabled()})
        if(path==='/api/catalog'){
          const rules=admin.rules()
          const combos=fleetPairs(rules.vehicles).map(({head,tail})=>({head:head.id,tail:tail.id}))
          return send(200,{version:rules.version,preview:rules.preview,vehicles:rules.vehicles,baseKm:BASE_KM,tailCounts:TAIL_COUNTS,combos})
        }
        const id=path.match(/^\/api\/plans\/([a-f0-9-]{36})$/)?.[1]
        if(id) {
          const plan=plans.get(id,plans.owner(req,res))
          return plan?send(200,plans.view(plan)):send(404,{error:'此浏览器没有找到该方案'})
        }
      }
      if(req.method==='POST'){
        if(posterPlan){
          const plan=plans.get(posterPlan,plans.owner(req,res))
          if(!plan) return send(404,{error:'此浏览器没有找到该方案'})
          if(!plan.lead_id) return send(409,{error:'提交婚车方案后即可生成婚礼海报'})
          if(!posters.enabled()) return send(503,{error:'婚礼海报暂未开放'})
          const data=await readBody(req,POSTER_BODY_LIMIT)
          const generate=posters.prepare(plan,data)
          const render=async()=>{
            try{
              const {bytes,type}=await generate()
              res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
              res.end(bytes)
            }catch(e){send(502,{error:e.code?'海报生成失败，请稍后再试':e.message})}
          }
          if(defer)return defer(render)
          return await render()
        }
        if(path==='/api/visit'){
          plans.visit(plans.owner(req,res),true)
          return send(200,{ok:true})
        }
        if(path==='/api/vehicle-interest'){
          const {vehicleId}=await readBody(req,512)
          requireValue(typeof vehicleId==='string' && admin.rules().vehicles.some(vehicle=>vehicle.id===vehicleId),'此车型暂不可用')
          plans.recordInterest(plans.owner(req,res),vehicleId)
          return send(200,{ok:true})
        }
        if(path==='/api/advisor'){
          const {messages,cart,floral}=await readBody(req)
          return send(200,await advise(admin.rules(),messages,cart,admin.advisorEnv(),floral))
        }
        if(path==='/api/quote'){
          const data=await readBody(req)
          return send(200,quote(admin.rules(),data.cart,data.trip))
        }
        if(path==='/api/plans'){
          const data=await readBody(req)
          const visitor=plans.owner(req,res)
          plans.visit(visitor)
          return send(200,plans.generate(data,visitor,admin.rules()))
        }
        
        if(path==='/api/leads'){
          const data=await readBody(req)
          if(typeof data.planId!=='string' || data.planId.length!==36) return send(400,{error:'请先生成方案'})
          const plan=plans.get(data.planId,plans.owner(req,res))
          if(!plan) return send(404,{error:'此浏览器没有找到该方案'})
          const {id,planId,prior}=plans.submit(plan,data.contact)
          send(prior?200:201,{id,planId})
          if(!env.CLOUD_STORAGE)void flush().catch(()=>{})
          return
        }
      }
      return send(404,{error:'接口不存在'})
    } catch(error){
      if(error.code || error instanceof TypeError){
        console.error('婚车服务错误',error.code || error.name)
        if(!res.headersSent) return send(500,{error:'服务暂时不可用，请稍后重试'})
      }else if(!res.headersSent) return send(400,{error:error.message})
    }
  }
  return {middleware,flush,due,stop:()=>{clearInterval(timer);admin.notifications.stop();if(!store) leads.close()}}
}
