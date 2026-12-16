<script setup lang="ts">
import { computed,nextTick,onMounted,ref } from 'vue'
import { useRoute,useRouter } from 'vue-router'
import { ArrowRight, Send, RotateCcw, CalendarDays, Route, Wallet } from 'lucide-vue-next'
import { draft,initial,api,catalog,yuan,type Reply,loadCatalog,isAllowedCart,applyCart } from '../data/wedding'
import { findFloralLook } from '../../pricing/floral.mjs'
import FloralPhoto from '../components/FloralPhoto.vue'
const router=useRouter(),input=ref(''),pendingMessage=ref(''),error=ref(''),inputEl=ref<HTMLTextAreaElement>(),chat=ref<HTMLElement>(),confirm=ref<HTMLDialogElement>()
const busy=computed(()=>Boolean(pendingMessage.value))
const route=useRoute()
const floral=computed(()=>findFloralLook(route.query.floral))
const tripIncomplete=computed(()=>!draft.reply.trip?.date || !draft.reply.trip.from || !draft.reply.trip.to)
const examples:Record<string,string>={
  date:'比如，12 月 22 号办婚礼',
  route:'出发地 → 接亲地点 → 婚宴地点',
  return:'酒席结束后还需要送回吗？',
  returnStop:'请输入送回地点',
  head:'说说喜欢的品牌或车型，也可以说不限',
  body:'轿车、SUV 或不限',
  count:'含头车共 6、8 或 10 辆',
  review:'比如，我担心临时加价',
  adjust:'比如，只换头车，或改成 8 辆'
}
const trip=computed(()=>draft.reply.trip)
const stops=computed(()=>[trip.value?.from,...(trip.value?.stops??[]),trip.value?.to].filter(Boolean).join(' → '))
const matchCars=computed(()=>{
  const cart=draft.reply.cart
  if(!cart)return []
  return [[cart.head,1] as const,...Object.entries(cart.tails)].map(([id,quantity])=>{
    const v=catalog.value?.vehicles.find(item=>item.id===id)
    return {id,quantity,name:v?.name || draft.reply.lines?.find(l=>l.id===id)?.name,image:v?.image}
  })
})
const balance=computed(()=>{
  const {subtotal,budget}=draft.reply
  if(subtotal==null || !budget)return ''
  return subtotal>budget?'超出预算 '+yuan(subtotal-budget):(draft.reply.pending?.length?'当前':'')+'预算 '+yuan(budget)+' 内'
})
onMounted(()=>{loadCatalog();scrollChatToEnd()})
async function scrollChatToEnd(keepInput=false){
  await nextTick()
  if(chat.value) chat.value.scrollTop=chat.value.scrollHeight
  if(keepInput && inputEl.value && inputEl.value.getBoundingClientRect().bottom>innerHeight && chat.value && chat.value.getBoundingClientRect().top<innerHeight){
    inputEl.value.scrollIntoView({block:'nearest'})
  }
}
async function send(value:string){
  const text=value.trim()
  if(!text || busy.value) return
  pendingMessage.value=text
  input.value='';error.value=''
  const stage=draft.reply.stage
  const user={role:'user' as const,stage,text}
  const messages=[...draft.messages.filter(m=>m.role==='user').map(({text,stage,day})=>({text,stage,day})),{text,stage}]
  try{
    await scrollChatToEnd(true)
    const current=draft.applied?draft.cart:draft.reply.cart || (draft.cart.head?draft.cart:null)
    const result=await api<Reply>('advisor',{messages,cart:current?.head?current:null,floral:floral.value?.id})
    draft.messages.push({role:'advisor',stage,text:draft.reply.text},{...user,day:result.day})
    draft.reply=result
    if(result.cart) draft.applied=false
  }catch(e){error.value=(e as Error).message;input.value=text}
  finally{
    pendingMessage.value=''
    await scrollChatToEnd(true)
  }
}
function usePlan(){
  const c=draft.reply.cart
  if(!c) return
  if(!isAllowedCart(c)){error.value='车型组合已更新，请重新选择';return}
  applyCart(c,'advisor'); if(draft.reply.trip) Object.assign(draft.trip,draft.reply.trip)
  draft.applied=true;confirm.value?.close();router.push('/quote')
}
function choose(){
  if((draft.cart.head || Object.keys(draft.cart.tails).length) && !draft.applied) confirm.value?.showModal()
  else if(draft.applied) router.push('/quote')
  else usePlan()
}
function reset(){draft.messages=[];draft.reply={...initial};draft.applied=false;error.value='';input.value=''}
function startWith(prefix:string){
  input.value=prefix
  inputEl.value?.focus()
}
function key(event:KeyboardEvent){
  if(event.key==='Enter' && !event.shiftKey && !event.isComposing && event.keyCode!==229){event.preventDefault();send(input.value)}
}
</script>
<template><section class="wedding-page wrap concierge">
<div class="wedding-heading"><div><p class="wedding-kicker">喜元素婚车搭配顾问</p><h1>聊聊我想要的婚礼</h1><p>从婚期、预算或喜欢的车型说起，随时可以调整。</p></div><RouterLink to="/fleet" class="wedding-link">直接去选车 <ArrowRight :size="16"/></RouterLink></div>
<div class="advisor-layout"><div class="chat-panel"><div class="chat-bar"><span><img src="/blossom.svg" width="24" alt=""> 喜元素婚车顾问 <small v-if="draft.reply.online">在线回复</small></span><button v-if="draft.messages.length" :disabled="busy" @click="reset"><RotateCcw :size="14"/> 重新聊</button></div>
<section v-if="floral" class="advisor-floral" aria-label="已选择的头车花艺偏好">
  <FloralPhoto :look="floral"/>
  <div><h2>头车花艺偏好 · {{floral.name}}</h2><p>{{floral.detail}}</p></div>
  <RouterLink to="/#design" class="wedding-link">换个风格</RouterLink>
