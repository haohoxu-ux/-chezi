import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer } from 'node:http'
import { loadPricing, quote } from './pricing.mjs'
import { advise } from './advisor.mjs'
import { createApi } from './api.mjs'
import { createLeads, makeMailer } from './leads.mjs'
import { chinaDay, operationsStats } from './operations.mjs'
import { analyzeBrief, buildBrief } from './operations-brief.mjs'

const trial=loadPricing()
const trip={date:'2027-02-02',from:'兴国镇',stops:['秦洼村','兴国镇'],to:'秦安大酒店',km:30,town:false,mountain:false,highway:false}
const fleet={head:'s450-head',tails:{'a6-tail':5}}
function verified(){
  const db=structuredClone(trial)
  db.dates[trip.date]={tier:'普通',value:0,approved:true}
  return db
}

test('不同车型自由搭配，同款尾车按所选数量和实际车辆数计费',()=>{
  const db=verified()
  assert.equal(loadPricing({live:true}).vehicles.length,0)
  assert.equal(quote(db,fleet,trip).total,2200)
  for(const tails of [{'a6-tail':6},{'a6-tail':4,'hs5-tail':1},{}]){
    assert.throws(()=>quote(db,{...fleet,tails},trip),/5、7 或 9 辆同型号/)
  }
  assert.equal(quote(db,{...fleet,head:'h9-head'},trip).total,2200)
  assert.throws(()=>quote(db,{head:'e300-head',tails:{'e300-tail':5}},trip),/必须选不同车型/)
  assert.throws(()=>quote(db,{...fleet,head:'not-published'},trip),/车型已变更/)
  const tail=db.vehicles.find(v=>v.id==='a6-tail')
  tail.unitPrices=[300,null,null,null,350,330,null,null,360]
  assert.equal(quote(db,fleet,trip).base,2210)
  assert.equal(quote(db,fleet,trip).lines.length,4)
  db.dates[trip.date]={tier:'热门',value:50,approved:true}
  assert.equal(quote(db,fleet,trip).total,2510)
  db.distanceFees={over30:50,over50:100}
  db.routes.山路={unit:'每台',value:12,approved:true}
  for(const [count,base] of [[8,2860],[10,3540]]){
    const expanded=quote(db,{...fleet,tails:{'a6-tail':count-1}},{...trip,km:51,mountain:true})
    assert.equal(expanded.count,count)
    assert.equal(expanded.base,base)
    assert.deepEqual(expanded.fees.map(f=>f.amount),[50*count,1000*count,100*count,12*count])
    assert.equal(expanded.total,base+1162*count)
  }
  for(const [km,total] of [[29.99,2510],[30,2510],[30.01,2513],[50,8510],[50.01,8516],[75,23510]]){
    assert.equal(quote(db,fleet,{...trip,km}).total,total)
  }
  db.distanceFees.over50=null
  const longTrip=quote(db,fleet,{...trip,km:51})
  assert.equal(longTrip.total,8510)
  assert.match(longTrip.pending.join(),/超过 50 公里/)
  db.distanceFees.over50=0
  assert.equal(quote(db,fleet,{...trip,km:51}).pending.length,0)
  const unmarked=quote(db,fleet,{...trip,km:null,date:'2027-02-03'})
  assert.equal(unmarked.dateTier,'普通日期')
  assert.equal(unmarked.total,2210)
  assert.deepEqual(unmarked.pending,['往返总公里数及路程费用'])
  assert.throws(()=>quote(db,fleet,{...trip,date:'2027-02-30'}),/婚期/)
})

test('51 公里报价保留第一段并单列越过 50 公里的 1 公里',()=>{
  const db=verified()
  db.distanceFees={over30:2,over50:50}
  const at51=quote(db,fleet,{...trip,km:51})
  assert.deepEqual(at51.fees,[
    {label:'往返里程加价（超过 30 至 50 公里） · 20 公里 × 6 辆 × 2 元/辆/公里',amount:240},
    {label:'往返里程加价（超过 50 公里） · 1 公里 × 6 辆 × 50 元/辆/公里',amount:300}
  ])
  assert.equal(at51.total-at51.base,540)
})

