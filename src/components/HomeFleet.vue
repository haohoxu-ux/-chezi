<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { catalog, catalogError, loadCatalog, prices, tailCounts, yuan, type Vehicle } from '../data/wedding'

const role=ref<Vehicle['role']>('头车')
const cars=computed(()=>catalog.value?.vehicles.filter(v=>v.role===role.value)??[])
const rail=ref<HTMLElement>()
const first=ref(true),last=ref(true)
let observer:ResizeObserver|undefined
function update(){
  const el=rail.value
  if(!el)return
  first.value=el.scrollLeft<2
  last.value=el.scrollLeft+el.clientWidth>=el.scrollWidth-2
}
function slide(dir:number){
  const el=rail.value
  if(!el || !el.children.length)return
  const width=el.children[0].getBoundingClientRect().width+parseFloat(getComputedStyle(el).gap)
  el.scrollBy({left:width*dir,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
async function browse(next:Vehicle['role']){
  if(next===role.value)return
  role.value=next
  await nextTick()
  rail.value?.scrollTo(0,0)
  update()
}
function rate(v:Vehicle){
  const list=prices(v,v.role==='头车'?1:Math.max(...tailCounts.value))
  const known=list.filter((n):n is number=>n!==null)
  if(!known.length)return '待核价'
  return yuan(Math.min(...known))+(new Set(list).size>1?' 起':'')
}
function backdrop(e:Event){
  const img=e.target as HTMLImageElement
  img.parentElement?.style.setProperty('--photo','url("'+img.src+'")')
}
async function refresh(){
  await loadCatalog()
  if(!cars.value.length && catalog.value?.vehicles.length)role.value=catalog.value.vehicles[0].role
  await nextTick()
  update()
}
onMounted(()=>{
  refresh()
  if(rail.value && 'ResizeObserver' in window){
    observer=new ResizeObserver(update)
    observer.observe(rail.value)
  }
})
onBeforeUnmount(()=>observer?.disconnect())
</script>
<template>
<section id="fleet" class="section showroom" aria-labelledby="showroom-title">
  <div class="wrap reveal">
    <header>
      <div><p class="eyebrow"><i></i> THE FLEET</p><h2 id="showroom-title">选一辆<em>心仪的婚车</em></h2></div>
      <div class="rail-tools">
        <div class="roles" role="group" aria-label="浏览婚车">
          <button v-for="r in (['头车','跟车'] as const)" :key="r" :aria-pressed="role===r" @click="browse(r)">{{r==='头车'?'头车':'尾车'}}</button>
        </div>
        <button class="circle" aria-label="上一款婚车" :disabled="first" @click="slide(-1)"><ChevronLeft :size="18"/></button>
        <button class="circle" aria-label="下一款婚车" :disabled="last" @click="slide(1)"><ChevronRight :size="18"/></button>
      </div>
    </header>
    <div class="showroom-rail" ref="rail" @scroll.passive="update">
      <template v-if="!catalog && !catalogError">
        <div v-for="n in 3" :key="n" class="loading-car" aria-hidden="true">
          <div class="showroom-photo"></div>
          <div class="legend"><div><h3>加载中</h3><p><b>¥</b></p></div></div>
        </div>
      </template>
      <RouterLink v-for="car in cars" :key="car.id" :to="{path:'/fleet',query:{model:car.id}}" class="showroom-item">
        <div class="showroom-photo">
          <img :src="car.image" loading="lazy" decoding="async" :alt="car.caption || car.name" @load="backdrop">
          <span>{{car.status==='试配'?'试配 · ':''}}{{car.caption || (role==='头车'?'头车':'尾车')}}</span>
        </div>
        <div class="legend">
          <div><h3>{{car.name}}</h3><p>单车参考价 <b>{{rate(car)}}</b></p></div>
          <span class="circle"><ArrowUpRight :size="19"/></span>
        </div>
      </RouterLink>
    </div>
    <p v-if="catalogError" role="alert">暂时无法加载车型，<button class="inline-link" @click="refresh">重新加载</button></p>
    <p v-else-if="!cars.length" role="status" :class="{'wedding-sr':!catalog}">{{catalog?'这类车型正在整理中。':'正在加载车型…'}}</p>
    <div class="showroom-end"><p>1 辆头车，搭配 5、7 或 9 辆同款尾车</p><RouterLink to="/fleet" class="inline-link">进入婚车展厅 <ArrowUpRight :size="17"/></RouterLink></div>
  </div>
</section>
</template>
<style scoped>
.showroom{background:linear-gradient(#fff9f1,#f7eee3);color:#3e2721}
.showroom header,.rail-tools,.roles,.legend,.showroom-end{display:flex;align-items:center;justify-content:space-between;gap:10px}
.showroom header{align-items:end;margin-bottom:24px}
h2{margin-top:12px;letter-spacing:0}
em,.legend b{color:#954438}
.roles{background:#f0e4d7;border-radius:32px;gap:2px;padding:4px;margin-right:12px}
.roles button{font-size:14px;padding:10px 23px;border-radius:23px;transition:background .35s,color .35s}
.roles button[aria-pressed=true]{background:#71362e;color:#fff6eb}
.showroom .circle{width:44px;height:44px;flex:none;border-color:#b38b7766;transition:background .3s,color .3s,transform .3s}
.showroom-rail{display:grid;grid-auto-flow:column;grid-auto-columns:calc((100% - 44px)/3);gap:22px;overflow-x:auto;overscroll-behavior-x:contain;scroll-snap-type:x mandatory;scrollbar-width:none;padding-block:10px;min-height:50px}
.showroom-rail::-webkit-scrollbar{display:none}
.showroom-item{display:block;scroll-snap-align:start;min-width:0;animation:arrive .5s both}
.showroom-item:focus-visible{outline-offset:-2px}
.showroom-photo{position:relative;aspect-ratio:1.12;border-radius:15px}
.showroom-photo img{width:100%;height:100%;object-fit:contain;transition:filter .5s}
.showroom-photo span{position:absolute;bottom:12px;left:12px;max-width:90%;padding:6px 12px;border-radius:20px;background:#21120fb0;backdrop-filter:blur(8px);color:white;font-size:12px;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.legend{margin-top:18px}
.loading-car .legend{visibility:hidden}
.legend h3{font-size:clamp(19px,2vw,32px);overflow-wrap:anywhere}
.legend p{font-size:12px;color:#735d53;margin-top:7px}
.legend b{font-size:17px;margin-left:5px;font-weight:550}
.showroom-end{border-top:1px solid #b38b7744;margin-top:26px;padding-top:19px;color:#755f53;font-size:14px}
.showroom-end a{color:#74392f;font-size:14px}
@media(hover:hover){
 .showroom-item:hover .circle,.rail-tools button.circle:enabled:hover{background:#71362e;color:white;transform:translateY(-3px)}
 .showroom-item:hover img{filter:brightness(1.1)}
}
@media(max-width:900px){.showroom-rail{gap:16px;grid-auto-columns:calc((100% - 16px)/2)}}
@media(max-width:640px){
  .showroom header,.showroom-end{align-items:start;flex-direction:column;gap:19px;margin-bottom:10px}
  .rail-tools{width:100%}.roles{margin-right:auto}.roles button{padding:9px 19px}
  .showroom-rail{grid-auto-columns:83%;gap:14px;margin-right:-5vw;padding-right:5vw}
  .showroom-photo{aspect-ratio:1/1.06}
  .legend h3{font-size:23px}
  .showroom-end{font-size:13px;gap:10px;margin-top:13px}
}
</style>