</section>
<div ref="chat" class="wedding-chat" role="log" aria-label="顾问对话">
  <p v-for="(m,i) in draft.messages" :key="i" class="bubble" :class="m.role">{{m.text}}</p>
  <p v-if="draft.reply.cardMessage!==''" :key="'reply-'+draft.messages.length" class="bubble advisor">{{draft.reply.cardMessage ?? draft.reply.text}}</p>
  <article v-if="draft.reply.cart && !busy" class="car-proposal">
    <header><h2>为你搭配的车队</h2><span>1 + {{matchCars[1]?.quantity}}</span></header>
    <div class="proposal-cars">
      <div v-for="(v,i) in matchCars" :key="v.id">
        <img v-if="v.image" :src="v.image" :alt="v.name">
        <span><small>{{i?'尾车':'头车'}} × {{v.quantity}}</small><b>{{v.name}}</b></span>
      </div>
    </div>
    <p v-if="trip?.date || stops" class="itinerary">{{[trip?.date,stops,trip?.km!=='' && trip?.km!=null?trip.km+' 公里':''].filter(Boolean).join(' · ')}}</p>
    <div class="proposal-price">
      <span>{{draft.reply.pending?.length?'已知费用':'参考报价'}} <b>{{draft.reply.subtotal!=null?yuan(draft.reply.subtotal):'待核价'}}</b></span>
      <strong v-if="balance">{{balance}}</strong>
    </div>
    <p v-if="draft.reply.pending?.length">待核对 · {{draft.reply.pending.join('、')}}</p>
    <button class="btn dark" @click="choose">{{draft.applied?'查看行程':tripIncomplete?'用这套填写行程':'用这套查看报价'}} <ArrowRight :size="16"/></button>
  </article>
  <p v-if="draft.reply.followUp" class="bubble advisor">{{draft.reply.followUp}}</p>
  <template v-if="busy">
    <p class="bubble user">{{pendingMessage}}</p>
    <p class="bubble advisor advisor-thinking">
      <span class="thinking-dots" aria-hidden="true"><span></span><span></span><span></span></span>
      顾问正在思考
    </p>
  </template>
</div>
<div class="chat-options" v-if="!busy"><button v-for="option in draft.reply.options" :key="option" :disabled="busy" @click="send(option)">{{option}}</button><template v-if="!draft.messages.length && !input && !busy">
  <button v-for="start in ['婚期是','我的预算是','我想用的头车是']" :key="start" @click="startWith(start)">{{start}}…</button>
</template></div>
<form class="chat-compose" @submit.prevent="send(input)"><textarea ref="inputEl" v-model="input" :readonly="busy" rows="2" maxlength="500" aria-label="描述你的想法" :placeholder="examples[draft.reply.stage] || '说说你的想法'" @keydown="key"></textarea><button type="submit" :disabled="busy || !input.trim()" aria-label="发送想法"><Send :size="18"/></button></form>
<p class="advisor-hint">{{ draft.reply.stage==='review'?'有顾虑可以继续问，核对无误后点「确认推荐」。':draft.reply.cart?'可以随时说「只换头车」或「改成 8 辆」。':'先了解行程和偏好，等你确认后再推荐车队。' }}</p><p v-if="draft.reply.fallback" class="trial-note">本轮使用本地顾问规则，车型和费用仍按车队配置核算。</p><p v-if="error" role="alert" class="form-error">{{error}}</p></div>
<aside class="advisor-aside">
  <img src="/assets/images/wedding-film.webp" alt="桃花路上的迎亲车队">
  <div>
    <h2>你们的迎亲安排</h2>
    <dl>
      <div><dt><CalendarDays :size="16"/> 婚期</dt><dd>{{trip?.date || '待确认'}}</dd></div>
      <div><dt><Route :size="16"/> 路线</dt><dd>{{stops || '待补充'}}</dd></div>
      <div v-if="draft.reply.budget"><dt><Wallet :size="16"/> 预算</dt><dd>{{yuan(draft.reply.budget)}}</dd></div>
    </dl>
    <RouterLink to="/fleet" class="wedding-link">去婚车展厅 <ArrowRight :size="15"/></RouterLink>
  </div>
