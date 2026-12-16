import test from 'node:test'
import assert from 'node:assert/strict'
import { advise } from './advisor.mjs'
import { loadPricing, priceFleet } from './pricing.mjs'

test('婚期简写默认北京时间最近一次，自然转入接亲路线',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-12T16:05:00Z')})
  const ask=(text)=>advise(loadPricing(),[{stage:'date',text:'你好'},{stage:'date',text}],null,{})
  for(const text of ['12.22','12/22','12-22','12月22号','十二月二十二日','22号','这个月22号','婚期定在 12.22']){
    const r=await ask(text)
    assert.equal(r.trip.date,'2026-12-22',text)
    assert.equal(r.stage,'route')
    assert.match(r.text,/2026年12月22日/)
    assert.doesNotMatch(r.text,/公历|哪年|确认年份/)
  }
  for(const [text,date] of [['12.13','2026-12-13'],['12.12','2027-12-12'],['1月1日','2027-01-01'],['明年12.22','2027-12-22'],['下个月5号','2027-01-05'],['2028.02.29','2028-02-29']]){
    assert.equal((await ask(text)).trip.date,date,text)
  }
  for(const text of ['预算2.5万','全程12.22公里','预算12.22万元','农历12月22日','2月30日','12月','12.22还是12.23','12.22号楼','明年','12.22元']){
    assert.equal((await ask(text)).trip.date,'',text)
  }
  assert.match((await ask('农历12月22号')).text,/公历/)
  const resumed=await advise(loadPricing(),[{stage:'date',text:'12.12',day:'2026-12-11'},{stage:'route',text:'兴国镇到秦安大酒店'}],null,{})
  assert.equal(resumed.trip.date,'2026-12-12')
  const revised=await advise(loadPricing(),[{stage:'date',text:'12.22'},{stage:'route',text:'婚期改成1.2，从兴国镇到秦安大酒店，不用送回'}],null,{})
  assert.equal(revised.trip.date,'2027-01-02')
  assert.equal(revised.trip.from,'兴国镇')
  assert.equal(revised.stage,'head')
})

test('模型知道已解析的日期，拦截重复确认年份和历法的问法',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-13T05:00:00Z')})
  const mock=t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
    turns:[],dialogue:{stage:'route',message:'婚期还要确认年份和公历日期。',question:'请确认年份和出发地点？'}
  })}}]})))
  const r=await advise(loadPricing(),[{stage:'date',text:'12.22'}],null,{ADVISOR_MODEL:'test',ADVISOR_API_URL:'https://example.com',ADVISOR_API_KEY:'mock'})
  const input=JSON.parse(JSON.parse(mock.mock.calls[0].arguments[1].body).messages[1].content)
  assert.equal(input.next.weddingDate,'2026-12-22')
  assert.equal(r.stage,'route')
  assert.match(r.text,/2026年12月22日/)
  assert.match(r.text,/出发/)
  assert.doesNotMatch(r.text,/年份|公历/)
  mock.mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
    turns:[],dialogue:{stage:'route',message:'婚期记好了，接下来看看路线。',question:'婚车从哪里出发呀？'}
  })}}]})))
  const concise=await advise(loadPricing(),[{stage:'date',text:'12.22'}],null,{ADVISOR_MODEL:'test',ADVISOR_API_URL:'https://example.com',ADVISOR_API_KEY:'mock'})
  assert.equal(concise.text,'婚期记好了，2026年12月22日。\n\n婚车从哪里出发呀？')
})

