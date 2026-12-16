<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowRight, ChevronLeft, ChevronRight, Check, GalleryVertical, LayoutGrid, Camera, ChevronDown, Maximize2, MessageCircle, Plus, X } from 'lucide-vue-next'
import { catalog, catalogError, loadCatalog, selected, count, subtotal, hasUnknown, draft, prices, selectVehicle, removeVehicle, canPair, tailCounts, setTailCount, yuan, isAllowedCart, type Vehicle } from '../data/wedding'
import { recordVehicleInterest } from '../data/analytics'
import '../salon.css'

const role=ref<Vehicle['role']>('头车')
const notice=ref('')
const route=useRoute()
const featured=computed(()=>catalog.value?.vehicles.find(v=>v.id===route.query.model))
const fleet=computed(()=>{
  const cars=catalog.value?.vehicles.filter(v=>v.role===role.value) || []
  const focus=featured.value
  return focus?.role===role.value ? [focus,...cars.filter(v=>v.id!==focus.id)] : cars
})
const compact=ref(false)
const photoRatios=ref<Record<string,number>>({})
function measurePhoto(id:string,e:Event){
  const img=e.target as HTMLImageElement
  photoRatios.value[id]=Math.max(.66,Math.min(1.55,img.naturalWidth/img.naturalHeight))
}
const rows=computed(()=>Array.from({length:Math.ceil(fleet.value.length/2)},(_,i)=>fleet.value.slice(i*2,i*2+2)))
const head=computed(()=>selected.value.find(v=>v.role==='头车'))
const tail=computed(()=>selected.value.find(v=>v.role==='跟车'))
const slots=computed(()=>[
  {role:'头车' as const,label:'头车',item:head.value,quantity:'1 辆'},
  {role:'跟车' as const,label:'尾车',item:tail.value,quantity:`${draft.tailCount} 辆同型号`}
])
const ready=computed(()=>isAllowedCart(draft.cart))
const summary=ref<HTMLElement>()
const summaryTitle=ref<HTMLElement>()
const fleetTools=ref<HTMLElement>()
const photoDialog=ref<HTMLDialogElement>()
const previewPhoto=ref<Vehicle>()
onMounted(async()=>{
  await loadCatalog()
  if(featured.value){
    role.value=featured.value.role
    recordVehicleInterest(featured.value.id)
  }else if(head.value && !tail.value) role.value='跟车'
})

async function openPhoto(vehicle:Vehicle){
  recordVehicleInterest(vehicle.id)
  previewPhoto.value=vehicle
  await nextTick()
  photoDialog.value?.showModal()
}

const photoIndex=computed(()=>fleet.value.findIndex(v=>v.id===previewPhoto.value?.id))
function stepPhoto(step:number){
  const cars=fleet.value
  if(cars.length>1)openPhoto(cars[(photoIndex.value+step+cars.length)%cars.length])
}
let startX=0,startY=0
function touchStart(e:TouchEvent){
  startX=e.touches[0].clientX
  startY=e.touches[0].clientY
}
function touchEnd(e:TouchEvent){
  const dx=e.changedTouches[0].clientX-startX
  if(!e.touches.length && Math.abs(dx)>50 && Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-startY)*1.5)stepPhoto(dx>0?-1:1)
}
function pickPreview(v:Vehicle,event:MouseEvent){
  photoDialog.value?.close()
  if(!head.value && v.role==='跟车')void browseRole('头车')
  else choose(v,event)
}

