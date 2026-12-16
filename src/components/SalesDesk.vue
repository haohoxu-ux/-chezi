<script setup lang="ts">
import {computed,ref} from 'vue'
import {ArrowRight,FileChartColumn,LoaderCircle,ChevronLeft} from 'lucide-vue-next'
import {useWork,type Work,type Card} from '../data/agentWork'
import DeskPhotos from './DeskPhotos.vue'
import DeskOutput from './DeskOutput.vue'
const props=defineProps<Work>()
const {busy,error,generate}=useWork(props)
const photos=ref<string[]>([]),consent=ref(false),observations=ref<Card[]>([]),report=ref<Card[]>([])
const questions=[
  ['沟通进度','刚加微信','已聊过几句','主动询价','已报价，考虑中','有预订意向'],
  ['车型需求','已指定车型','有大致方向','只问了价格','希望帮忙搭配','暂不清楚'],
  ['预算情况','有明确预算','有大致范围','预算灵活','只询价未透露','暂不清楚'],
  ['主要顾虑','价格较高','对比其他车队','车辆与服务','车型搭配','家人意见','暂不清楚'],
  ['希望重点解决','开场破冰','了解需求','推荐车型','报价与议价','跟进未回复','推动预订']
]
const choices=ref<string[]>([]),note=ref(''),alias=ref('')
const phase=computed(()=>report.value.length?2:observations.value.length?1:0)
async function observe(){
  if(!photos.value.length || (props.online && !consent.value))return
  const result=await generate('observe',{任务:'根据已授权图片提取可见信息'},()=>[
    {title:'图片已选好',body:'本地预览不会识别图片。请在下方补充你了解到的情况，体验报告排版。'}
  ],photos.value,consent.value)
  if(result) observations.value=result
}
const headers=['客户初步画像','客户消费需求分析','客户成交意向判断','客户成交策略','下一步成交行动','专属微信成交话术','AI 军师最终建议']
function sample(){
  const [step,need,budget,obstacle,goal]=choices.value
  const body=[
    '图片线索待确认。'+(note.value?'车队长备注：'+note.value:'暂未补充其他信息。'),
    '车型需求：'+(need||'待确认')+'。预算：'+(budget||'待确认')+'。',
    '当前阶段：'+(step||'待确认')+'。主要顾虑：'+(obstacle||'待确认')+'。意向等级待确认。',
    obstacle==='价格较高'?'把车辆基础价和额外费用分开讲，再比较两种搭配。':'先问清对方最想保留的体验，再用两套实拍作对比。',
    '确认婚期和路线 → 展示搭配 → 核对费用 → 双方确认后再谈预订。',
    '想先看看头车的实拍，还是整队出发的效果？\n您慢慢对比，哪些费用想了解，我可以单独列出来。\n方便把婚期和大致路线发我吗？我帮您核对一下档期。',
    goal?'本次重点是'+goal+'。先确认一个关键问题，等客户反馈后再推进。':'先了解对方最在意的一点，再决定怎么跟进。'
  ]
  return headers.map((title,i)=>({title,body:body[i]}))
}
async function finish(){
  const result=await generate('report',{图片分析:observations.value,沟通情况:Object.fromEntries(questions.map(([q],i)=>[q,choices.value[i]||'待确认'])),补充:note.value},sample)
  if(result) report.value=result.map((c,i)=>({...c,title:headers[i]}))
}
function back(){error.value='';if(report.value.length) report.value=[];else observations.value=[]}
</script>
<template>
  <div class="desk-steps"><span v-for="(s,i) in ['图片线索','补充沟通','成交报告']" :key="s" :class="{active:i<=phase}">{{i+1}} · {{s}}</span></div>
  <fieldset :disabled="busy">
    <template v-if="phase===0">
      <h2>从一张头像，开始了解客户</h2>
      <p>只有微信头像也可以。还可以加上朋友圈截图、婚礼照片，帮助找出客户关心的细节。</p>
      <DeskPhotos v-model="photos" :max="4" label="选择客户图片"/>
      <label>客户备注名（可选，仅用于报告标题）<input v-model.trim="alias" maxlength="32" placeholder="例如，五月婚礼 · 小林"></label>
      <label v-if="online" class="admin-checkbox"><input v-model="consent" type="checkbox">已取得授权，同意将图片发送给当前模型服务商</label>
      <small>请遮挡无关信息。不会从外貌判断性格或财力。</small>
      <button class="motor-primary" :disabled="!photos.length || (online && !consent)" @click="observe">
        {{online?'分析客户图片':'预览诊断流程'}}<ArrowRight :size="17"/>
      </button>
    </template>
    <template v-if="phase===1">
      <DeskOutput title="图片线索" :cards="observations" :online="online"/>
      <h2>你们聊到哪一步了？</h2>
      <p>选你知道的就好。已从图片中确认的信息可以跳过。</p>
      <div v-for="([title,...options],i) in questions" :key="title" class="desk-question">
        <h3>{{title}}</h3><div class="desk-pills">
          <button v-for="item in options" :key="item" :aria-pressed="choices[i]===item" @click="choices[i]=choices[i]===item?'':item">{{item}}</button>
        </div>
      </div>
      <label>补充回答或聊天原话<textarea v-model.trim="note" rows="3" maxlength="4000" placeholder="例如，客户预算 2500 元，想用奔驰做头车，家里还在比较报价…"/></label>
      <button class="motor-primary" @click="finish"><FileChartColumn :size="17"/>{{online?'生成成交诊断报告':'预览示例报告'}}</button>
    </template>
    <DeskOutput v-if="phase===2" :title="'AI 婚车客户成交诊断报告'+(alias?' · '+alias:'')" :cards="report" :online="online" printable/>
    <button v-if="phase" class="desk-back" @click="back"><ChevronLeft :size="16"/>{{phase===1?'重选图片':'修改沟通信息'}}</button>
  </fieldset>
  <p v-if="busy" class="desk-wait" role="status"><LoaderCircle class="desk-spin" :size="18"/>{{phase?'正在整理七项成交建议…':'正在梳理图片线索…'}}</p>
  <p v-if="error" class="admin-error" role="alert">{{error}}</p>
</template>
