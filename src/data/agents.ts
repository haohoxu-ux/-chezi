import { CalendarDays, CarFront, Clapperboard, Image, LayoutGrid, Lightbulb, Megaphone, MessagesSquare, PenLine } from 'lucide-vue-next'
import type { Component } from 'vue'
import catalog from './marketplace-agents.json'

export const categoryIcons = {
  全部智能体: LayoutGrid,
  销售转化: MessagesSquare,
  婚车设计: CarFront,
  营销推广: Megaphone
} as const
export type AgentCategory=keyof typeof categoryIcons
export const categories=Object.keys(categoryIcons) as AgentCategory[]

interface AgentProfile {
  icon:Component
  skills:string[]
  scene:string
  tasks:string[]
  replies:string[]
}
export type Agent=(typeof catalog)[number] & AgentProfile

const profiles:Record<string,AgentProfile>={
  'sales-advisor':{
    icon:MessagesSquare,
    skills:['客户偏好','沟通风格','成交话术'],scene:'初次接洽、了解顾虑、报价后跟进',
    tasks:['客户朋友圈常晒中式婚礼，第一句怎么聊？','客户看过报价后没回复，微信怎么跟进？'],
    replies:[
      '沟通思路\n可以从中式婚礼的配色聊起，先听听新人的想法，再推荐车型。\n\n开场白\n“您喜欢热闹一点的中式红金，还是简洁一点的红玫瑰？我可以各挑一张头车实拍给您对比。”',
      '微信跟进示例\n“上次您提到想要同色车队，我整理了两组实拍。您更喜欢整齐的全黑，还是浅色花艺的搭配？我按您喜欢的那组继续细化。”\n\n下一步\n收到偏好后再核对日期与路线，避免连续催单。'
    ]
  },
  'poster-designer':{
    icon:Image,
    skills:['姓名定制','照片官宣','婚礼请柬'],scene:'婚车纪念海报、新人官宣、婚礼邀请',
    tasks:['用林宇和苏晴的名字，设计一张婚车海报。','用新人的合照，设计一张中式婚礼请柬。'],
    replies:[
      '姓名海报示例\n林宇 & 苏晴\n“今天，去接我的心上人。”\n\n画面设计\n把两位新人的名字放在米白色画面上方，下方是一列驶过桃花路的婚车，用一条红色缎带从头车花束引向名字。',
      '中式请柬示例\n“吾家有喜，邀你入席。”\n\n画面设计\n左侧放新人合照，右侧用朱红底和烫金字排出两人的姓名、婚期、开席时间和宴会厅。让宾客一眼就能找到时间和地点。'
    ]
  },
  copywriter:{
    icon:PenLine,
    skills:['个人特质','三套人设','定位建议'],scene:'个人品牌定位、短视频账号起步、出镜风格选择',
    tasks:['从我带车队的经历里，找出三个能让新人记住我的特点。','帮我对比三种出镜人设，看看哪一种适合长期做。'],
    replies:[
      '从你最难忘的一次出车聊起。那天发生了什么？你坚持做对了哪件事？',
      '可以从专业讲解、现场纪实和本地故事三个角度入手。你最愿意在镜头前聊什么？'
    ]
  },
  'daily-publisher':{
    icon:CalendarDays,
    skills:['灵感整理','细节提炼','日常故事'],scene:'接亲花絮、客户趣问、车队日常',
    tasks:['今天接亲碰上下雨，司机多带了几把伞，能拍什么？','新人问我为什么要提前踩点，这事怎么讲？'],
    replies:[
      '今天就讲《后备厢里多出的几把伞》\n从打开后备厢的画面开始，讲讲司机为什么想到多带几把伞。最后留一个小细节：车门打开前，伞先撑好了。',
      '今天就讲《导航能带路，为什么还要提前跑一趟？》\n从新人的问题讲起，再拿一处你踩过点的路口举例。头车能拐进去，后面五辆车能不能一起停下？用这个细节讲清提前踩点的用处。'
    ]
  },
  'video-director':{
    icon:Clapperboard,
    skills:['口播分镜','手机机位','画面切换'],scene:'车队长出镜、车型讲解、接亲现场拍摄',
    tasks:['拍一条 15 秒的婚车出发口播，镜头怎么排？','我一个人讲头车花艺，手机放哪儿、怎么切镜头？'],
    replies:[
      '15 秒分镜 · 车队启程\n0–3 秒｜特写，花艺师系好车门的最后一条缎带。\n3–8 秒｜固定低机位，头车缓缓驶过画面。\n8–12 秒｜路边广角，车队依序通过。\n12–15 秒｜定格新娘手捧花，落字幕“今天的目的地，是家”。\n\n口播\n“从第一朵花系好，到最后一辆车跟上，迎亲的仪式已经开始。”',
      '单人拍摄分镜\n① 手机竖拍，支架调到眼睛高度。站在车头旁边看镜头说：“头车的花，越大越好吗？”\n② 单独补拍花束特写，配音讲花材和配色。\n③ 后退几步拍车头全景，让观众看清花束和车身的比例。'
    ]
  },
  'topic-generator':{
    icon:Lightbulb,
    skills:['新人需求','选题清单','标题角度'],scene:'婚车账号选题、系列短视频策划',
    tasks:['围绕客户选婚车时常问的问题列三个选题。','根据一段接亲素材生成三个拍摄选题。'],
    replies:[
      '三个客户决策选题\n① 头尾车型不一样，怎样配才协调？用两张实拍对比。\n② 6 辆和 8 辆怎么选？从乘客和路线讲起。\n③ 一次婚车报价需要哪些信息？展示婚期、往返里程和车型三个输入。',
      '接亲素材的三个选题\n①《头车花怎么选？》从手捧花和头车花的配色讲起。\n②《接亲当天谁来带路？》跟拍车队长核对路线的过程。\n③《怎么拍出车队的气势？》对比同一支车队的低机位和全景画面。'
    ]
  }
}

export const agents:Agent[]=catalog.map(entry=>({...entry,...profiles[entry.slug]}))
export const agentPath = (agent: Agent) => '/agents/' + agent.slug
