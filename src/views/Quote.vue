<script setup lang="ts">
import { computed, nextTick, ref, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ArrowRight, MapPin, Plus, X } from 'lucide-vue-next'
import { draft, api, loadCatalog, catalog, catalogError, generatePlan, isAllowedCart, startRevision, applyCart, type Plan } from '../data/wedding'
import PlanArtwork from '../components/PlanArtwork.vue'
import WeddingPosterStudio from '../components/WeddingPosterStudio.vue'

const route=useRoute(), router=useRouter()
const plan=ref<Plan>(), busy=ref(false), error=ref(''), sending=ref(false), leadError=ref('')
const contact=reactive({name:'',phone:'',wechat:'',note:''})
const planId=computed(()=>typeof route.query.plan==='string'?route.query.plan:'')
const trip=computed(()=>draft.trip)
const valid=computed(()=>isAllowedCart(draft.cart) && trip.value.date && trip.value.from.trim() && trip.value.to.trim())
const backPath=computed(()=>(plan.value?.source || draft.source)==='advisor'?'/advisor':'/fleet')
watch(planId,async(id,_,cleanup)=>{
  let active=true
  cleanup(()=>{active=false})
  plan.value=undefined;error.value='';busy.value=true;leadError.value=''
  try{
    if(!id) await loadCatalog()
    else {
      const saved=await api<Plan>('plans/'+encodeURIComponent(id))
      if(active) plan.value=saved
    }
  }catch(e){if(active) error.value=(e as Error).message}
  finally{if(active) busy.value=false}
},{immediate:true})
async function generate(){
  if(busy.value || !valid.value) return
  busy.value=true;error.value=''
  try{
    const saved=await generatePlan()
    await router.push({path:'/quote',query:{plan:saved.id}})
    window.scrollTo({top:0})
  }catch(e){error.value=(e as Error).message}
  finally{busy.value=false}
}
async function revise(){
  if(!plan.value) return
  const {cart,source,trip}=plan.value
  applyCart(cart,source)
  draft.trip={...trip,stops:[...trip.stops],km:trip.km ?? ''}
  startRevision()
  await router.push('/quote')
}
async function submit(){
  const current=plan.value
  if(!current || sending.value || current.submitted) return
  sending.value=true;leadError.value=''
  try{
    await api('leads',{planId:current.id,contact})
    current.submitted=true
    Object.assign(contact,{name:'',phone:'',wechat:'',note:''})
    await nextTick()
    if(plan.value?.id!==current.id) return
    document.getElementById('wedding-poster-title')?.focus({preventScroll:true})
    document.getElementById('wedding-poster-studio')?.scrollIntoView({
      block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'
    })
  }catch(e){leadError.value=(e as Error).message}
  finally{sending.value=false}
}
</script>