test('顾问先问婚期，保留站点顺序，只推荐有效组合',async()=>{
  const db=verified()
  assert.equal((await advise(db,[],null,{})).stage,'date')
  const inputs=[
    {stage:'date',text:'2027-02-02'},
    {stage:'route',text:'兴国镇 → 秦洼村 → 兴国镇 → 秦安大酒店'},
    {stage:'return',text:'不用送回'},
    {stage:'head',text:'奔驰 S450，共6辆'},{stage:'review',text:'没有了'}
  ]
  const suggestion=await advise(db,inputs,null,{})
  assert.deepEqual(suggestion.cart,fleet)
  assert.deepEqual(suggestion.trip.stops,trip.stops)
  assert.equal(suggestion.trip.km,'')
  assert.doesNotMatch(suggestion.text,/\d+\s*元/)
  const withFloral=await advise(db,inputs,null,{},'french-pink')
  assert.match(withFloral.text,/花艺可参考「柔粉法式」/)
  assert.deepEqual(withFloral.cart,suggestion.cart)
  assert.deepEqual(withFloral.trip,suggestion.trip)
  assert.deepEqual(await advise(db,inputs,null,{},'unknown-floral'),suggestion)
  const changed=await advise(db,[...inputs,{stage:'adjust',text:'酒席后送回兴国镇'}],fleet,{})
  assert.equal(changed.trip.to,'兴国镇')
  assert.equal(changed.trip.stops.at(-1),'秦安大酒店')
})