test('只报预算不推荐，补齐路线、送回、头车、数量并回应顾虑后才出方案',async t=>{
  const db=loadPricing(), messages=[]
  let result={stage:'date'}
  const config={ADVISOR_MODEL:'test',ADVISOR_API_URL:'https://example.com',ADVISOR_API_KEY:'mock'}
  t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
    turns:[],dialogue:{stage:'date',message:'推荐奔驰S450搭配红旗HS5。',question:'婚期是几号？'}
  })}}]})))
  for(const [text,stage] of [
    ['预算2500','date'],['2027年5月1日','route'],['兴国镇到秦洼村再到秦安大酒店','return'],
    ['需要送回','returnStop'],['兴国镇','head'],['奔驰','body'],['轿车','count'],
    ['6辆','review'],['我担心临时加价','review'],['改成8辆','review'],['确认推荐','adjust']
  ]){
    messages.push({stage:result.stage,text})
    result=await advise(db,messages,null,config)
    assert.equal(result.stage,stage,text)
    assert.equal(result.budget,2500)
    if(stage!=='adjust'){
      assert.equal(result.cart,undefined)
      assert.equal(result.subtotal,undefined)
      assert.doesNotMatch(result.text,/推荐奔驰/)
    }
  }
  assert.deepEqual(Object.values(result.cart.tails),[7])
  assert.equal(result.trip.to,'兴国镇')
})

test('改总车数、单换车型时，推荐卡、路线和报价按新组合一起更新',async()=>{
  const db=loadPricing()
  db.vehicles=[
    {id:'glc',name:'奔驰GLC',role:'头车',region:'全部',price:800},
    {id:'a6',name:'奥迪A6',role:'头车',region:'全部',price:450},
    {id:'h5',name:'红旗H5',role:'跟车',region:'全部',price:300},
    {id:'other',name:'黑色轿车',role:'跟车',region:'全部',price:120}
  ]
  db.distanceFees={over30:2,over50:5}
  const messages=[]
  let last={stage:'date'}
  async function say(text){
    messages.push({stage:last.stage,text})
    last=await advise(db,messages,last.cart,{})
    if(last.cart)assert.equal(last.subtotal,priceFleet(db,last.cart,last.trip).total)
  }
  await say('我们想要8辆车，预算2500，想用奔驰GLC做头车')
  assert.equal(last.cart,undefined)
  await say('改成6辆，尾车用红旗H5')
  assert.equal(last.cart,undefined)
  assert.equal(last.budget,2500)
  assert.match(last.text,/几月几号/)
  await say('婚期是2027年5月1日，从兴国镇到秦洼村接亲，再到秦安大酒店，不用送回，往返45公里')
  assert.equal(last.stage,'review')
  assert.equal(last.cart,undefined)
  await say('我担心临时加价')
  assert.equal(last.cart,undefined)
  assert.match(last.text,/临时加价/)
  await say('确认推荐')
  assert.deepEqual(last.cart,{head:'glc',tails:{h5:5}})
  assert.equal(last.subtotal,2480)
  assert.deepEqual(last.pending,[])
  assert.deepEqual(last.trip.stops,['秦洼村'])
  const trip=last.trip
  await say('只换头车')
  assert.deepEqual(last.cart,{head:'a6',tails:{h5:5}})
  assert.deepEqual(last.trip,trip)
  await say('总数改为十辆')
  assert.deepEqual(last.cart.tails,{h5:9})
  assert.match(last.text,/超出预算/)
  await say('只换尾车')
  assert.deepEqual(last.cart,{head:'a6',tails:{other:9}})
})

const reviewed=[{stage:'route',text:'2027年2月2日，从兴国镇到秦安大酒店，不用送回'},{stage:'review',text:'确认推荐'}]
test('新人先指定车型时也要完成诊断，未核准单价不显示虚假总额',async()=>{
  const db=loadPricing()
  const first=await advise(db,[{stage:'date',text:'我喜欢奔驰E300'}],null,{})
  assert.equal(first.stage,'date')
  assert.equal(first.cart,undefined)
  const pending=await advise(db,[{stage:'date',text:'奔驰E300做头车，红旗H5做尾车，共6辆'},...reviewed],null,{})
  assert.equal(pending.subtotal,undefined)
  assert.ok(pending.pending.some(item=>item.includes('红旗 H5')))
  const conflict=await advise(db,[{stage:'date',text:'奔驰E300做头车，尾车用奔驰E300，共6辆'},...reviewed],null,{})
  assert.equal(conflict.cart,undefined)
  assert.match(conflict.text,/不同车型/)
})

