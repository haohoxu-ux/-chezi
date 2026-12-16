import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createApi } from './api.mjs'
import { createWPushNotifications } from './wpush.mjs'

const fakeKey='WPUSH_qa_private_key'
const password='test-admin-password'
const echo=data=>Response.json({code:0,data})

test('微信接单提醒随留资入队，后台可测试、查询和重发',async()=>{
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE leads(id TEXT PRIMARY KEY,request_key TEXT UNIQUE,fingerprint TEXT,payload TEXT,created_at INTEGER)')
  const store={
    db,
    fingerprint:JSON.stringify,
    existing(key){return db.prepare('SELECT id FROM leads WHERE request_key=?').get(key)?.id},
    save(key,hash,lead){
      const id=randomUUID()
      db.prepare('INSERT INTO leads VALUES(?,?,?,?,?)').run(id,key,hash,JSON.stringify(lead),Date.now())
      return id
    },
    async flush(){}
  }
  const sent=[]
  let receiptStatus=0
  let failSend=false
  const wpushHttp=async (url,{body,headers})=>{
    assert.equal(body.get('apikey'),fakeKey)
    if(url.endsWith('/query')) return echo({status:receiptStatus,error:'测试失败原因'})
    assert.equal(url,'https://api.wpush.cn/api/v1/send')
    sent.push({idempotency:headers['X-Idempotency-Key'],...Object.fromEntries(body)})
    return failSend?Response.json({code:422,message:'微信渠道未配置'}):echo(String(10000+sent.length))
  }
  const api=createApi({store,env:{ADMIN_PASSWORD:password},wpushHttp})
  const server=createServer((req,res)=>api.middleware(req,res,()=>res.end()))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  const root='http://127.0.0.1:'+server.address().port+'/api/'
  const request=(path,body,cookie)=>fetch(root+path,{
    method:body===undefined?'GET':'POST',
    headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},
    body:body===undefined?undefined:JSON.stringify(body)
  })
  const cookie=response=>response.headers.get('set-cookie').split(';')[0]
  const path='admin/wechat-notifications'
  try{
    assert.equal((await request(path)).status,401)
    const admin=cookie(await request('admin/login',{password}))
    const visitor=cookie(await request('visit',{},undefined))
    const config=async()=> (await request(path,undefined,admin)).json()
    const waitFor=async(status,leadId)=>{
      for(let index=0;index<30;index++){
        const row=(await config()).recent.find(row=>(leadId?row.leadId===leadId:row.kind==='test'))
        if(row?.status===status) return row
        await new Promise(resolve=>setTimeout(resolve,10))
      }
      assert.fail('没有到达预期通知状态 '+status)
    }
    const offer={source:'self',cart:{head:'s450-head',tails:{'a6-tail':5}},trip:{
      date:'2027-05-02',from:'秘密住址',to:'详细酒店地址',km:30,town:true,mountain:false,highway:false
    }}
    const newPlan=async()=> (await (await request('plans',{...offer,key:randomUUID()},visitor)).json()).id
    const contact={name:'真实字段示例',phone:'13800000000',wechat:'secret-wx',note:'私密备注'}
    const submit=planId=>request('leads',{planId,contact},visitor)
    const disabledPlan=await newPlan()
    assert.equal((await submit(disabledPlan)).status,201)
    assert.equal(sent.length,0)
    const initial=await config()
    assert.equal(initial.enabled,false)
    assert.equal(initial.hasKey,false)
    const saved=await (await request(path,{version:initial.version,enabled:true,adminUrl:'https://admin.example.invalid/admin',key:fakeKey},admin)).json()
    assert.equal(saved.hasKey,true)
    assert.doesNotMatch(JSON.stringify(saved),new RegExp(fakeKey))
    const retained=await (await request(path,{...saved,key:''},admin)).json()
    assert.equal(retained.hasKey,true)
    const planId=await newPlan()
    const duplicates=await Promise.all([submit(planId),submit(planId)])
    assert.deepEqual(duplicates.map(result=>result.status).sort(),[200,201])
    const {id}=await duplicates[0].json()
    const accepted=await waitFor('accepted',id)
    assert.equal(accepted.messageId,'10001')
    assert.equal(sent.length,1)
    assert.equal(sent[0].channel,'wechat')
    assert.equal(sent[0].topic_code,undefined)
    assert.match(sent[0].content,/客户称呼 真实字段示例/)
    assert.match(sent[0].content,/手机尾号 0000/)
    assert.match(sent[0].content,/2027年5月2日/)
    assert.match(sent[0].content,/乡镇/)
    assert.match(sent[0].content,/5 辆/)
    assert.doesNotMatch(sent[0].content,/13800000000|秘密住址|详细酒店地址|secret-wx|私密备注/)
    assert.equal(new URL(sent[0].url).searchParams.get('plan'),planId)
    receiptStatus=1
    db.prepare('UPDATE wpush_notifications SET next_at=0').run()
    assert.equal((await submit(planId)).status,200)
    await waitFor('delivered',id)

    failSend=true
    const failedPlan=await newPlan()
    const lead=await submit(failedPlan)
    assert.equal(lead.status,201)
    const failed=await waitFor('failed',(await lead.json()).id)
    assert.match(failed.error,/渠道/)
    assert.equal((await request(path+'/retry',{id:failed.id})).status,401)
    failSend=false
    assert.equal((await request(path+'/retry',{id:failed.id},admin)).status,202)
    await waitFor('accepted',failed.leadId)
    assert.notEqual(sent[1].idempotency,sent[2].idempotency)

    const current=await config()
    const off=await (await request(path,{...current,enabled:false,adminUrl:'http://127.0.0.1:5173'},admin)).json()
    assert.equal(off.adminUrl,'')
    assert.equal(off.hasKey,true)
    const testRes=await request(path+'/test',{},admin)
    assert.equal(testRes.status,202)
    await waitFor('accepted')
    assert.match(sent.at(-1).title,/测试/)
    assert.match(sent.at(-1).content,/客户称呼 示例客户/)
    assert.match(sent.at(-1).content,/手机尾号 1234/)
    assert.match(sent.at(-1).content,/车队/)
    assert.equal(sent.at(-1).url,undefined)
    const cleared=await (await request(path,{...off,clearKey:true},admin)).json()
    assert.equal(cleared.hasKey,false)
  }finally{
    api.stop()
    await new Promise(resolve=>server.close(resolve))
    db.close()
  }
})

