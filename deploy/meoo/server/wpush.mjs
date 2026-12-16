import { createHash, randomUUID } from 'node:crypto'
import { requireValue, validDate } from './pricing.mjs'

export const wpushDefaults = Object.freeze({enabled:false,key:'',adminUrl:''})
const endpoint = 'https://api.wpush.cn/api/v1/'
const lease = 45_000
// WPush deduplicates for 24 hours. Leave a margin when the first result is unknown.
const retryWindow = 23 * 60 * 60 * 1000
const digest = key => createHash('sha256').update(key).digest('hex')

export function wpushAdminUrl(value){
  if(!value) return ''
  const url=URL.parse(value)
  requireValue(url && !url.username && !url.password,'请填写有效的驾驶舱地址')
  if(/^(?:localhost|.*\.localhost|127(?:\.\d+){3}|0\.0\.0\.0|\[::1\]|\[::\])$/.test(url.hostname)) return ''
  requireValue(url.protocol==='https:' && ['/', '/admin', '/admin/'].includes(url.pathname),
    '请填写手机能访问的 HTTPS 驾驶舱地址，例如 https://admin.example.com')
  return new URL('/admin',url.origin).href
}

function compactText(value){
  return typeof value==='string'?value.replace(/[<>\[\]()\r\n`*_]/g,' ').replace(/\s+/g,' ').trim().slice(0,80):''
}

function consultationSummary(leadId,{contact,trip,quote}){
  const lines=[]
  const name=compactText(contact?.name).replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g,'[号码已隐藏]')
  if(name) lines.push('客户称呼 '+name)
  if(typeof contact?.phone==='string' && /^1[3-9]\d{9}$/.test(contact.phone)) lines.push('手机尾号 '+contact.phone.slice(-4))
  if(validDate(trip?.date)){
    const [year,month,day]=trip.date.split('-').map(Number)
    lines.push('婚期 '+year+'年'+month+'月'+day+'日')
  }
  if(typeof trip?.town==='boolean') lines.push('区域 '+(trip.town?'乡镇线路':'县城线路'))
  const vehicles=new Map()
  for(const {role,name,quantity} of quote?.lines??[]){
    const label=compactText(name)
    if(!label || !Number.isSafeInteger(quantity) || quantity<1 || !['头车','跟车'].includes(role)) continue
    const item=role+' '+label
    vehicles.set(item,(vehicles.get(item)??0)+quantity)
  }
  if(vehicles.size) lines.push('车队 '+[...vehicles].map(([name,count])=>name.replace(/^跟车/,'尾车')+' × '+count+' 辆').join(' ＋ '))
  lines.push('咨询编号 '+leadId)
  return lines
}

function consultationMessage(leadId,lead,adminUrl){
  const title='收到一条新婚车咨询'
  const lines=consultationSummary(leadId,lead)
  if(!adminUrl){
    lines.push('请在喜元素 001 驾驶舱按咨询编号查看详情。')
    return {title,content:lines.join('\n\n'),url:''}
  }
  const url=new URL(adminUrl)
  url.searchParams.set('tab','leads')
  url.searchParams.set('plan',lead.planId||leadId)
  lines.push('请进入喜元素 001 驾驶舱查看并联系客户。')
  return {title,content:lines.join('\n\n'),url:url.href}
}

function testMessage(adminUrl){
  const sample=consultationSummary('TEST-001',{
    contact:{name:'示例客户',phone:'13800001234'},trip:{date:'2027-05-02',town:false},
    quote:{lines:[{role:'头车',name:'礼宾轿车',quantity:1},{role:'跟车',name:'黑色轿车',quantity:5}]}
  })
  return {
    title:'喜元素 001 · 微信接单提醒测试',
    content:['这是一条测试通知，以下为虚构咨询。',...sample].join('\n\n'),
    url:adminUrl
  }
}

function errorReason(value,key,fallback){
  if(typeof value!=='string' || !value.trim()) return fallback
  return value.replaceAll(key,'[已隐藏]').replace(/WPUSH[\w-]+/gi,'[已隐藏]').replace(/[\r\n]+/g,' ').trim().slice(0,180)||fallback
}

export function createWPushNotifications(db,settings,http=fetch){
  db.exec(`CREATE TABLE IF NOT EXISTS wpush_notifications(
    id TEXT PRIMARY KEY, lead_id TEXT UNIQUE, plan_id TEXT, kind TEXT NOT NULL,
    body TEXT NOT NULL, account TEXT NOT NULL, token TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued', message_id TEXT, error TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, first_at INTEGER,
    next_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS wpush_due ON wpush_notifications(status,next_at);`)
  const insert=db.prepare(`INSERT INTO wpush_notifications(id,lead_id,plan_id,kind,body,account,token,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(lead_id) DO NOTHING`)
  const claimSend=db.prepare(`UPDATE wpush_notifications SET status='sending', next_at=?, attempts=attempts+1,
    first_at=coalesce(first_at,?), updated_at=? WHERE id=(
      SELECT id FROM wpush_notifications WHERE account=? AND (kind='test' OR ?=1)
      AND status IN ('queued','sending') AND next_at<=? ORDER BY created_at LIMIT 1
    ) RETURNING *`)
  const claimQuery=db.prepare(`UPDATE wpush_notifications SET next_at=? WHERE id=(
    SELECT id FROM wpush_notifications WHERE account=? AND status='accepted' AND next_at<=? ORDER BY next_at LIMIT 1
  ) RETURNING *`)
  const complete=db.prepare(`UPDATE wpush_notifications SET status=?,message_id=?,error=?,next_at=?,updated_at=?
    WHERE id=? AND token=?`)
  const aborter=new AbortController()
  let running=false

  function queue(kind,message,key,leadId=null,planId=null){
    const id=randomUUID(), now=Date.now()
    insert.run(id,leadId,planId,kind,JSON.stringify(message),digest(key),randomUUID(),now,now)
    return id
  }
  function enqueue(leadId,lead){
    const config=settings()
    if(config.enabled && config.key) queue('lead',consultationMessage(leadId,lead,config.adminUrl),config.key,leadId,lead.planId)
  }
  function test(){
    const config=settings()
    requireValue(config.key,'请先保存 WPush API Key')
    const last=db.prepare("SELECT created_at,status FROM wpush_notifications WHERE kind='test' AND account=? ORDER BY created_at DESC LIMIT 1").get(digest(config.key))
    requireValue(!last || (Date.now()-last.created_at>=30_000 && !['queued','sending'].includes(last.status)),
      '测试通知正在发送或刚刚发出，请稍后再试')
    return queue('test',testMessage(config.adminUrl),config.key)
  }
  function retry(id){
    const config=settings()
    requireValue(config.enabled && config.key,'请先启用并保存微信接单提醒')
    const row=db.prepare(`SELECT n.lead_id,l.payload FROM wpush_notifications n JOIN leads l ON l.id=n.lead_id
      WHERE n.id=? AND n.status='failed'`).get(id)
    requireValue(row,'只能重发已确认失败的留资提醒')
    const now=Date.now()
    const message=consultationMessage(row.lead_id,JSON.parse(row.payload),config.adminUrl)
    const updated=db.prepare(`UPDATE wpush_notifications SET account=?,token=?,body=?,status='queued',error='',message_id=NULL,
      first_at=NULL,next_at=0,attempts=0,updated_at=? WHERE id=? AND status='failed'`)
      .run(digest(config.key),randomUUID(),JSON.stringify(message),now,id)
    requireValue(updated.changes,'此提醒已经进入发送队列')
    return id
  }
  function settingsChanged(key){
    db.prepare(`UPDATE wpush_notifications SET status='failed', error='接收配置已变更，请确认新接收人后重发。',updated_at=?
      WHERE kind='lead' AND status='queued' AND first_at IS NULL AND account<>?`).run(Date.now(),digest(key))
    db.prepare(`UPDATE wpush_notifications SET status='failed', error='接收配置已变更，请重新发送测试。',updated_at=?
      WHERE kind='test' AND status='queued' AND first_at IS NULL AND account<>?`).run(Date.now(),digest(key))
  }
  function record(row){
    const config=settings()
    const paused=['queued','sending','accepted'].includes(row.status) && row.account!==digest(config.key)
    return {
      id:row.id,leadId:row.lead_id,planId:row.plan_id,kind:row.kind,status:row.status,
      messageId:row.message_id,sentAt:row.first_at,updatedAt:row.updated_at,
      error:paused?'密钥已变更，请在原 WPush 账号查看这条通知。':row.error
    }
  }
  function recent(){
    return db.prepare('SELECT * FROM wpush_notifications ORDER BY updated_at DESC,id DESC LIMIT 20').all().map(record)
  }
  function forLead(leadId){
    if(!leadId) return null
    const row=db.prepare('SELECT * FROM wpush_notifications WHERE lead_id=?').get(leadId)
    return row?record(row):null
  }
  async function call(action,key,params,token){
    const body=new URLSearchParams({apikey:key,...params})
    const headers={'Content-Type':'application/x-www-form-urlencoded; charset=utf-8'}
    if(token) headers['X-Idempotency-Key']=token
    const response=await http(endpoint+action,{
      method:'POST',body,headers,redirect:'error',signal:AbortSignal.any([aborter.signal,AbortSignal.timeout(8000)])
    })
    const data=await response.json().catch(()=>null)
    return {code:response.ok ? (data?.code==null?NaN:Number(data.code)) : response.status,data:data?.data,message:data?.message}
  }
  function settle(row,status,messageId,error='',delay=0){
    if(aborter.signal.aborted) return
    const now=Date.now()
    complete.run(status,messageId,error,delay?now+delay:0,now,row.id,row.token)
  }
  async function send(row,key){
    let result
    try{
      const {title,content,url}=JSON.parse(row.body)
      result=await call('send',key,{title,content,channel:'wechat',...(url?{url}:{})},row.token)
    }catch{
      settle(row,'sending',null,'发送结果待确认，将以同一幂等键重试。',Math.min(900_000,30_000*2**Math.min(row.attempts-1,5)))
      return
    }
    if(result.code===0 && /^[0-9]{1,30}$/.test(String(result.data))){
      settle(row,'accepted',String(result.data),'',3_000)
    }else if(!result.code || !Number.isFinite(result.code) || result.code===429 || result.code>=500 && result.code<600){
      settle(row,'sending',null,'WPush 暂未确认受理，将以同一幂等键重试。',Math.min(900_000,30_000*2**Math.min(row.attempts-1,5)))
    }else{
      const message=result.code===401?'WPush API Key 无效，请检查后台设置。':errorReason(result.message,key,'WPush 拒绝了发送请求')
      settle(row,'failed',null,message+'（'+result.code+'）')
    }
  }
  async function receipt(row,key){
    let result
    try{result=await call('query',key,{id:row.message_id})}catch{
      settle(row,'accepted',row.message_id,'暂时无法查询投递结果，将自动再查。',60_000)
      return
    }
    if(result.code===0 && Number(result.data?.status)===1) settle(row,'delivered',row.message_id)
    else if(result.code===0 && Number(result.data?.status)===2){
      settle(row,'failed',row.message_id,errorReason(result.data?.error||result.data?.fail_reason,key,'WPush 回执显示投递失败，请检查公众号绑定和账号配额。'))
    }else{
      const error=result.code===0?'':errorReason(result.message,key,'暂时无法查询投递结果')
      settle(row,'accepted',row.message_id,error,30_000)
    }
  }
  async function flush(checkpoint=async()=>{}){
    if(running || aborter.signal.aborted) return
    running=true
    try{
      const now=Date.now()
      db.prepare(`UPDATE wpush_notifications SET status='unknown',updated_at=?,error='自动核对已结束，请先在 WPush 消息记录核实，避免重复发送。'
        WHERE status IN ('sending','accepted') AND first_at<=? AND next_at<=?`).run(now,now-retryWindow,now)
      for(let index=0;index<6 && !aborter.signal.aborted;index++){
        const config=settings()
        if(!config.key) break
        const tick=Date.now(), account=digest(config.key)
        const row=claimSend.get(tick+lease,tick,tick,account,Number(config.enabled),tick)
        if(row){await checkpoint();await send(row,config.key)}
        if(aborter.signal.aborted) break
        // Use the current account before making a second provider request in this iteration.
        if(config.key!==settings().key) continue
        const pending=claimQuery.get(Date.now()+lease,account,Date.now())
        if(pending){await checkpoint();await receipt(pending,config.key)}
        if(!row && !pending) break
      }
    }finally{running=false}
  }
  return {enqueue,test,retry,settingsChanged,recent,forLead,flush,stop:()=>aborter.abort()}
}