function available(v:Vehicle){
  return v.role==='头车' || canPair(draft.cart.head,v.id)
}
function isSelected(v:Vehicle){return selected.value.some(s=>s.id===v.id)}
function label(v:Vehicle){
  if(isSelected(v)) return '已选'
  if(!available(v)) return !head.value?'请先选头车':'与头车同款，请另选'
  return v.role==='头车'?'选为头车':`选用 ${draft.tailCount} 辆`
}
function shownPrices(v:Vehicle){
  return prices(v,v.role==='头车'?1:draft.tailCount)
}
function priceLabel(v:Vehicle){
  const units=shownPrices(v)
  const known=units.filter((n):n is number=>n!==null)
  if(!known.length) return '待车队核价'
  return yuan(Math.min(...known))+(new Set(units).size>1?' 起':'')
}
function jumpTo(section?:HTMLElement,target=section){
  target?.focus({preventScroll:true})
  section?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
}
async function browseRole(next:Vehicle['role']){
  role.value=next
  await nextTick()
  jumpTo(fleetTools.value,fleetTools.value?.querySelector<HTMLButtonElement>('button[aria-pressed=true]') ?? undefined)
}
function removeSelection(slot:Vehicle['role']){
  removeVehicle(slot)
  draft.applied=false
  if(slot==='头车'){
    notice.value=tail.value?'已移除头车，选好新头车后可继续搭配当前尾车。':'已移除头车，请重新选择。'
  }else{
    notice.value=head.value?'已移除尾车，请重新选择。':'已移除尾车，请先选择头车。'
  }
  void browseRole(head.value?'跟车':'头车')
}
function choose(v:Vehicle,event:MouseEvent){
  if(!available(v)) return
  recordVehicleInterest(v.id)
  const priorTail=tail.value
  selectVehicle(v)
  draft.applied=false
  notice.value=ready.value?'车队已配齐，可以填写行程。':
    priorTail && !tail.value?'原尾车与新头车同款，请重新挑选尾车。':'头车已选，请挑选尾车车型和数量。'
  if(v.role==='头车' && !ready.value) void browseRole('跟车')
  if(matchMedia('(prefers-reduced-motion: reduce)').matches || !summary.value || !event.currentTarget) return
  const start=(event.currentTarget as HTMLElement).getBoundingClientRect()
  const target=summary.value.getBoundingClientRect()
  if(target.top>innerHeight || target.bottom<0) return
  const img=new Image()
  img.src=v.image; img.alt=''; img.className='fleet-flight'
  img.style.left=start.left+'px'; img.style.top=start.top+'px'
  document.body.append(img)
  const animation=img.animate([{opacity:1,transform:'scale(1)'},{opacity:0,transform:'translate('+(target.left-start.left+16)+'px,'+(target.top-start.top+30)+'px) scale(.25)'}],{duration:380,easing:'ease-out'})
  animation.onfinish=animation.oncancel=()=>img.remove()
}
function chooseSize(quantity:number){
  if(quantity===draft.tailCount) return
  setTailCount(quantity)
  draft.applied=false
  notice.value=ready.value?`已调整为 1 辆头车和 ${quantity} 辆同型号尾车。`:''
}
</script>
<template>
<section class="wedding-page wrap salon">
  <header class="wedding-heading">
    <div><p class="wedding-kicker">喜元素 001 · 婚车展厅</p><h1>选一辆，<em>去接心爱的人。</em></h1><p>1 辆头车配 5、7 或 9 辆同款尾车，按婚期和路线算价。</p></div>
    <RouterLink to="/advisor" class="wedding-link"><MessageCircle :size="17"/> AI 帮我搭配</RouterLink>
  </header>
  <p v-if="catalogError" class="trial-note" role="alert">{{catalogError}} <button class="wedding-link" @click="loadCatalog">重新加载</button></p>
  <p v-else-if="!catalog" role="status">正在加载车型…</p>
  <template v-else>
    <p v-if="catalog.preview" class="trial-note">试配展厅 · 标注为试配的车型和价格待车队核准，参考图以图注为准。</p>
    <div class="fleet-layout">
      <div>
        <div ref="fleetTools" class="fleet-tools"><div class="choice-tabs" role="group" aria-label="按车辆用途查看">
          <button :aria-pressed="role==='头车'" @click="role='头车'">头车</button>
          <button :aria-pressed="role==='跟车'" @click="role='跟车'">尾车</button>
        </div><small>{{fleet.length}} 款车型</small>
          <button class="view-switch" :aria-label="compact?'切换大图':'切换双列'" @click="compact=!compact">
            <component :is="compact?GalleryVertical:LayoutGrid" :size="16"/>{{compact?'大图':'双列'}}
          </button>
        </div>
        <div v-if="role==='跟车'" class="quick-sizes fleet-size-options" role="group" aria-label="尾车数量">
          <strong>尾车数量</strong>
          <button v-for="quantity in tailCounts" :key="quantity" type="button" :aria-pressed="quantity===draft.tailCount"
            @click="chooseSize(quantity)">{{quantity}} 辆</button>
        </div>
        <p v-if="!fleet.length" class="empty-catalog">车队正在整理这类车型的照片和报价。</p>
        <div class="vehicle-grid" :class="{compact}">
          <div v-for="row in rows" :key="row[0].id" class="car-pair">
          <article v-for="v in row" :key="v.id" :style="{'--weight':photoRatios[v.id] || .8}" class="vehicle-card" :class="{'picked-card':isSelected(v),spotlight:featured===v && !isSelected(v)}">
            <figure class="vehicle-figure">
              <button type="button" class="vehicle-photo" :aria-label="'查看'+v.name+'大图'" @click="openPhoto(v)">
                <img :src="v.image" :alt="v.caption || v.name" :loading="row===rows[0]?'eager':'lazy'" decoding="async" @load="measurePhoto(v.id,$event)">
                <span class="vehicle-photo-zoom" aria-hidden="true"><Maximize2 :size="16"/></span>
              </button>
              <figcaption v-if="v.caption"><Camera :size="13"/>{{v.caption}}</figcaption>
            </figure>
            <div class="vehicle-body">
              <small v-if="featured===v || v.region!=='全部' || v.status==='试配'">{{[featured===v?'首页所看':'',v.region!=='全部'?v.region:'',v.status==='试配'?'试配':''].filter(Boolean).join(' · ')}}</small><h2>{{v.name}}</h2>
              <div class="vehicle-bottom">
                <div><b>{{priceLabel(v)}}</b><small v-if="shownPrices(v).some(n=>n!==null)"> / 辆</small></div>
                <button v-if="role==='跟车' && !head" class="pick-car" @click="browseRole('头车')">先选头车 <ArrowRight :size="14"/></button>
                <button v-else class="pick-car" :disabled="isSelected(v) || !available(v)" :aria-label="v.name+'，'+label(v)" @click="choose(v,$event)">
                  <Check v-if="isSelected(v)" :size="14"/><Plus v-else-if="available(v)" :size="14"/>{{label(v)}}
                </button>
              </div>
              <details v-if="v.unitPrices?.slice(0,v.role==='头车'?1:draft.tailCount).some(n=>n!==null)" class="individual-prices">
                <summary>查看单车价格 <ChevronDown :size="13"/></summary>
                <p>车型基础价 {{v.price===null?'待核':yuan(v.price)+'/辆'}}</p>
                <p v-for="(n,i) in shownPrices(v)" :key="i">第 {{i+1}} 辆 · {{n===null?'待核':yuan(n)}}</p>
              </details>
            </div>
          </article>
          </div>
        </div>
      </div>
      <aside ref="summary" class="fleet-summary wedding-panel" aria-labelledby="fleet-summary-title">
        <h2 id="fleet-summary-title" ref="summaryTitle" tabindex="-1">我的婚车组合</h2>
        <div v-for="slot in slots" :key="slot.role" class="selection-row">
          <img v-if="slot.item" class="slot-img" :src="slot.item.image" alt="">
          <span v-else class="selection-marker" aria-hidden="true">{{slot.label[0]}}</span>
          <div class="selection-details">
            <small>{{slot.label}} · {{slot.quantity}}</small><strong>{{slot.item?.name || '待选择'+slot.label}}</strong>
          </div>
          <div v-if="slot.item" class="selection-actions">
            <button v-if="slot.role==='头车' || head" type="button" class="wedding-link" :aria-label="'更换'+slot.label"
              @click="browseRole(slot.role)">换车</button>
            <button type="button" class="selection-remove" :aria-label="'移除'+slot.label+' '+slot.item.name" :title="'移除'+slot.label"
              @click="removeSelection(slot.role)"><X :size="17" aria-hidden="true"/></button>
          </div>
          <button v-else-if="slot.role==='头车' || head" type="button" class="wedding-link selection-add" :aria-label="'选择'+slot.label"
            @click="browseRole(slot.role)">去选</button>
        </div>
        <div class="quote-total"><span>{{hasUnknown?'已知车辆小计':'车辆基础小计'}}</span><b>{{selected.length?yuan(subtotal):'—'}}</b></div>
        <p class="summary-note" aria-live="polite">{{notice || (ready?`已配齐 ${count} 辆婚车。`:'请选择头车、尾车车型及数量。')}}</p>
        <RouterLink v-if="ready" to="/quote" class="btn dark">填写行程并报价 <ArrowRight :size="16"/></RouterLink>
        <button v-else class="btn dark" disabled>填写行程并报价</button>
        <RouterLink v-if="draft.lastPlanId" :to="{path:'/quote',query:{plan:draft.lastPlanId}}" class="wedding-link previous-plan">查看上次方案</RouterLink>
      </aside>
    </div>
    <div class="mobile-fleet-summary">
      <div class="mobile-fleet-total">
        <small>{{ready?`已配齐 ${count} 辆`:head?'已选头车':tail?'已选尾车':'我的婚车组合'}}</small>
        <strong>{{selected.length?(hasUnknown?'已知 ':'')+yuan(subtotal):'待选车'}}</strong>
      </div>
      <div class="mobile-fleet-actions">
        <button v-if="selected.length" type="button" class="wedding-link" @click="jumpTo(summary,summaryTitle)">查看组合</button>
        <RouterLink v-if="ready" to="/quote" class="btn dark">填写行程 <ArrowRight :size="15"/></RouterLink>
        <button v-else type="button" class="btn outline" @click="browseRole(head?'跟车':'头车')">{{head?'选择尾车':'选择头车'}}</button>
      </div>
    </div>
  </template>
  <dialog ref="photoDialog" class="vehicle-preview salon-preview" @keydown.left.prevent="stepPhoto(-1)" @keydown.right.prevent="stepPhoto(1)" @click.self="photoDialog?.close()" aria-labelledby="vehicle-preview-title" @close="previewPhoto=undefined">
    <div v-if="previewPhoto" class="vehicle-preview-header">
      <h2 id="vehicle-preview-title">{{previewPhoto.name}}</h2>
      <button type="button" class="circle" aria-label="关闭车型大图" autofocus @click="photoDialog?.close()"><X :size="19"/></button>
    </div>
    <figure v-if="previewPhoto" @touchstart.passive="touchStart" @touchend.passive="touchEnd">
      <button class="circle prev" aria-label="上一款" v-if="fleet.length>1" @click="stepPhoto(-1)"><ChevronLeft :size="20"/></button>
      <button class="circle next" aria-label="下一款" v-if="fleet.length>1" @click="stepPhoto(1)"><ChevronRight :size="20"/></button>
      <img :key="previewPhoto.id" :src="previewPhoto.image" :alt="previewPhoto.caption || previewPhoto.name">
      <figcaption>{{photoIndex+1}} / {{fleet.length}}　{{previewPhoto.caption}}</figcaption>
    </figure>
    <div class="preview-choice" v-if="previewPhoto">
      <strong>{{priceLabel(previewPhoto)}} <small> / 辆</small></strong>
      <button class="btn dark" :disabled="isSelected(previewPhoto) || (!!head && !available(previewPhoto))" @click="pickPreview(previewPhoto,$event)">{{label(previewPhoto)}}</button>
    </div>
  </dialog>
</section>
</template>