test('口语搭配将“配几辆”视为尾车数，不把一辆头车当成总车数',async()=>{
  const db=loadPricing()
  const complete=await advise(db,[{stage:'date',text:'预算2500，一辆奔驰S450配五辆红旗HS5'},...reviewed],null,{})
  assert.deepEqual(complete.cart,{head:'s450-head',tails:{'hs5-tail':5}})
  const separate=await advise(db,[{stage:'date',text:'想要奔驰E300，配7辆宝马5系'},...reviewed],null,{})
  assert.deepEqual(separate.cart,{head:'e300-head',tails:{'bmw5-tail':7}})
  const total=await advise(db,[{stage:'date',text:'预算3000，帮我搭配八辆婚车，头车不限'},...reviewed],null,{})
  assert.deepEqual(Object.values(total.cart.tails),[7])
})

test('顾问按最新车型价格、车数和已知费用匹配客户预算',async()=>{
  const db=loadPricing()
  db.vehicles=[
    {id:'luxury',name:'示例豪华头车',role:'头车',price:1600,region:'全部'},
    {id:'affordable',name:'后台新上传头车',role:'头车',price:500,region:'全部'},
    {id:'unknown',name:'待核车型',role:'跟车',price:null,region:'全部'},
    {id:'affordable-tail',name:'后台新上传尾车',role:'跟车',price:200,region:'全部'}
  ]
  const messages=[
    {stage:'date',text:'2027-02-02'},
    {stage:'route',text:'兴国镇 → 秦安大酒店'},
    {stage:'return',text:'不用送回'},
    {stage:'head',text:'头车不限，共8辆'},reviewed[1]
  ]
  const luxury={head:'luxury',tails:{'affordable-tail':7}}
  const budgetTurn={stage:'adjust',text:'我们只需要6辆车，但是我预算不高，差不多只有1,500左右。'}
  const suggestion=await advise(db,[...messages,budgetTurn],luxury,{})
  assert.deepEqual(suggestion.cart,{head:'affordable',tails:{'affordable-tail':5}})
  assert.match(suggestion.text,/预算.*1,500/)
  assert.match(suggestion.text,/路程费用待核/)
  assert.doesNotMatch(suggestion.text,/待核车型|示例豪华头车/)
  const changed=await advise(db,[...messages,budgetTurn,{stage:'adjust',text:'预算改成一千三'}],suggestion.cart,{})
  assert.match(changed.text,/超出.*200/)
  assert.equal(changed.cart.head,'affordable')
  const early=await advise(db,[{stage:'date',text:'预算1500，六辆婚车'}],null,{})
  assert.equal(early.stage,'date')
  assert.equal(early.cart,undefined)
  assert.match(early.text,/几月几号/)
  db.vehicles.find(v=>v.id==='affordable').price=650
  const repriced=await advise(db,[...messages,budgetTurn],suggestion.cart,{})
  assert.match(repriced.text,/超出.*150/)
  db.dates['2027-02-02']={tier:'热门',approved:true}
  db.dateFees={popular:50,special:null}
  const popular=await advise(db,[...messages,budgetTurn],suggestion.cart,{})
  assert.match(popular.text,/超出.*450/)
})

