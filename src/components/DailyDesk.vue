<script setup lang="ts">
import {ref,computed,nextTick} from 'vue'
import {Mic,ArrowUp,LoaderCircle,PenLine} from 'lucide-vue-next'
import {useWork,type Work,type Card} from '../data/agentWork'
import DeskOutput from './DeskOutput.vue'
const props=defineProps<Work>()
const {busy,error,generate}=useWork(props)
const input=ref(''),edit=ref(''),log=ref<HTMLElement>(),done=ref(false)
const turns=ref<{question:string;answer:string}[]>([]),draft=ref<Card[]>([])
const prompts=['今天过得怎么样？有什么开心、委屈，或者特别想聊的一件事？','你最想把这件事讲给谁听？','这件事里，有哪个瞬间让你印象最深？','当时最难做的决定是什么？','后来你是怎么做的？','现在回头看，你最想对他们说什么？']
const question=ref(prompts[0])
const ready=computed(()=>done.value||turns.value.length>=7)
async function send(){
  if(!input.value.trim()||busy.value)return
  const history=[...turns.value,{question:question.value,answer:input.value.trim()}]
  const result= history.length>=7 ? [{title:'素材已齐',body:'这段经历已经记录好了，来整理口播稿吧。'}] :
    await generate('interview',history,()=>[{title:history.length>=prompts.length?'素材已齐':'访谈',body:prompts[history.length]||'素材已经收齐，可以整理口播稿了。'}])
  if(!result)return
  turns.value=history;input.value='';question.value=result[0].body
  done.value=result[0].title==='素材已齐'
  await nextTick()
  if(log.value)log.value.scrollTop=log.value.scrollHeight
}
async function write(){
  const result=await generate('draft',{访谈:turns.value,补充:input.value,上一版:draft.value,修改意见:edit.value},()=>{
    const story=turns.value.filter((_,i)=>i!==1).map(t=>t.answer).join('\n')
    return [{title:'核心感受 / 观点',body:turns.value.at(-1)!.answer},{title:'你的“相”',body:'直视镜头，像和熟人聊天一样，讲到最难忘的画面时停两秒。'},
      {title:'口播草稿 · 原话整理',body:story+(input.value?'\n'+input.value:'')+(edit.value?'\n修改备注：'+edit.value:'')}]
  })
  if(result){draft.value=result;edit.value=''}
}
</script>
<template>
  <fieldset :disabled="busy" class="desk-daily">
    <template v-if="!draft.length">
      <div class="desk-row"><h2>今天，想聊点什么？</h2><small><Mic :size="14"/> 文字访谈 · 已聊 {{turns.length}} 轮</small></div>
      <div ref="log" class="desk-log" role="log">
        <template v-for="(t,i) in turns" :key="i"><p>{{t.question}}</p><p class="mine">{{t.answer}}</p></template>
        <p>{{question}}</p>
      </div>
      <div v-if="!turns.length" class="desk-pills"><button v-for="s in ['今天接亲时，','有位新人问我，','我一直觉得，']" :key="s" @click="input+=s">{{s.slice(0,-1)}}</button></div>
      <form v-if="!ready" class="motor-composer" @submit.prevent="send">
        <textarea v-model="input" maxlength="2500" rows="3" aria-label="访谈回复" placeholder="随便说两句，想到哪儿写到哪儿…" @keydown.enter="e=>{if(!e.shiftKey && !e.isComposing && e.keyCode!==229){e.preventDefault();send()}}"/>
        <button aria-label="发送" :disabled="!input.trim()"><ArrowUp :size="19"/></button>
      </form>
      <button v-if="turns.length" class="motor-primary" @click="write"><PenLine :size="16"/>{{online?'整理成口播稿':'整理原话，预览口播稿'}}</button>
    </template>
    <template v-else>
      <DeskOutput title="今天的口播稿" :cards="draft" :online="online"/>
      <label>哪一句不像你会说的话？<textarea v-model.trim="edit" maxlength="1500" placeholder="告诉我想保留什么、修改什么…"/></label>
      <button class="motor-primary" :disabled="!edit" @click="write">{{online?'按意见改稿':'预览修改备注'}}</button>
      <button class="desk-back" @click="draft=[];done=false;question='还有什么细节想补充？'">回到访谈</button>
    </template>
  </fieldset>
  <p v-if="busy" class="desk-wait" role="status"><LoaderCircle class="desk-spin" :size="17"/>正在整理你的故事…</p>
  <p v-if="error" class="admin-error" role="alert">{{error}}</p>
</template>