</aside></div>
<dialog ref="confirm" class="wedding-dialog"><h2>使用这套搭配？</h2><p>推荐方案将替换已选的婚车，顾问整理的行程会带入方案页面。</p><div class="wedding-actions"><button class="btn dark" @click="usePlan">确认替换</button><button class="btn outline" @click="confirm?.close()">继续考虑</button></div></dialog>
</section></template>

<style scoped>
.concierge{padding-top:clamp(99px,10vw,122px)}
.concierge .wedding-heading{margin-bottom:22px}
.chat-bar span{font-weight:600;color:#6d3229}
.chat-bar button,.advisor-aside dt,.car-proposal header,.proposal-price{display:flex;align-items:center;gap:6px}
.chat-bar small{font-weight:400}
.advisor-aside img{height:auto;aspect-ratio:1.8;object-position:75% center}
.advisor-aside dl{margin:15px 0 0}
.advisor-aside dl div{display:flex;align-items:baseline;gap:14px;padding:13px 0;border-bottom:1px solid var(--line);font-size:14px}
.advisor-aside dt{color:#976452;white-space:nowrap}
.advisor-aside dd{margin:0 0 0 auto;text-align:right;line-height:1.6;overflow-wrap:anywhere}
.wedding-chat{max-height:clamp(380px,53svh,630px);min-height:160px;padding-right:6px;scrollbar-width:thin;scrollbar-color:#dac4b5 transparent}
.chat-compose textarea{scroll-margin-bottom:22px}
.wedding-chat>*{flex-shrink:0}
.car-proposal{background:linear-gradient(140deg,#fbecdf,#fffaf4);padding:18px 20px;border-radius:15px;border:1px solid #ebd2bf;animation:arrive .32s both}
.car-proposal header,.proposal-price{justify-content:space-between;flex-wrap:wrap}
.car-proposal h2{font-size:21px;letter-spacing:0}
.car-proposal header span{font:italic 22px Georgia,serif;color:#904435}
.proposal-cars{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-block:14px}
.proposal-cars>div{display:flex;align-items:center;gap:12px;min-width:0}
.proposal-cars img{width:68px;height:76px;object-fit:cover;border-radius:8px}
.proposal-cars b{display:block;font-size:15px;margin-top:4px;overflow-wrap:anywhere}
.proposal-price{border-top:1px solid #ebd2bf;padding-top:12px;font-size:13px;color:#794237}
.proposal-price b{font-size:22px;margin-left:4px}
.car-proposal p{font-size:12px;line-height:1.6;color:#815e4f;overflow-wrap:anywhere;margin-top:4px}
.car-proposal .itinerary{margin-bottom:12px;font-size:13px}
.car-proposal button{margin-top:14px;width:100%}
.chat-options{margin:3px 0 14px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}
.chat-options button{white-space:nowrap}
.chat-compose{margin-top:10px}
@media(max-width:600px){
  .concierge .wedding-heading{margin-bottom:13px}
  .concierge .chat-panel{padding:15px}
  .wedding-chat{min-height:0;max-height:56svh;padding-right:1px}
  .car-proposal{padding:13px}
  .car-proposal h2{font-size:18px}
  .proposal-cars{grid-template-columns:1fr;gap:7px;margin-block:10px}
  .proposal-cars img{width:45px;height:48px}
  .proposal-cars b{font-size:14px;margin-top:2px}
  .chat-bar span{font-size:14px;gap:5px}
  .chat-bar button{padding-inline:0}
}
@media(max-width:359px){.chat-bar small{display:none}}

.chat-bar small{font-size:11px;color:var(--muted)}
.advisor-thinking{display:inline-flex;align-items:center;gap:10px;color:#73463d;font-size:13px}
.thinking-dots{display:inline-flex;align-items:center;gap:4px}
.thinking-dots span{width:5px;height:5px;border-radius:50%;background:var(--wine);animation:thinking-pulse 1.2s ease-in-out infinite}
.thinking-dots span:nth-child(2){animation-delay:140ms}
.thinking-dots span:nth-child(3){animation-delay:280ms}
@keyframes thinking-pulse{
  0%,60%,100%{opacity:.45;transform:translateY(0)}
  30%{opacity:1;transform:translateY(-3px)}
}
@media(prefers-reduced-motion:reduce){
  .thinking-dots span{animation:none}
}
.advisor-floral{display:flex;gap:12px;align-items:center;margin:0 0 14px;padding:10px;border:1px solid #dfc8bb;border-radius:8px;background:#f5ebe3}
.advisor-floral :deep(.floral-photo){width:72px;flex:none;border-radius:4px}
.advisor-floral h2{font:650 14px/1.45 var(--sans);margin:0 0 3px;color:#67463e}
.advisor-floral p{font:12px/1.55 var(--sans);color:#66554e;margin:0}
.advisor-floral .wedding-link{margin-left:auto;align-self:flex-start;white-space:nowrap}
@media(max-width:430px){
  .advisor-floral{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 8px}
  .advisor-floral .wedding-link{grid-column:2;margin:0;justify-self:start}
}
</style>