test('自选和诊断报价一致，方案隔离、后台改价、留资和看板计数',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'qinan-plans-'))
  const delivered=[]
  const store=createLeads(dir,async(id,data)=>{delivered.push({id,data})})
  const password=randomUUID()
  const service=createApi({pricing:verified(),store,env:{ADMIN_PASSWORD:password}})
  const app=createServer((req,res)=>service.middleware(req,res,()=>res.end()))
  await new Promise(r=>app.listen(0,'127.0.0.1',r))
  const base='http://127.0.0.1:'+app.address().port+'/api/'
  const request=(path,body,cookie)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{
    ...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})
  },body:body===undefined?undefined:JSON.stringify(body)})
  const cookie=r=>r.headers.get('set-cookie').split(';')[0]
  try{
    assert.equal((await request('admin/stats')).status,401)
    const visitor=cookie(await request('visit',{}))
    await request('visit',{},visitor)
    assert.equal((await request('vehicle-interest',{vehicleId:'removed-model'},visitor)).status,400)
    for(let i=0;i<2;i++) assert.equal((await request('vehicle-interest',{vehicleId:fleet.head},visitor)).status,200)
    assert.equal((await request('admin/login',{password:'bad'})).status,401)
    const admin=cookie(await request('admin/login',{password}))
    const payload={cart:fleet,trip,source:'self',key:randomUUID()}
    const first=await (await request('plans',payload,visitor)).json()
    assert.equal(first.quote.total,2200)
    assert.deepEqual(first.photos.map(photo=>photo.id),['s450-head','a6-tail'])
    const retry=await (await request('plans',payload,visitor)).json()
    assert.equal(retry.id,first.id)
    const suggested=await (await request('plans',{...payload,source:'advisor',key:randomUUID()},visitor)).json()
    assert.deepEqual(suggested.quote,first.quote)
    assert.equal((await request('plans/'+first.id)).status,404)
    const raw=await (await request('admin/catalog',undefined,admin)).json()
    const badId=structuredClone(raw)
    const invalidVehicle=badId.vehicles.find(v=>v.id==='a6-tail')
    invalidVehicle.id='奥迪 A6'
    const invalidResponse=await request('admin/catalog',badId,admin)
    assert.equal(invalidResponse.status,400)
    assert.match((await invalidResponse.json()).error,/奥迪 A6 C7\/C8.*车型编号/)
    const duplicateId=structuredClone(raw)
    const lastVehicle=duplicateId.vehicles.at(-1)
    lastVehicle.id=duplicateId.vehicles[0].id
    const duplicateResponse=await request('admin/catalog',duplicateId,admin)
    assert.equal(duplicateResponse.status,400)
    const duplicateMessage=(await duplicateResponse.json()).error
    assert.ok(duplicateMessage.includes(lastVehicle.name))
    assert.match(duplicateMessage,/车型编号.*重复/)
    raw.vehicles.reverse()
    raw.vehicles.find(v=>v.id===fleet.head).price=700
    raw.vehicles.find(v=>v.id===fleet.head).caption='新方案使用的图注'
    raw.vehicles.push(
      {...raw.vehicles.find(v=>v.id===fleet.head),id:'new-budget-head',name:'新上架星河轿车',price:450,status:'已核准'},
      {...raw.vehicles.find(v=>v.id==='a6-tail'),id:'new-budget-tail',name:'新上架晨光轿车',price:100,status:'已核准'}
    )
    raw.distanceFees={over30:40,over50:120}
    raw.combos=[{head:'已移除的头车',tail:''},{head:'已移除的头车',tail:''}]
    assert.equal((await request('admin/catalog',raw,admin)).status,200)
    const publicCatalog=await (await request('catalog')).json()
    assert.deepEqual(publicCatalog.vehicles.map(v=>v.id),raw.vehicles.filter(v=>v.status!=='下架').map(v=>v.id))
    assert.ok(publicCatalog.combos.some(c=>c.head==='h9-head' && c.tail==='a6-tail'))
    assert.ok(!publicCatalog.combos.some(c=>c.head==='e300-head' && c.tail==='e300-tail'))
    const messages=[{stage:'date',text:'预算 950 元，要 6 辆车'}]
    const intake=await (await request('advisor',{messages},visitor)).json()
    assert.equal(intake.cart,undefined)
    messages.push({stage:'date',text:'2027年3月2日，从兴国镇到秦安大酒店，不用送回，头车不限'},{stage:'review',text:'确认推荐'})
    const budgetReply=await (await request('advisor',{messages},visitor)).json()
    assert.deepEqual(budgetReply.cart,{head:'new-budget-head',tails:{'new-budget-tail':5}})
    assert.match(budgetReply.text,/在预算内/)
    const longerQuote=await (await request('quote',{cart:fleet,trip:{...trip,km:55}},visitor)).json()
    assert.deepEqual(longerQuote.fees.map(fee=>fee.amount),[4800,3600])
    assert.equal(longerQuote.total,10700)
    const next=await (await request('plans',{...payload,key:randomUUID()},visitor)).json()
    assert.equal(next.quote.total,2300)
    assert.equal(next.photos.find(photo=>photo.id===fleet.head).caption,'新方案使用的图注')
    const catalog=await (await request('admin/catalog',undefined,admin)).json()
    const mark={date:trip.date,tier:'热门',version:catalog.version}
    assert.equal((await request('admin/wedding-date',mark,visitor)).status,401)
    const marked=await request('admin/wedding-date',mark,admin)
    assert.equal(marked.status,200)
    const updatedCalendar=await marked.json()
    const peak=await (await request('quote',{cart:fleet,trip},visitor)).json()
    assert.equal(peak.dateTier,'热门日期')
    assert.equal(peak.total,2600)
    assert.equal((await request('admin/wedding-date',{...mark,tier:'普通'},admin)).status,409)
    const feesResponse=await request('admin/wedding-date-fees',{version:updatedCalendar.version,popular:30,special:80},admin)
    assert.equal(feesResponse.status,200)
    const savedFees=await feesResponse.json()
    const revisedPeak=await (await request('quote',{cart:fleet,trip},visitor)).json()
    assert.equal(revisedPeak.total,2480)
    const newTier=await request('admin/wedding-date',{...mark,tier:'特别热门',version:savedFees.version},admin)
    assert.equal(newTier.status,200)
    const special=await (await request('quote',{cart:fleet,trip},visitor)).json()
    assert.equal(special.dateTier,'特别热门日期')
    assert.equal(special.total,2780)
    const specialCalendar=await newTier.json()
    assert.equal((await request('admin/wedding-date',{...mark,tier:'普通',version:specialCalendar.version},admin)).status,200)
    const ordinary=await (await request('quote',{cart:fleet,trip},visitor)).json()
    assert.equal(ordinary.dateTier,'普通日期')
    assert.equal(ordinary.total,2300)
    const contact={name:'测试客户',phone:'13800000000',wechat:'localtest'}
    assert.equal((await request('leads',{planId:first.id,contact:{...contact,wechat:''}},visitor)).status,400)
    const duplicates=await Promise.all([request('leads',{planId:first.id,contact},visitor),request('leads',{planId:first.id,contact},visitor)])
    assert.deepEqual(duplicates.map(r=>r.status).sort(),[200,201])
    const detail=await (await request('admin/plans/'+first.id,undefined,admin)).json()
    assert.equal(detail.contact.wechat,contact.wechat)
    assert.equal(detail.payload.quote.total,2200)
    assert.deepEqual(detail.payload.photos,first.photos)
    const publicPlan=await (await request('plans/'+first.id,undefined,visitor)).json()
    assert.equal(publicPlan.submitted,true)
    assert.equal(publicPlan.contact,undefined)
    const stats=await (await request('admin/stats',undefined,admin)).json()
    assert.deepEqual([stats.visitors,stats.generated,stats.leads],[1,3,1])
    assert.deepEqual([stats.views,stats.pending,stats.tasks[0].id],[2,1,first.id])
    assert.equal(stats.popular.heads[0].id,fleet.head)
    assert.deepEqual(stats.popular.tails.map(row=>[row.id,row.n]),[['a6-tail',3]])
    const archived=operationsStats(store.db,'7d',[{id:fleet.head,image:'/current.webp'}],[],false)
    assert.equal(archived.popular.heads[0].image,'/current.webp')
    const oldTail=first.photos.find(photo=>photo.id==='a6-tail')
    assert.ok(oldTail.image)
    assert.equal(archived.popular.tails[0].image,oldTail.image)
    assert.equal(archived.popular.tails[0].caption,oldTail.caption)
    const signal=stats.brief.vehicles.find(row=>row.id===fleet.head)
    assert.deepEqual([signal.interested,signal.quotes,signal.leads],[1,3,1])
    assert.ok(stats.brief.actions.some(action=>action.id==='expand'))
    assert.equal((await request('admin/operations-brief',{range:'today'},visitor)).status,401)
    assert.equal((await request('admin/operations-brief',{range:'today'},admin)).status,503)
    const yesterday=chinaDay(Date.now()-86_400_000)
    store.db.prepare('INSERT INTO visits(day,visitor) SELECT ?,visitor FROM visits WHERE day=?').run(yesterday,stats.day)
    store.db.prepare('INSERT INTO vehicle_interest(day,vehicle_id,visitor) SELECT ?,vehicle_id,visitor FROM vehicle_interest WHERE day=?').run(yesterday,stats.day)
    const week=await (await request('admin/stats?range=7d',undefined,admin)).json()
    assert.equal(week.visitors,1)
    assert.equal(week.series.length,7)
    const daily=await (await request('admin/stats?range=yesterday',undefined,admin)).json()
    assert.equal(daily.trend.length,7)
    assert.deepEqual(daily.trend.at(-1),daily.series[0])
    assert.deepEqual([daily.trend.at(-1).day,daily.generated,daily.leads],[yesterday,0,0])
    assert.equal(week.series.find(row=>row.day===yesterday).visitors,1)
    assert.equal(week.viewsPartial,true)
    assert.equal(week.brief.vehicles.find(row=>row.id===fleet.head).interested,1)
    assert.equal((await request('admin/stats?range=invalid',undefined,admin)).status,400)
    const pending=(await (await request('admin/plans?filter=pending',undefined,admin)).json()).rows
    assert.deepEqual(pending.map(row=>[row.id,row.count,row.head,row.tail]),[[first.id,6,first.quote.lines[0].name,first.quote.lines[1].name]])
    assert.equal((await request('admin/plans/'+first.id,{follow_status:'已联系',note:'已沟通',previousStatus:detail.follow_status,previousNote:detail.note},admin)).status,200)
    assert.equal((await (await request('admin/plans?filter=pending',undefined,admin)).json()).total,0)
    assert.equal((await (await request('admin/plans?filter=leads',undefined,admin)).json()).total,1)
    assert.equal(delivered.length,1)
    const advisor=await (await request('admin/advisor',undefined,admin)).json()
    const saved=await (await request('admin/advisor',{...advisor,enabled:true,key:'local-test-secret'},admin)).json()
    assert.equal(saved.hasKey,true)
    assert.ok(!JSON.stringify(saved).includes('local-test-secret'))
    assert.equal((await request('admin/advisor',undefined,visitor)).status,401)
    const marketplace=await (await request('admin/agents',undefined,admin)).json()
    assert.deepEqual(marketplace.agents.map(agent=>agent.name),[
      '客户销售诊断师','婚车海报设计师','人设塑造','日更神器','AI短视频导演','AI选题生成'
    ])
    const target='admin/agents/copywriter'
    const other='admin/agents/daily-publisher'
    assert.equal((await request(target,undefined,visitor)).status,401)
    for(const slug of ['car-designer','smart-quote','order-assistant','business-analyst','does-not-exist']){
      assert.equal((await request('admin/agents/'+slug,undefined,admin)).status,404)
    }
    const empty=await (await request(target,undefined,admin)).json()
    assert.deepEqual([empty.endpoint,empty.model,empty.hasKey],['','',false])
    assert.match(empty.prompt,/人设塑造专家/)
    const posterAgent=await (await request('admin/agents/poster-designer',undefined,admin)).json()
    assert.ok(posterAgent.prompt.length>8000)
    assert.equal((await (await request('admin/agents/poster-designer',posterAgent,admin)).json()).prompt,posterAgent.prompt)
    assert.equal((await request(target+'/run',{version:empty.version},visitor)).status,401)
    assert.equal((await request(target+'/run',{version:empty.version},admin)).status,400)
    const update={...empty,endpoint:'https://models.example.invalid/v1/chat/completions',model:'example-model',key:'private-test-agent-key',prompt:'测试提示词'}
    assert.equal((await request(target,{...update,endpoint:'http://models.example.invalid'},admin)).status,400)
    const response=await request(target,update,admin)
    assert.equal(response.status,200)
    const updated=await response.json()
    assert.equal(updated.hasKey,true)
    assert.equal(updated.model,'example-model')
    assert.doesNotMatch(JSON.stringify(updated),/private-test-agent-key/)
    assert.equal((await request(target,update,admin)).status,409)
    const untouched=await (await request(other,undefined,admin)).json()
    assert.equal(untouched.hasKey,false)
    assert.equal(untouched.model,'')
    const currentAdvisor=await (await request('admin/advisor',undefined,admin)).json()
    assert.deepEqual(currentAdvisor,saved)
    const cleared=await (await request(target,{...updated,clearKey:true},admin)).json()
    assert.equal(cleared.hasKey,false)
  }finally{
    service.stop()
    await new Promise(r=>app.close(r))
    store.close()
    rmSync(dir,{recursive:true,force:true})
  }
})

