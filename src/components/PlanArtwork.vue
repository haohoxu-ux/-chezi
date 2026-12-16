<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CalendarDays, CarFront, Download, MapPin, Route } from 'lucide-vue-next'
import { yuan, type PlanPresentation } from '../data/wedding'
import { groupFleet } from '../data/planVisuals'

const props=defineProps<{plan:PlanPresentation;showPoster?:boolean}>()
const vehicles=computed(()=>groupFleet(props.plan))
const tripStops=computed(()=>[props.plan.trip.from,...(props.plan.trip.stops??[]),props.plan.trip.to].filter(Boolean))
const cover=computed(()=>vehicles.value.find(v=>v.role==='头车')?.photo?.image || '/assets/images/fleet-line.webp')
const source=computed(()=>({self:'自选配车',advisor:'智能诊断',legacy:'历史咨询'})[props.plan.source])
const roadTags=computed(()=>{
  const {town,mountain,highway}=props.plan.trip
  return [town?'途经乡镇':'',mountain?'有山路':'',highway?'走高速':''].filter(Boolean)
})
const posterUrl=ref('')
const posterError=ref(false)
const attempt=ref(0)
watch([()=>props.plan.id,()=>props.showPoster,attempt],async(_,__,cleanup)=>{
  let cancelled=false
  let objectUrl=''
  posterUrl.value=''
  posterError.value=false
  if(!props.showPoster) return
  cleanup(()=>{
    cancelled=true
    if(objectUrl) URL.revokeObjectURL(objectUrl)
  })
  try{
    const {createPlanPoster}=await import('../data/planPoster')
    if(cancelled) return
    const {trip,quote}=props.plan
    const blob=await createPlanPoster(vehicles.value,trip.date,quote.count,quote.preview)
    if(cancelled) return
    objectUrl=URL.createObjectURL(blob)
    posterUrl.value=objectUrl
  }catch{
    if(!cancelled) posterError.value=true
  }
},{immediate:true})
</script>

