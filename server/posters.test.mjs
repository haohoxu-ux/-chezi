import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { createApi } from './api.mjs'
import { domestic302Endpoint } from '../pricing/model-compatibility.mjs'

const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4xQAAAAASUVORK5CYII='
const naturalFetch=globalThis.fetch
const mockedImage=()=>new Response(JSON.stringify({data:[{b64_json:png}]}))

test('婚礼海报需本浏览器完成留资，按定制类型调用图像接口且不传留资',async t=>{
  const db=new DatabaseSync(':memory:')
  db.exec('CREATE TABLE leads(id TEXT PRIMARY KEY,request_key TEXT,fingerprint TEXT,payload TEXT,created_at INTEGER)')
  const store={
    db,
    existing(key){return db.prepare('SELECT id FROM leads WHERE request_key=?').get(key)?.id},
    save(key,hash,lead){
      const id=randomUUID()
      db.prepare('INSERT INTO leads VALUES(?,?,?,?,?)').run(id,key,hash,JSON.stringify(lead),Date.now())
      return id
    },
    fingerprint(data){return JSON.stringify(data)},
    async flush(){}
  }
  const password=randomUUID()
  const api=createApi({store,env:{ADMIN_PASSWORD:password}})
  const app=createServer((req,res)=>api.middleware(req,res,()=>res.end()))
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve))
  const root='http://127.0.0.1:'+app.address().port+'/api/'
  const request=(path,body,cookie)=>naturalFetch(root+path,{
    method:body===undefined?'GET':'POST',
    headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},
    body:body===undefined?undefined:JSON.stringify(body)
  })
  const cookie=response=>response.headers.get('set-cookie').split(';')[0]
  const mock=t.mock.method(globalThis,'fetch',mockedImage)
  try{
    const adminCookie=cookie(await request('admin/login',{password}))
    const visitor=cookie(await request('visit',{}))
    const offer={
      key:randomUUID(),source:'self',cart:{head:'s450-head',tails:{'a6-tail':9}},
      trip:{date:'2027-02-02',from:'不公开的接亲地址',to:'路线终点',km:30,town:false,mountain:false,highway:false}
    }
    const plan=await (await request('plans',offer,visitor)).json()
    const endpoint='plans/'+plan.id+'/wedding-poster'
    const names={mode:'names',template:'convoy',name1:'测试新人一',name2:'测试新人二',confirmed:true}
    assert.equal((await request(endpoint,names,visitor)).status,409)
    assert.equal((await request('admin/wedding-poster',undefined,visitor)).status,401)
    assert.equal((await request('leads',{planId:plan.id,contact:{name:'测试客资',phone:'13800000000',wechat:'test-wechat'}},visitor)).status,201)
    assert.equal((await request(endpoint,names,visitor)).status,503)

    const config=await (await request('admin/wedding-poster',undefined,adminCookie)).json()
    assert.equal(config.model,'gpt-image-2')
    assert.match(config.prompt,/喜元素001/)
    const saved=await (await request('admin/wedding-poster',{...config,
      enabled:true,key:'test-key-poster',apiBase:'https://images.example.invalid/v1',
      prompt:'正式海报配置：采用蓝绿色配色。头车{{lead_car}}，尾车数量：{{follow_car_count}}。'
    },adminCookie)).json()
    assert.equal(saved.hasKey,true)
    assert.equal(saved.key,undefined)
    assert.equal((await request(endpoint,names)).status,404)
    assert.equal((await request(endpoint,{...names,confirmed:false},visitor)).status,400)

    const poster=await request(endpoint,names,visitor)
    assert.equal(poster.status,200)
    assert.equal(poster.headers.get('content-type'),'image/png')
    assert.equal(poster.headers.get('cache-control'),'no-store')
    assert.equal(Buffer.from(await poster.arrayBuffer()).toString('base64'),png)
    const [url,params]=mock.mock.calls[0].arguments
    assert.equal(url,'https://images.example.invalid/v1/images/generations')
    const payload=JSON.parse(params.body)
    assert.equal(payload.size,'1152x1536')
    assert.equal(payload.model,'gpt-image-2')
    assert.match(payload.prompt,/正式海报配置：采用蓝绿色配色/)
    assert.match(payload.prompt,/奔驰 S450/)
    assert.match(payload.prompt,/尾车数量：9/)
    assert.match(payload.prompt,/测试新人一/)
    assert.match(payload.prompt,/2027-02-02/)
    assert.doesNotMatch(payload.prompt,/测试客资|13800000000|不公开的接亲地址|路线终点|后期排版/)

    const revised=await (await request('admin/wedding-poster',{...saved,
      prompt:'新版婚礼海报：米白留白，右侧放新人姓名 {{partner_1_name}} 和 {{partner_2_name}}。开席 {{banquet_time}}。'
    },adminCookie)).json()
    assert.notEqual(revised.version,saved.version)

    const img='data:image/png;base64,'+png
    const upload={...names,mode:'photos',template:'T002',photos:[img,img],time:'12:18'}
    assert.equal((await request(endpoint,upload,visitor)).status,400)
    const invitation=await request(endpoint,{...upload,venue:'测试酒店'},visitor)
    assert.equal(invitation.status,200)
    const [editUrl,edit]=mock.mock.calls[1].arguments
    assert.match(editUrl,/\/images\/edits$/)
    assert.equal(edit.body.getAll('image[]').length,2)
    assert.equal(edit.body.get('model'),'gpt-image-2')
    assert.equal(edit.body.get('size'),'1408x1200')
    assert.match(edit.body.get('prompt'),/新版婚礼海报：米白留白，右侧放新人姓名 测试新人一 和 测试新人二。开席 12:18。/)
    assert.match(edit.body.get('prompt'),/测试酒店/)
    assert.doesNotMatch(edit.body.get('prompt'),/正式海报配置|整张图不得绘制|测试客资|不公开的接亲地址/)
    for(const [template,size] of [['T001','1024x1536'],['T003','1008x1792']]){
      assert.equal((await request(endpoint,{...upload,template,venue:'测试酒店'},visitor)).status,200)
      assert.equal(mock.mock.calls.at(-1).arguments[1].body.get('size'),size)
    }

    const bridge={apiBase:'https://api.302ai.cn',model:'gpt-image-2',key:'mock-302-key',version:revised.version}
    assert.equal((await request('admin/wedding-poster/test',bridge,visitor)).status,401)
    mock.mock.mockImplementation(async()=>new Response(JSON.stringify({data:[{id:'gpt-image-2'}]})))
    const connected=await (await request('admin/wedding-poster/test',bridge,adminCookie)).json()
    assert.equal(connected.ok,true)
    assert.equal(mock.mock.calls.at(-1).arguments[0],'https://api.302ai.cn/v1/models')
    assert.equal(mock.mock.calls.at(-1).arguments[1].body,undefined)
    assert.equal((await (await request('admin/wedding-poster',undefined,adminCookie)).json()).version,revised.version)

    const picture='https://file.302ai.cn/gpt/imgs/mock-image.png'
    mock.mock.mockImplementation(async url=>url===picture?
      new Response(Buffer.from(png,'base64')):new Response(JSON.stringify({data:[{url:picture}]})))
    const generated=await (await request('admin/wedding-poster/test',{...bridge,generate:true,template:'T002',prompt:'未保存的海报预览：暖黄色调。'},adminCookie)).json()
    assert.equal(generated.ok,true)
    assert.equal(generated.preview,'data:image/png;base64,'+png)
    const [gatewayUrl,gatewayOptions]=mock.mock.calls.at(-2).arguments
    assert.equal(gatewayUrl,'https://api.302ai.cn/v1/images/generations?response_format=url&async=false')
    assert.equal(gatewayOptions.headers.Authorization,'Bearer mock-302-key')
    assert.match(JSON.parse(gatewayOptions.body).prompt,/未保存的海报预览：暖黄色调/)
    assert.equal(JSON.parse(gatewayOptions.body).size,'1408x1200')
    assert.equal((await (await request('admin/wedding-poster',undefined,adminCookie)).json()).prompt,revised.prompt)
    assert.deepEqual(mock.mock.calls.at(-1).arguments.slice(0,1),[picture])
    assert.equal(mock.mock.calls.at(-1).arguments[1].headers,undefined)

    const advisor=await (await request('admin/advisor',undefined,adminCookie)).json()
    const candidate={...advisor,endpoint:domestic302Endpoint('https://api.302.ai/v1'),model:'mock-chat',key:'mock-advisor-key'}
    const imageCandidate={...candidate,model:'gpt-image-2'}
    const requestsBeforeValidation=mock.mock.calls.length
    for(const path of ['admin/advisor/test','admin/advisor']){
      const rejected=await request(path,imageCandidate,adminCookie)
      assert.equal(rejected.status,400)
      assert.match((await rejected.json()).error,/婚礼海报设置/)
    }
    assert.equal(mock.mock.calls.length,requestsBeforeValidation)
    mock.mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:'{"turns":[]}'}}]})))
    assert.equal((await (await request('admin/advisor/test',candidate,adminCookie)).json()).ok,true)
    const [advisorUrl,advisorOptions]=mock.mock.calls.at(-1).arguments
    assert.equal(advisorUrl,'https://api.302ai.cn/v1/chat/completions')
    assert.equal(JSON.parse(advisorOptions.body).response_format.type,'json_object')
    assert.ok(!JSON.stringify(advisorOptions.body).includes(advisor.prompt))
    assert.equal((await (await request('admin/advisor',undefined,adminCookie)).json()).hasKey,false)
    const savedAdvisor=await (await request('admin/advisor',{...candidate,enabled:true},adminCookie)).json()
    assert.equal(savedAdvisor.endpoint,advisorUrl)
    assert.equal(savedAdvisor.hasKey,true)
    assert.equal((await request('admin/advisor/test',{...savedAdvisor,endpoint:'https://elsewhere.example/v1'},adminCookie)).status,400)
    mock.mock.mockImplementation(async()=>new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({
      turns:[],dialogue:{stage:'date',message:'你好，我是香槟风格的婚车搭配顾问。',question:'你们的婚期定在公历哪一天？'}
    })}}]})))
    const preview=await (await request('admin/advisor/test',{...savedAdvisor,preview:true,prompt:'未保存的自定义顾问试聊。'},adminCookie)).json()
    assert.equal(preview.ok,true)
    assert.match(preview.preview,/香槟风格的婚车搭配顾问/)
    assert.match(JSON.parse(mock.mock.calls.at(-1).arguments[1].body).messages[0].content,/未保存的自定义顾问试聊/)
    assert.equal((await (await request('admin/advisor',undefined,adminCookie)).json()).prompt,savedAdvisor.prompt)
    const realChat=await (await request('advisor',{messages:[{stage:'date',text:'你好，你是谁？'}]},visitor)).json()
    assert.equal(realChat.online,true)
    assert.match(realChat.text,/香槟风格的婚车搭配顾问/)
    assert.ok(JSON.parse(mock.mock.calls.at(-1).arguments[1].body).messages[0].content.startsWith(savedAdvisor.prompt))
  }finally{
    api.stop()
    await new Promise(resolve=>app.close(resolve))
    db.close()
  }
})
