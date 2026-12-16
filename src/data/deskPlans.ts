import type {Card} from './agentWork'
export const planSpecs={
  copywriter:{
    title:'让新人记住怎样的你？',
    hint:'聊聊你的经历和做事原则，先提炼关键词，再一起挑人设。',
    labels:['关键经历','性格特质','你坚持的原则','想吸引的人群','未来目标'],
    examples:['从婚车司机做起，带队跑了八年乡镇接亲','慢热、细心，喜欢提前做准备','答应的事情一定做到','第一次筹备婚礼的本地新人','让新人看完视频愿意找我聊方案'],
    steps:['关键词','三套人设','优势与风险','首选人设'],
    actions:['keywords','profiles','review','recommend']
  },
  'video-director':{
    title:'这条视频，准备怎么拍？',
    hint:'定好观众、时长和风格，拿到三套带机位、台词和情绪提示的分镜脚本。',
    labels:['视频主题或已有口播稿','目标观众','表达风格','视频时长','拍摄目的'],
    examples:['婚车出发前，车队长在检查什么？','正在比较车队的新人','故事化','30 秒','提升信任'],
    steps:['三套脚本','优势与风险','推荐脚本'],
    actions:['scripts','review','recommend']
  },
  'topic-generator':{
    title:'下一批内容，拍给谁看？',
    hint:'从客户常问的问题出发，整理 15 条分类选题，选出最值得先拍的 3 条。',
    labels:['目标人群与困惑','核心领域','你的优势','希望被记住的标签','近期目标'],
    examples:['预算有限，又想接亲有排面的新人','秦安婚车搭配','熟悉乡镇路线，手上有各车型实拍','报价透明的本地车队长','吸引关注'],
    steps:['人群需求','分类选题库','重点选题'],
    actions:['needs','topics','top']
  }
}
export const topicTags=['故事型','干货型','感悟型','争议型','案例型']
const ideas=[
  '清晨五点，第一辆婚车为什么已经到了？','出发前，新郎最牵挂的一件事','接亲那场雨，司机多带了几把伞',
  '6 辆车还是 8 辆车，先数哪些人？','问婚车价格，记得报清这三个信息','头车鲜花怎样和手捧花搭配？',
  '婚车开得慢一点，新人反而更安心','我为什么坚持提前一天核对路线','车队长最怕听到的那句“差不多”',
  '婚车预算应该多留给头车吗？','接亲一定要选全黑车队吗？','选车先看照片还是先比价格？',
  '同一款头车，换两种尾车效果差多少？','村口弯道窄，车队怎么排？','酒店门前只能停三辆车怎么办？'
]
export function samplePlan(action:string,v:string[],previous:Card[][],choice:number):Card[]{
  function one(title:string,body:string){return [{title,body}]}
  switch(action){
    case 'keywords':return one('个人关键词',v[1]+'\n做事原则 · '+v[2]+'\n可以从这段经历说起：'+v[0])
    case 'profiles':return ['接亲路上的细节控','替新人算账的老朋友','跑遍乡镇的车队长'].map((title,i)=>({title,body:[
      '细致、稳妥。用纪实镜头讲出发前的检查。 #接亲准备',
      '直率、实在。用聊天的语气拆开一张报价。 #婚车明白账',
      '亲切、熟路。带观众看不同路线上的小故事。 #本地接亲'
    ][i]}))
    case 'scripts':return ['现场纪实','新人问答','前后对比'].map((title,i)=>({title,body:[
      '开场 · 0–3 秒｜手部特写，压低声线：“都到了，为什么还不走？”',
      '开场 · 0–3 秒｜平视镜头，语气轻松：“新郎刚问了我一个问题。”',
      '开场 · 0–3 秒｜从空车位切到整队全景：“中间这十分钟，发生了什么？”'
    ][i]+'\n中段 · '+v[3]+'内｜围绕「'+v[0]+'」，交替拍车头细节与人物。口播：“车号、路线、第一站，再过一遍。”\n结尾 · 镜头拉远，放慢语速：“都准备好了，去接新娘。”'}))
    case 'review':return previous.at(-1)!.map((c,i)=>({title:c.title,body:['优势 · 细节让人信服。\n风险 · 镜头重复会显得单调。','优势 · 容易回应新人顾虑。\n风险 · 需要真实案例支撑。','优势 · 对比鲜明，容易记住。\n风险 · 需要更多现场素材。'][i]}))
    case 'recommend':return one(previous.at(-2)![choice<0?0:choice].title,'示例建议 · 先选你最容易持续拍摄的方向，结合「'+v[4]+'」观察新人留言。')
    case 'needs':return one(v[0],'预算怎么分、车队怎么搭、当天怎么安排？从「'+v[2]+'」入手回答。')
    case 'topics':return ideas.map((title,i)=>({title,tag:topicTags[Math.floor(i/3)],body:['激发共鸣','吸引关注','建立信任','引发讨论','引导咨询'][Math.floor(i/3)]+' · 面向'+v[0]}))
    default:return [3,5,12].map((i,n)=>({title:previous.at(-1)![i].title,body:['选择数量是新人最先遇到的问题。','花艺对比有直观的画面效果。','用两组实拍就能展示搭配差异。'][n]}))
  }
}