<template>
<div class="plan-artwork" :class="{'plan-artwork--with-poster':showPoster}">
  <article class="plan-card" aria-label="婚车方案卡">
    <header class="plan-cover">
      <img :src="cover" alt="" decoding="async">
      <div class="plan-cover-content">
        <div class="plan-badges"><span>{{source}}</span><span v-if="plan.quote.preview">试配参考</span></div>
        <h2>婚车方案</h2>
        <p><CarFront :size="17"/> {{plan.quote.count}} 辆婚车</p>
      </div>
      <div class="plan-cover-price">
        <span>{{plan.quote.pending.length?'已知费用小计':'方案参考价'}}</span>
        <strong>{{yuan(plan.quote.total)}}</strong>
      </div>
    </header>

    <div class="plan-card-body">
      <dl class="plan-facts">
        <div><dt><CalendarDays :size="16"/> 婚期</dt><dd>{{plan.trip.date}} <span>{{plan.quote.dateTier || '待核'}}</span></dd></div>
        <div><dt><Route :size="16"/> 往返里程</dt><dd>{{plan.trip.km==null || plan.trip.km===''?'待核':plan.trip.km+' 公里'}}</dd></div>
      </dl>

      <section class="plan-section">
        <h3><CarFront :size="18"/> 婚车搭配</h3>
        <div v-for="vehicle in vehicles" :key="vehicle.id" class="plan-car">
          <div v-if="vehicle.photo" class="plan-car-photo">
            <img :src="vehicle.photo.image" :alt="vehicle.photo.caption" :title="vehicle.photo.caption" loading="lazy">
          </div>
          <div v-else class="plan-car-photo plan-car-placeholder"><CarFront :size="23" aria-hidden="true"/></div>
          <div>
            <p class="plan-car-role">{{vehicle.role}} <span>× {{vehicle.quantity}} 辆</span></p>
            <strong>{{vehicle.name}}</strong>
            <small v-if="vehicle.photo?.caption">{{vehicle.photo.caption}}</small>
            <p v-for="(line,index) in vehicle.lines" :key="index" class="plan-car-breakdown">
              <span>{{line.unit===null?'单价待核':yuan(line.unit)+' / 辆'}} × {{line.quantity}}</span>
              <b>{{line.amount===null?'待核':yuan(line.amount)}}</b>
            </p>
          </div>
        </div>
      </section>

      <section class="plan-section">
        <h3><MapPin :size="18"/> 迎亲路线</h3>
        <ol class="plan-stops"><li v-for="(stop,index) in tripStops" :key="index">{{stop}}</li></ol>
        <p v-if="roadTags.length" class="plan-road">{{roadTags.join(' · ')}}</p>
      </section>

      <section class="plan-section plan-expenses">
        <h3>费用明细</h3>
        <div><span>{{plan.quote.package || '已知车辆费用'}}</span><b>{{yuan(plan.quote.base)}}</b></div>
        <div v-for="(fee,index) in plan.quote.fees" :key="index"><span>{{fee.label}}</span><b>{{yuan(fee.amount)}}</b></div>
        <div v-if="plan.quote.pending.length" class="plan-pending">
          <span>待车队核实</span>
          <ul><li v-for="item in plan.quote.pending" :key="item">{{item}}</li></ul>
        </div>
      </section>

      <footer class="plan-card-footer">
        <span>方案编号 {{plan.id}}</span>
        <span>价格版本 {{plan.quote.version}}</span>
      </footer>
    </div>
  </article>

  <aside v-if="showPoster" class="plan-poster" aria-label="婚车搭配效果海报">
    <h3>搭配效果海报</h3>
    <img v-if="posterUrl" class="plan-poster-image" :src="posterUrl" :alt="vehicles.map(v=>v.name+' '+v.quantity+' 辆').join('、')+'的婚车搭配效果海报'">
    <div v-else class="plan-poster-placeholder">
      <div v-if="posterError" role="alert">海报暂未生成。<button type="button" @click="attempt++">重试</button></div>
      <span v-else role="status">正在生成海报…</span>
    </div>
    <a v-if="posterUrl" class="plan-poster-download" :href="posterUrl" :download="'婚车搭配-'+plan.id.slice(0,8)+'.png'"><Download :size="17"/> 保存海报</a>
  </aside>
</div>
</template>