test('经营简报依据关注和有效留资给出行动，模型收到的内容只有经营汇总',async()=>{
  const brief=buildBrief({generated:4,leads:2,pending:1,vehicles:[
    {id:'first',name:'测试头车',role:'头车',hasPhoto:true,interested:4,quotes:3,leads:2},
    {id:'second',name:'测试尾车',role:'尾车',hasPhoto:true,interested:8,quotes:1,leads:0}
  ]})
  assert.deepEqual(brief.actions.map(action=>action.id),['follow','expand','photo'])
  assert.match(brief.actions[2].evidence,/8 位展厅访客关注/)
  assert.equal(buildBrief({generated:0,leads:0,pending:0,vehicles:[]}).actions[0].id,'collect')
  const model={ADVISOR_API_URL:'https://example.invalid/v1/chat/completions',ADVISOR_MODEL:'local-test',ADVISOR_API_KEY:'fake-key'}
  const period={start:'2026-12-04',end:'2026-12-10'}
  function reply(action,detail){
    return async(_,options)=>{
      const data=JSON.parse(JSON.parse(options.body).messages[1].content)
      assert.deepEqual(data,{period,...brief})
      return {ok:true,json:async()=>({choices:[{message:{content:JSON.stringify({action,detail})}}]})}
    }
  }
  const detail='主图改成车身完整的斜前方实拍，再补一张车花细节图。'
  assert.deepEqual(await analyzeBrief(brief,period,model,reply('photo',detail)),{action:'photo',detail})
  assert.equal(await analyzeBrief(brief,period,model,reply('invented',detail)),null)
  assert.equal(await analyzeBrief(brief,period,model,reply('photo','已成交 15 单')),null)
})

test('未配置 SMTP 时咨询持久化，重启后投递原报价',async()=>{
  assert.equal(makeMailer({}),null)
  const dir=mkdtempSync(join(tmpdir(),'qinan-mail-'))
  const payload={trip,quote:quote(verified(),fleet,trip),contact:{name:'测试',phone:'13800000000',wechat:'localtest'},preferences:[]}
  const first=createLeads(dir,null)
  const id=first.save('test','hash',payload)
  await first.flush()
  first.close()
  const delivered=[]
  const recovered=createLeads(dir,async(key,body)=>delivered.push({key,body}))
  try{
    await recovered.flush()
    assert.deepEqual(delivered,[{key:id,body:payload}])
  }finally{
    recovered.close()
    rmSync(dir,{recursive:true,force:true})
  }
})
