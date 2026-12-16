import test from 'node:test'
import assert from 'node:assert/strict'
import {runAgent,initialPrompt} from './agent-work.mjs'

const config={endpoint:'https://model.example.com/v1',model:'test',key:'unit-test'}
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a4xQAAAAASUVORK5CYII='
const image='data:image/png;base64,'+png
const mock=()=>Response.json({data:[{b64_json:png}]})

test('五个工作台带上各自系统提示词，按步骤校验输出，只有图片观察阶段接收截图',async()=>{
  for(const [slug,action,count] of [
    ['sales-advisor','observe',3],['sales-advisor','report',7],['copywriter','profiles',3],
    ['daily-publisher','interview',1],['video-director','scripts',3],['topic-generator','topics',15]
  ]){
    const prompt=initialPrompt(slug)
    assert.ok(prompt.length>1500)
    const photos=action==='observe'?[image]:[]
    const result=await runAgent(slug,{...config,prompt},{action,context:'本轮资料',photos,confirmed:true},[],async(url,options)=>{
      assert.equal(url,config.endpoint+'/chat/completions')
      const {messages}=JSON.parse(options.body)
      assert.deepEqual(messages[0],{role:'system',content:prompt})
      if(photos.length) assert.equal(messages[2].content[1].image_url.url,image)
      else assert.equal(messages[2].content,'本轮资料')
      const cards=Array.from({length:count},()=>({title:'标题',body:'内容'}))
      return Response.json({choices:[{message:{content:JSON.stringify({cards})}}]})
    })
    assert.equal(result.cards.length,count)
  }
  const cfg={...config,prompt:'自定义提示词'}
  await assert.rejects(runAgent('sales-advisor',cfg,{action:'observe',context:'图片',photos:[image]}),/授权|确认/)
  await assert.rejects(runAgent('copywriter',cfg,{action:'report',context:'资料'}),/阶段/)
  await assert.rejects(runAgent('copywriter',cfg,{action:'keywords',context:'资料'},[],async(_url,options)=>{
    assert.equal(JSON.parse(options.body).messages[0].content,cfg.prompt)
    return Response.json({choices:[{message:{content:'{}'}}]})
  }),/不完整/)
})

test('海报工作台按模板切换生图和编辑接口，姓名款不需要婚期，正式邀请函必须提供时间地点',async()=>{
  const cfg={...config,model:'gpt-image-2',prompt:initialPrompt('poster-designer')}
  const data={confirmed:true,template:'convoy',mode:'names',name1:'甲',name2:'乙',head:'one',tail:'two',count:7}
  const vehicles=[{name:'甲车',id:'one',role:'头车'},{name:'乙车',id:'two',role:'跟车'}]
  const result=await runAgent('poster-designer',cfg,data,vehicles,async(url,options)=>{
    assert.equal(url,config.endpoint+'/images/generations')
    const body=JSON.parse(options.body)
    assert.match(body.prompt,/乙车 7 辆/)
    assert.ok(body.prompt.length>12000)
    assert.equal(body.size,'1152x1536')
    return mock()
  })
  assert.equal(result.image,image)
  const photo={...data,mode:'photos',template:'T002',photos:[image,image]}
  await assert.rejects(runAgent('poster-designer',cfg,photo),/开席时间/)
  for(const [template,size] of [['T001','1024x1536'],['T002','1408x1200'],['T003','1008x1792']]){
    const request={...photo,template,time:'12:10',venue:'宴会厅',date:'2027-05-01'}
    await runAgent('poster-designer',cfg,request,[],async(url,options)=>{
      assert.equal(url,config.endpoint+'/images/edits')
      assert.equal(options.body.get('size'),size)
      assert.equal(options.body.getAll('image[]').length,2)
      assert.match(options.body.get('prompt'),/宴会厅/)
      return mock()
    })
  }
})