<style scoped>
.plan-artwork{display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(15px,2.5vw,28px);align-items:start;color:#f9eee5;container-type:inline-size}
.plan-artwork--with-poster{grid-template-columns:minmax(0,1fr) minmax(235px,.46fr)}
.plan-card,.plan-poster{border:1px solid #593c43;border-radius:18px;background:#1d171b;box-shadow:0 13px 32px #26151b18;overflow:hidden}
.plan-cover{position:relative;isolation:isolate;min-height:255px;display:flex;justify-content:space-between;align-items:end;gap:14px;padding:clamp(18px,3vw,34px);background:#3b252a}
.plan-cover::after,.plan-cover>img{position:absolute;inset:0;width:100%;height:100%;z-index:-1}
.plan-cover>img{object-fit:cover;object-position:center 55%}
.plan-cover::after{content:"";background:linear-gradient(0deg,#190f14 1%,#1d1117d9 32%,#1c13164d 73%),linear-gradient(90deg,#22141a6e,transparent 65%)}
.plan-cover-content{min-width:0}
.plan-cover .plan-badges{display:flex;flex-wrap:wrap;gap:7px}
.plan-badges span{border:1px solid #f8d7b18c;border-radius:40px;padding:4px 9px;color:#ffe2bf;background:#2a161a9e;font-size:12px;white-space:nowrap}
.plan-card h2{color:#fff6e9;font:600 clamp(30px,4.2vw,52px)/1.12 var(--serif,serif);margin:10px 0}
.plan-cover-content p,.plan-facts dt,.plan-section h3,.plan-poster-download{display:flex;align-items:center;gap:8px}
.plan-cover-content p{color:#f1d2af;font-size:14px}
.plan-cover-price{display:grid;text-align:right;color:#f7d5aa;min-width:0}
.plan-cover-price span{font-size:12px;white-space:nowrap}
.plan-cover-price strong{font:600 clamp(26px,4vw,52px)/1.17 Georgia,serif;white-space:nowrap;font-variant-numeric:tabular-nums}
.plan-card-body{padding:clamp(17px,2.6vw,28px)}
.plan-facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:0}
.plan-facts>div{border:1px solid #594149;border-radius:10px;background:#2a2025;padding:10px 12px}
.plan-facts dt{font-size:12px;color:#e6bc92}
.plan-facts dd{font-weight:650;font-size:15px;margin:5px 0 0;overflow-wrap:anywhere}
.plan-facts dd span{display:inline-block;color:#e3c0a7;font-size:11px;font-weight:450}
.plan-section{border-top:1px solid #4c373e;margin-top:19px;padding-top:13px}
.plan-section h3,.plan-poster h3{color:#f3d1a8;font:650 16px/1.45 var(--sans,sans-serif);margin:0 0 12px}
.plan-car{display:grid;grid-template-columns:clamp(66px,10vw,115px) minmax(0,1fr);gap:12px;align-items:start;margin-bottom:10px;padding:9px;border-radius:9px;background:#2a2025;overflow-wrap:anywhere}
.plan-car-photo{height:74px;border-radius:6px;overflow:hidden;background:#453238}
.plan-car-photo img{display:block;width:100%;height:100%;object-fit:cover}
.plan-car-placeholder{display:grid;place-items:center;color:#c19d80}
.plan-car-role{font-size:11px;color:#e6bc92}
.plan-car-role span{margin-left:5px}
.plan-car strong{font-size:17px}
.plan-artwork .plan-car small{display:block;color:#cdbab2;font-size:11px}
.plan-car-breakdown,.plan-expenses>div{display:flex;align-items:baseline;justify-content:space-between;gap:8px;font-size:13px}
.plan-car-breakdown{margin-top:4px;color:#e0cdc5}
.plan-car-breakdown b,.plan-expenses b{color:#f5d4af;white-space:nowrap}
.plan-stops{margin:0;padding:0 0 0 14px;list-style:none;overflow-wrap:anywhere}
.plan-stops li{position:relative;border-left:1px solid #98775d;padding:0 0 9px 12px}
.plan-stops li::before{content:"";position:absolute;left:-4px;top:6px;width:7px;height:7px;border-radius:50%;background:#f1cfa8}
.plan-stops li:last-child{border-color:transparent;padding-bottom:0}
.plan-road{margin-top:8px;font-size:12px;color:#d5bfb6}
.plan-expenses>div{margin:5px 0}
.plan-expenses .plan-pending{display:block;margin-top:10px;padding:9px 12px;background:#3b2929;border-radius:7px;color:#f9d7af;overflow-wrap:anywhere}
.plan-pending ul{margin:3px 0;padding-left:19px}
.plan-card-footer{display:grid;gap:4px;margin-top:14px;color:#d0b8ae;font-size:11px;overflow-wrap:anywhere}
.plan-poster{padding:14px}
.plan-poster-image,.plan-poster-placeholder{display:block;width:100%;aspect-ratio:3/4;border-radius:8px;object-fit:contain;background:#2a2025}
.plan-poster-placeholder{display:grid;place-content:center;padding:12px;text-align:center;color:#e5c3a6}
.plan-poster-download{margin-top:12px;justify-content:center;border-radius:8px;padding:10px;color:#27191b;background:#f0cfa9;font-weight:700;text-decoration:none}
.plan-poster-download:hover{background:#f8dfbf}
@container (max-width:650px){.plan-cover{min-height:220px}}
@media(max-width:790px){.plan-artwork--with-poster{grid-template-columns:1fr}.plan-poster{width:min(100%,390px);justify-self:center}.plan-cover{min-height:220px}}
@media(max-width:400px){.plan-cover{gap:6px}.plan-cover-price strong{font-size:24px}.plan-card h2{font-size:29px}.plan-facts>div{padding:8px}}
</style>