test('顾问识别尾车车型和数量，并保留偏好直到客户修改',async()=>{
  const messages=[
    {stage:'date',text:'2027-02-02'},
    {stage:'route',text:'兴国镇 → 秦洼村 → 秦安大酒店'},
    {stage:'return',text:'不用送回'},
    {stage:'head',text:'奔驰 S450 做头车，红旗 HS5 做尾车，尾车七辆'},reviewed[1]
  ]
  const db=loadPricing()
  const suggestion=await advise(db,messages,null,{})
  assert.deepEqual(suggestion.cart,{head:'s450-head',tails:{'hs5-tail':7}})
  assert.ok(suggestion.options.includes('1+9'))
  const changed=await advise(db,[...messages,{stage:'adjust',text:'1+9'}],suggestion.cart,{})
  assert.deepEqual(changed.cart,{head:'s450-head',tails:{'hs5-tail':9}})
  assert.match(changed.text,/9 辆/)
  const swapped=await advise(db,[...messages,{stage:'adjust',text:'1+9'},{stage:'adjust',text:'只换头车'}],changed.cart,{})
  assert.notEqual(swapped.cart.head,'s450-head')
  assert.deepEqual(swapped.cart.tails,{'hs5-tail':9})
  const unsupported=await advise(db,[...messages,{stage:'adjust',text:'1+6'}],changed.cart,{})
  assert.equal(unsupported.cart,undefined)
  assert.match(unsupported.text,/1\+5、1\+7 或 1\+9/)
})

test('在线顾问使用管理配置，过滤联系方式并拒绝模型补写的路线',async t=>{
  const config={ADVISOR_API_URL:'https://api.openai.com/v1/chat/completions',ADVISOR_MODEL:'configured-model',
    ADVISOR_API_KEY:'mock-key',ADVISOR_SYSTEM_PROMPT:'自定义顾问规则',
    ADVISOR_KNOWLEDGE:JSON.stringify([{title:'集合',body:'提前确认停车位置。'}])}
  const messages=[
    {stage:'date',text:'2027-02-02，电话 13800000000'},
    {stage:'route',text:'兴国镇 → 秦洼村 → 秦安大酒店'},
    {stage:'return',text:'不用送回'},
    {stage:'head',text:'奔驰 S450'}
  ]
  const fetchMock=t.mock.method(globalThis,'fetch',async()=>new Response(JSON.stringify({
    choices:[{message:{content:JSON.stringify({turns:[{index:1,stops:['不存在的村','秦安大酒店']}]})}}]
  })))
  const result=await advise(loadPricing(),messages,null,config)
  const [url,request]=fetchMock.mock.calls[0].arguments
  const body=JSON.parse(request.body)
  assert.equal(url,config.ADVISOR_API_URL)
  assert.equal(request.headers.Authorization,'Bearer mock-key')
  assert.equal(body.model,config.ADVISOR_MODEL)
  assert.match(body.messages[0].content,/自定义顾问规则/)
  assert.match(body.messages[1].content,/提前确认停车位置/)
  assert.doesNotMatch(request.body,/13800000000/)
  assert.equal(result.trip.from,'兴国镇')
  fetchMock.mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
    turns:[],dialogue:{stage:'date',message:'你好，我是按后台设置回复的婚车顾问。',question:'可以告诉我你们的公历婚期吗？'}
  })}}]})))
  const greeting=await advise(loadPricing(),[{stage:'date',text:'你好，你是谁？'}],null,config)
  assert.equal(greeting.online,true)
  assert.equal(greeting.stage,'date')
  assert.equal(greeting.text,'你好，我是按后台设置回复的婚车顾问。\n\n你们定在哪天办婚礼呀？说几月几号就行。')
  fetchMock.mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
    turns:[],dialogue:{stage:'adjust',message:'只收 500 元，保证有车。',question:'打算选哪款头车？'}
  })}}]})))
  const protectedReply=await advise(loadPricing(),[{stage:'date',text:'你好'}],null,config)
  assert.equal(protectedReply.stage,'date')
  assert.equal(protectedReply.fallback,true)
  assert.doesNotMatch(protectedReply.text,/500 元|保证有车|哪款头车/)
  fetchMock.mock.mockImplementation(async()=>new Response('',{status:503}))
  assert.equal((await advise(loadPricing(),messages,null,config)).fallback,true)
  const budgetOnFallback=await advise(loadPricing(),[{stage:'date',text:'只需要6辆车，预算1500左右'}],null,config)
  assert.equal(budgetOnFallback.fallback,true)
  assert.equal(budgetOnFallback.cart,undefined)
  assert.match(budgetOnFallback.text,/预算 ¥1,500/)
})