<template>
<section class="wedding-page wrap">
  <header class="wedding-heading">
    <div><p class="wedding-kicker">喜元素婚庆车队</p><h1>{{planId?'你的婚车方案':'填写接亲行程'}}</h1>
      <p>{{planId?'查看婚车搭配和报价，提交后可请车队确认档期。':'按当天实际行车顺序填写各站，往返总公里数可以稍后核实。'}}</p>
    </div>
    <RouterLink :to="backPath" class="wedding-link"><ArrowLeft :size="16"/> {{backPath==='/advisor'?'返回顾问':'返回选车'}}</RouterLink>
  </header>
  <p v-if="error" role="alert" class="form-error">{{error}} <RouterLink v-if="planId" to="/fleet" class="wedding-link">重新选车</RouterLink></p>
  <p v-if="busy" role="status">正在处理方案…</p>
  <template v-if="!planId">
    <p v-if="catalogError" role="alert">{{catalogError}} <button @click="loadCatalog">重试</button></p>
    <p v-else-if="catalog && !isAllowedCart(draft.cart)">请先选一辆头车，再配 5、7 或 9 辆与头车不同的同型号尾车。 <RouterLink class="wedding-link" to="/fleet">去选车</RouterLink></p>
    <form v-else-if="catalog" class="wedding-panel trip-panel" @submit.prevent="generate">
      <h2><MapPin :size="21"/> 行程信息</h2>
      <fieldset class="trip-fields" :disabled="busy">
        <label>婚期<input v-model="trip.date" type="date" required></label>
        <label>往返总公里数（选填）<input v-model.number="trip.km" type="number" min="0" max="10000" step="0.01" placeholder="未知可留空"></label>
        <label>出发地<input v-model.trim="trip.from" maxlength="100" required placeholder="村镇、小区或明确地点"></label>
        <label>最后一站<input v-model.trim="trip.to" maxlength="100" required placeholder="酒店或酒席后送达地点"></label>
        <div class="trip-stops">
          <div v-for="(_,i) in trip.stops" :key="i" class="stop-row">
            <label>途经第 {{i+1}} 站<input v-model.trim="trip.stops[i]" maxlength="100" required></label>
            <button type="button" class="circle" :aria-label="'移除第 '+(i+1)+' 站'" @click="trip.stops.splice(i,1)"><X :size="16"/></button>
          </div>
          <button v-if="trip.stops.length<24" type="button" class="wedding-link" @click="trip.stops.push('')"><Plus :size="16"/> 添加途经点</button>
        </div>
        <div class="road-options">
          <label><input v-model="trip.town" type="checkbox"> 途经乡镇</label>
          <label><input v-model="trip.mountain" type="checkbox"> 有山路</label>
          <label><input v-model="trip.highway" type="checkbox"> 走高速</label>
        </div>
      </fieldset>
      <p class="trial-note">往返前 {{catalog.baseKm}} 公里免里程费。30 到 50 公里之间的路程按第一档计费，50 公里以外的路程再按第二档加计。请将需要送回的路段计入总公里数。</p>
      <button class="btn dark" :disabled="busy || !valid">生成婚车方案 <ArrowRight :size="16"/></button>
    </form>
  </template>
  <div v-if="plan">
    <PlanArtwork :plan="plan"/>
    <div class="plan-revise"><button type="button" class="wedding-link" :disabled="sending" @click="revise">修改行程并重新报价</button></div>
    <article v-if="!plan.submitted" class="wedding-panel plan-contact">
      <form class="lead-form" @submit.prevent="submit">
        <h3>请车队联系我</h3>
        <fieldset :disabled="sending">
          <label>姓名<input v-model.trim="contact.name" required maxlength="60" autocomplete="name"></label>
          <label>电话号码<input v-model.trim="contact.phone" required type="tel" pattern="1[3-9][0-9]{9}" maxlength="11" autocomplete="tel-national"></label>
          <label>微信号<input v-model.trim="contact.wechat" required minlength="2" maxlength="80"></label>
          <label>备注（选填）<textarea v-model.trim="contact.note" maxlength="600" rows="2"></textarea></label>
        </fieldset>
        <small>提交后，车队将收到这份方案和你的联系方式，用于本次咨询。</small>
        <p v-if="leadError" role="alert" class="form-error">{{leadError}}</p>
        <button class="btn dark" :disabled="sending">{{sending?'正在提交…':'提交方案，让车队联系我'}}</button>
      </form>
    </article>
    <WeddingPosterStudio v-else :key="plan.id" :plan-id="plan.id" :date="plan.trip.date"
      :vehicle-image="plan.photos?.find(photo=>photo.id===plan?.cart.head)?.image"/>
  </div>
</section>
</template>

<style scoped>
.trip-panel{max-width:48rem}
.trip-panel .btn{margin-top:1rem}
.trip-stops{grid-column:1/-1;display:grid;gap:.8rem}
.stop-row{display:flex;align-items:end;gap:.65rem}
.stop-row label{flex:1}
.plan-revise{margin-block:12px 20px}
.plan-contact{max-width:50rem}
.plan-contact .lead-form{border-top:0;padding-top:0}
</style>