test('WPush 发送超时后重启复用原幂等键，超过窗口保留待核实记录',async()=>{
  const directory=mkdtempSync(join(tmpdir(),'qinan-wpush-'))
  const file=join(directory,'notifications.sqlite')
  let db=new DatabaseSync(file)
  const config=()=>({enabled:true,key:fakeKey,adminUrl:''})
  const leadId=randomUUID()
  const requests=[]
  const http=async(url,{body,headers})=>{
    if(url.endsWith('/query')) return echo({status:1})
    requests.push({content:body.get('content'),url:body.get('url'),key:headers['X-Idempotency-Key']})
    if(requests.length===1) throw new DOMException('Timeout','TimeoutError')
    return echo('10001')
  }
  let worker=createWPushNotifications(db,config,http)
  try{
    worker.enqueue(leadId,{
      planId:randomUUID(),contact:{name:'示例王先生'},trip:{date:'2027-05-02',town:false},
      quote:{lines:[{role:'头车',name:'奔驰 S450',quantity:1},{role:'跟车',name:'红旗 H5',quantity:5}]}
    })
    await worker.flush()
    const first=worker.forLead(leadId)
    assert.equal(first.status,'sending')
    assert.match(first.error,/待确认/)
    assert.match(requests[0].content,/客户称呼 示例王先生/)
    assert.match(requests[0].content,/婚期 2027年5月2日/)
    assert.match(requests[0].content,/区域 县城线路/)
    assert.match(requests[0].content,/头车 奔驰 S450 × 1 辆 ＋ 尾车 红旗 H5 × 5 辆/)
    assert.ok(requests[0].content.includes('咨询编号 '+leadId))
    assert.equal(requests[0].url,null)

    worker.stop()
    db.close()
    db=new DatabaseSync(file)
    worker=createWPushNotifications(db,config,http)
    db.prepare('UPDATE wpush_notifications SET next_at=0 WHERE id=?').run(first.id)
    await worker.flush()
    assert.deepEqual(requests[1],requests[0])
    assert.equal(worker.forLead(leadId).status,'accepted')
    db.prepare('UPDATE wpush_notifications SET next_at=0 WHERE id=?').run(first.id)
    await worker.flush()
    assert.equal(worker.forLead(leadId).status,'delivered')

    const expired=randomUUID()
    worker.enqueue(expired,{planId:randomUUID()})
    db.prepare("UPDATE wpush_notifications SET status='sending',first_at=? WHERE lead_id=?").run(Date.now()-24*60*60*1000,expired)
    await worker.flush()
    assert.equal(worker.forLead(expired).status,'unknown')
    assert.equal(requests.length,2)
  }finally{
    worker.stop()
    db.close()
    unlinkSync(file)
    rmdirSync(directory)
  }
})
