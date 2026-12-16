<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Gauge, Search, Check, Save, Menu, X, ExternalLink, Sparkles, Route, Crown, PanelLeftClose, PanelLeftOpen, ArrowDown, ArrowUp, BarChart3, Bell, CalendarDays, CarFront, ChevronDown, ClipboardList, Copy, GripVertical, ImagePlus, Settings, LogOut, Plus, Upload, Boxes } from 'lucide-vue-next'
import { api, TAIL_COUNTS, yuan, type Vehicle, type PlanPresentation, type WeddingDateTier } from '../data/wedding'
import PlanArtwork from '../components/PlanArtwork.vue'
import WeddingCalendar from '../components/WeddingCalendar.vue'
import PosterSettings from '../components/PosterSettings.vue'
import DistanceFeePreview from '../components/DistanceFeePreview.vue'
import OperationsDashboard from '../components/OperationsDashboard.vue'
import AgentMarketplace from '../components/AgentMarketplace.vue'
import WechatNotificationSettings from '../components/WechatNotificationSettings.vue'
import { notificationLabels, type WechatNotification } from '../data/wechatNotifications'
import { domestic302Endpoint,imageModelForAdvisorMessage,isImageOnlyModel } from '../../pricing/model-compatibility.mjs'

type Stock = Vehicle & {status:string;unitPrices:(number|null)[]}
type Fee = {unit:string;value:number|null;approved:boolean}
type DistanceFees = {over30:number|null|'';over50:number|null|''}
type DateFees = {popular:number|null;special:number|null}
type WeddingDay = {tier:WeddingDateTier;approved:boolean}
type Catalog = {version:string;vehicles:Stock[];routes:Record<string,Fee>;dates:Record<string,WeddingDay>;distanceFees:DistanceFees;dateFees:DateFees}
const maxTailCount=TAIL_COUNTS.at(-1)!
type Article = {title:string;body:string;scope:string;source:string;status:string;audience:string}
type Advisor = {version:string;enabled:boolean;model:string;prompt:string;endpoint:string;hasKey:boolean;articles:Article[]}
type Stats = NonNullable<InstanceType<typeof OperationsDashboard>['$props']['stats']>
type PlanFilter = 'all'|'leads'|'pending'
type Row = {id:string;source:PlanPresentation['source'];date:string;total:number;name:string|null;lead_id:string|null;follow_status:string;head:string|null;tail:string|null;count:number|null}
type Detail = Row & {payload:Pick<PlanPresentation,'trip'|'quote'|'photos'>;contact:{name:string;phone:string;wechat:string;note:string;value?:string}|null;note:string;submitted_at:number|null;notification:WechatNotification|null}

const sections = [
  {name:'车队经营',items:[{name:'经营驾驶舱',icon:BarChart3},{name:'方案与客资',icon:ClipboardList},{name:'微信接单提醒',icon:Bell},{name:'车型与报价',icon:CarFront}]},
  {name:'AI 与内容',items:[{name:'诊断顾问设置',icon:Settings},{name:'婚礼海报设置',icon:ImagePlus},{name:'AI 超市',icon:Boxes}]}
] as const
type Tab = typeof sections[number]['items'][number]['name']
const route=useRoute()
const router=useRouter()
const inMarket=computed(()=>route.query.tab==='agents')
const initialTab=route.query.tab
const mobileNav=ref(false), compact=ref(false)
const links:Partial<Record<Tab,string>>={'车型与报价':'fleet','方案与客资':'leads','微信接单提醒':'wechat','诊断顾问设置':'advisor','婚礼海报设置':'poster'}
const currentTab=()=>(Object.keys(links) as Tab[]).find(name=>links[name]===route.query.tab)??'经营驾驶舱'
const tab=ref<Tab>(currentTab())
let linkedPlan=typeof route.query.plan==='string' && /^[a-f0-9-]{36}$/i.test(route.query.plan) && initialTab==='leads'?route.query.plan:''
const checking=ref(true), authed=ref(false), busy=ref(false)
const password=ref(''), error=ref(''), notice=ref('')
const stats=ref<Stats>(), stock=ref<Catalog>(), advisor=ref<Advisor>()
const range=ref('7d'), planFilter=ref<PlanFilter>(initialTab==='leads'?'leads':'all')
const rows=ref<Row[]>([]), total=ref(0), page=ref(1), search=ref(''), weddingDate=ref('')
const detail=ref<Detail>(), follow=ref('待联系'), note=ref('')
const copyStatus=ref('')
const key=ref(''), clearKey=ref(false)
const advisorTest=ref<{ok:boolean;message:string;preview?:string}>()
const testingAdvisor=ref<'connection'|'prompt'|''>('')
const imageModelSelected=computed(()=>isImageOnlyModel(advisor.value?.model))
const advisorDomesticEndpoint=computed(()=>domestic302Endpoint(advisor.value?.endpoint))
watch([()=>advisor.value?.endpoint,()=>advisor.value?.model,()=>advisor.value?.prompt,key,clearKey],()=>{advisorTest.value=undefined})
const calendarMessage=ref(''), calendarError=ref('')
const dateFeeDraft=ref<{popular:number|null|'';special:number|null|''}>({popular:null,special:null})
const markedDates=computed(()=>Object.fromEntries(Object.entries(stock.value?.dates ?? {})
  .filter(([,rule])=>rule.approved && rule.tier!=='普通').map(([date,rule])=>[date,rule.tier])))
const dateFeesChanged=computed(()=>Object.keys(dateFeeDraft.value).some(key=>{
  const field=key as keyof DateFees
  return (dateFeeDraft.value[field]===''?null:dateFeeDraft.value[field])!==stock.value?.dateFees[field]
}))
const vehicles=computed(()=>stock.value?.vehicles || [])
const heads=computed(()=>vehicles.value.filter(v=>v.role==='头车'))
const tails=computed(()=>vehicles.value.filter(v=>v.role==='跟车'))
const vehicleGroups=computed(()=>[
  {role:'头车' as const,label:'头车',items:heads.value},
  {role:'跟车' as const,label:'尾车',items:tails.value}
])
const vehicleKeys=new WeakMap<Stock,number>()
let nextVehicleKey=0
function vehicleKey(vehicle:Stock){
  if(!vehicleKeys.has(vehicle)) vehicleKeys.set(vehicle,++nextVehicleKey)
  return vehicleKeys.get(vehicle)!
}
const checkedIds=ref(new Set<number>())
const pricingTab=ref('车型目录'),vehicleSearch=ref(''),mobileRole=ref<Vehicle['role']>('头车')
const pricingSections=[{title:'车型目录',icon:CarFront},{title:'婚期日历',icon:CalendarDays},{title:'里程与附加费',icon:Route}]
const catalogSnapshot=ref(''),rateSnapshot=ref('')
const rates=computed(()=>JSON.stringify([stock.value?.distanceFees,stock.value?.routes]))
const modelsChanged=computed(()=>!!stock.value && catalogSnapshot.value!==JSON.stringify(vehicles.value))
const ratesChanged=computed(()=>!!stock.value && rateSnapshot.value!==rates.value)
const dirty=computed(()=>modelsChanged.value || ratesChanged.value)
const unsaved=computed(()=>tab.value==='车型与报价' && (dirty.value || dateFeesChanged.value))
function confirmExit(){return !unsaved.value || window.confirm('车型或价格还有未保存的修改。确定放弃并离开吗？')}
function warnExit(e:BeforeUnloadEvent){if(unsaved.value){e.preventDefault();e.returnValue=true}}
onMounted(()=>window.addEventListener('beforeunload',warnExit))
onUnmounted(()=>window.removeEventListener('beforeunload',warnExit))
const needle=computed(()=>vehicleSearch.value.trim().toLowerCase().replace(/\s+/g,''))
const matches=(v:Stock)=>[v.name,v.id].some(value=>value.toLowerCase().replace(/\s+/g,'').includes(needle.value))
const visibleGroups=computed(()=>vehicleGroups.value.map(g=>({...g,items:g.items.filter(matches)})))
const orderChanged=ref(false)
function showPricing(title:string){
  pricingTab.value=title
  notice.value='';error.value=''
  window.scrollTo({top:0,behavior:'instant'})
}
function jumpBrief(){
  document.getElementById('operations-brief-title')?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
}
function checkFields(form:HTMLFormElement){
  const input=form.querySelector<HTMLInputElement>(pricingTab.value==='婚期日历'?'.garage-dates input:invalid':'.garage-list input:invalid,.garage-distance input:invalid')
  if(!input) return true
  const row=input.closest<HTMLElement>('[data-vehicle-row]')
  if(row){
    vehicleSearch.value=''
    mobileRole.value=vehicles.value.find(v=>String(vehicleKey(v))===row.dataset.vehicleRow)?.role??'头车'
    pricingTab.value='车型目录'
    let details=input.closest('details')
    while(details){details.open=true;details=details.parentElement?.closest('details')??null}
  }else pricingTab.value=input.closest('.calendar-settings')?'婚期日历':'里程与附加费'
  void nextTick(()=>input.reportValidity())
  return false
}
const idErrors=computed(()=>{
  const counts=new Map<string,number>()
  for(const vehicle of vehicles.value) counts.set(vehicle.id,(counts.get(vehicle.id) ?? 0)+1)
  const errors=new Map<number,string>()
  for(const vehicle of vehicles.value){
    const id=vehicle.id
    if(!id) errors.set(vehicleKey(vehicle),'请填写车型编号。')
    else if(id.length>64 || !/^[a-z][a-z0-9-]+$/.test(id)){
      errors.set(vehicleKey(vehicle),'请用 2–64 位字符，以小写字母开头，可用小写字母、数字和短横线，例如 s450-head。')
    }else if((counts.get(id) ?? 0)>1){
      errors.set(vehicleKey(vehicle),'编号「'+id+'」已被其他车型使用，请换一个。')
    }
  }
  return errors
})
const visibleIdError=(v:Stock)=>checkedIds.value.has(vehicleKey(v))?idErrors.value.get(vehicleKey(v)):undefined
type Placement = {target:Stock;after:boolean}
const drag=ref<{vehicle:Stock;pointerId:number;x:number;y:number;active:boolean;placement?:Placement}>()
const source=(value:string)=>value==='advisor'?'智能诊断':value==='legacy'?'历史咨询':'自己选车'
const unitOptions:Record<string,string[]>={乡镇:['整单','每台'],山路:['整单','每台'],高速:['整单']}

async function run(action:()=>Promise<void>, success=''){
  if(busy.value) return
  busy.value=true;error.value='';notice.value=''
  try{await action();notice.value=success}
  catch(e){
    error.value=(e as Error).message
    if(error.value==='请先登录管理后台') authed.value=false
  }finally{busy.value=false}
}
async function fetchRows(keepDetail=false){
  const query=new URLSearchParams({q:search.value,date:weddingDate.value,page:String(page.value),filter:planFilter.value})
  const data=await api<{rows:Row[];total:number}>('admin/plans?'+query)
  rows.value=data.rows;total.value=data.total
  if(!keepDetail) detail.value=undefined
}
async function loadStats(period=range.value){
  stats.value=await api<Stats>('admin/stats?range='+period)
  range.value=period
}
function showPlans(filter:PlanFilter,id?:string){return run(async()=>{
  window.scrollTo(0,0)
  tab.value='方案与客资';planFilter.value=filter;page.value=1;search.value='';weddingDate.value=''
  await router.replace({query:{tab:'leads'}})
  await fetchRows()
  if(id) await loadDetail(id)
})}
function changeRange(period:string){
  if(period!==range.value) return run(()=>loadStats(period))
}
async function refresh(){
  if(inMarket.value) return
  if(tab.value==='经营驾驶舱') await loadStats()
  if(tab.value==='车型与报价'){
    const data=await api<Catalog>('admin/catalog')
    data.vehicles.forEach(v=>{v.unitPrices??=[]})
    stock.value=data
    catalogSnapshot.value=JSON.stringify(vehicles.value)
    rateSnapshot.value=rates.value
    checkedIds.value.clear()
    orderChanged.value=false
    dateFeeDraft.value={...data.dateFees}
    calendarMessage.value='';calendarError.value=''
  }
  if(tab.value==='方案与客资'){
    await fetchRows()
    const id=linkedPlan
    linkedPlan=''
    if(id) await loadDetail(id)
  }
  if(tab.value==='诊断顾问设置'){
    advisor.value=await api<Advisor>('admin/advisor')
    key.value='';clearKey.value=false
    advisorTest.value=undefined
  }
}
async function selectTab(next:Tab){
  mobileNav.value=false
  if(busy.value || (next===tab.value && !error.value) || !confirmExit()) return
  if(tab.value==='车型与报价') stock.value=undefined
  if(next==='车型与报价'){pricingTab.value='车型目录';vehicleSearch.value='';mobileRole.value='头车'}
  if(next==='AI 超市'){
    await router.push({query:{tab:'agents'}})
    window.scrollTo(0,0)
    return
  }
  tab.value=next
  await router.replace({query:{tab:links[next]}})
  window.scrollTo(0,0)
  await run(refresh)
}
watch(inMarket, active=>{
  if(!active && authed.value){
    tab.value=currentTab()
    void run(refresh)
  }
})
onMounted(async()=>{
  try{await api('admin/session');authed.value=true;await run(refresh)}
  catch{authed.value=false}
  finally{checking.value=false;if(detail.value) await focusDetail()}
})
function login(){return run(async()=>{
  await api('admin/login',{password:password.value})
  password.value='';authed.value=true
  await refresh()
})}
function logout(){if(!confirmExit())return;mobileNav.value=false;return run(async()=>{
  await api('admin/logout',{})
  authed.value=false;stats.value=undefined;stock.value=undefined;advisor.value=undefined;rows.value=[];detail.value=undefined
  key.value='';clearKey.value=false;tab.value='经营驾驶舱'
  search.value='';weddingDate.value='';planFilter.value='all';page.value=1;copyStatus.value=''
})}
async function addVehicle(role:Vehicle['role']){
  if(!stock.value) return
  const ids=new Set(vehicles.value.map(v=>v.id))
  const prefix=role==='头车'?'head-':'tail-'
  let id:string
  do {
    id=prefix+crypto.getRandomValues(new Uint32Array(1))[0].toString(36)
  } while(ids.has(id))
  const index=stock.value.vehicles.push({id,name:'',role,price:null,unitPrices:[],status:'试配',region:'全部',image:'',caption:''})-1
  await focusVehicle(stock.value.vehicles[index],'name')
}
async function focusVehicle(vehicle:Stock,field:'name'|'id'){
  pricingTab.value='车型目录';vehicleSearch.value='';mobileRole.value=vehicle.role
  await nextTick()
  const key=vehicleKey(vehicle)
  const details=document.getElementById('vehicle-details-'+key) as HTMLDetailsElement|null
  if(details) details.open=true
  await nextTick()
  const input=document.getElementById('vehicle-'+field+'-'+key)
  input?.scrollIntoView({block:'center'})
  input?.focus({preventScroll:true})
}
function removeVehicle(vehicle:Stock){
  if(!stock.value) return
  const index=stock.value.vehicles.indexOf(vehicle)
  if(index<0 || (vehicle.name && !window.confirm('从目录移除「'+vehicle.name+'」？保存后生效。'))) return
  stock.value.vehicles.splice(index,1)
}
function moveVehicle(vehicle:Stock,target:Stock,after:boolean){
  const list=stock.value?.vehicles
  if(!list || busy.value || vehicle===target || vehicle.role!==target.role) return
  const group=vehicle.role==='头车'?heads.value:tails.value
  const from=group.indexOf(vehicle), to=group.indexOf(target)
  if(from<0 || to<0 || from===to+Number(after)-Number(from<to)) return
  list.splice(list.indexOf(vehicle),1)
  list.splice(list.indexOf(target)+Number(after),0,vehicle)
  orderChanged.value=true
}
function beginVehicleDrag(event:PointerEvent,vehicle:Stock){
  if(event.button!==0 || !event.isPrimary || busy.value) return
  const handle=event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  drag.value={vehicle,pointerId:event.pointerId,x:event.clientX,y:event.clientY,active:false}
}
function trackVehicleDrag(event:PointerEvent){
  const current=drag.value
  if(!current || current.pointerId!==event.pointerId) return
  if(!current.active && Math.hypot(event.clientX-current.x,event.clientY-current.y)<7) return
  current.active=true
  const row=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-vehicle-row]')
  const group=current.vehicle.role==='头车'?heads.value:tails.value
  const target=group.find(v=>String(vehicleKey(v))===row?.dataset.vehicleRow)
  current.placement=undefined
  if(!row || !target || target===current.vehicle) return
  const bounds=row.getBoundingClientRect()
  current.placement={target,after:event.clientY>bounds.top+bounds.height/2}
}
function finishVehicleDrag(event:PointerEvent){
  const current=drag.value
  if(!current || current.pointerId!==event.pointerId) return
  trackVehicleDrag(event)
  if(current.placement) moveVehicle(current.vehicle,current.placement.target,current.placement.after)
  drag.value=undefined
}
function changeRole(vehicle:Stock){vehicle.unitPrices=[];void focusVehicle(vehicle,'name')}
async function uploadPhoto(event:Event,vehicle:Stock){
  const input=event.target as HTMLInputElement
  const file=input.files?.[0]
  if(!file) return
  await run(async()=>{
    if(file.size>5*1024*1024) throw new Error('照片超过 5 MB，请选择较小的照片。')
    const response=await fetch('/api/admin/photo',{method:'POST',headers:{'Content-Type':file.type},body:file})
    if(response.status===413) throw new Error('照片过大，请换一张较小的照片重试。')
    const data=await response.json().catch(()=>null)
    if(!response.ok || !data?.image) throw new Error(data?.error || '照片上传失败，请重新选择照片再试。')
    vehicle.image=data.image
    if(!vehicle.caption) vehicle.caption=vehicle.name+'实拍'
  },'照片已上传，请保存车型配置。')
  input.value=''
}
function updateCalendar(path:string, changes:object, message:string){
  return run(async()=>{
    const catalog=stock.value
    if(!catalog) return
    calendarMessage.value='';calendarError.value=''
    try{
      const updated=await api<{version:string;dates?:Catalog['dates'];dateFees?:DateFees}>(path,{...changes,version:catalog.version})
      if(updated.dates) catalog.dates=updated.dates
      if(updated.dateFees){
        catalog.dateFees=updated.dateFees
        dateFeeDraft.value={...updated.dateFees}
      }
      catalog.version=updated.version
      calendarMessage.value=message
    }catch(error){
      calendarError.value=(error as Error).message
      throw error
    }
  })
}
function markWeddingDate(date:string,tier:WeddingDateTier){
  return updateCalendar('admin/wedding-date',{date,tier},
    tier==='普通'?date+' 已恢复为普通日期':date+' 已标记为'+tier+'日期')
}
function saveDateFees(){
  const {popular,special}=dateFeeDraft.value
  return updateCalendar('admin/wedding-date-fees',{
    popular:popular===''?null:popular,
    special:special===''?null:special
  },'日期加价已保存。')
}
function saveCatalog(event:Event){
  if(!stock.value || busy.value || !checkFields(event.currentTarget as HTMLFormElement)) return
  if(pricingTab.value==='婚期日历') return saveDateFees()
  const incomplete=vehicles.value.find(v=>!v.name || !v.image || !v.caption)
  if(incomplete){
    error.value='请补全「'+(incomplete.name||'新车型')+'」的车型名称、图片和图片说明。'
    return focusVehicle(incomplete,'name')
  }
  const invalid=vehicleGroups.value.flatMap(group=>group.items).filter(v=>idErrors.value.has(vehicleKey(v)))
  if(invalid.length){
    notice.value=''
    error.value=''
    invalid.forEach(v=>checkedIds.value.add(vehicleKey(v)))
    return focusVehicle(invalid[0],'id')
  }
  return run(async()=>{
    const payload=JSON.parse(JSON.stringify(stock.value)) as Catalog
    for(const v of payload.vehicles){
      if((v.price as unknown)==='') v.price=null
      v.unitPrices=v.unitPrices.map(p=>(p as unknown)===''?null:p)
    }
    for(const r of Object.values(payload.routes)){
      if((r.value as unknown)==='') r.value=null
    }
    for(const key of ['over30','over50'] as const){
      if(payload.distanceFees[key]==='') payload.distanceFees[key]=null
    }
    await api('admin/catalog',payload)
    const fees={...dateFeeDraft.value}
    await refresh()
    dateFeeDraft.value=fees
  },'车型与报价已保存，首页和展厅已更新。')
}
function saveAdvisor(){return run(async()=>{
  if(!advisor.value) return
  advisor.value=await api<Advisor>('admin/advisor',{...advisor.value,key:key.value,clearKey:clearKey.value})
  key.value='';clearKey.value=false
},'诊断顾问配置已保存。')}
function testAdvisor(preview=false){return run(async()=>{
  const current=advisor.value
  if(!current) return
  advisorTest.value=undefined;testingAdvisor.value=preview?'prompt':'connection'
  try{
    advisorTest.value=await api<{ok:boolean;message:string;preview?:string}>('admin/advisor/test',{
      endpoint:current.endpoint,model:current.model,version:current.version,key:key.value,clearKey:clearKey.value,
      ...(preview?{preview,prompt:current.prompt}:{})
    })
  }finally{testingAdvisor.value=''}
})}
async function focusDetail(){
  await nextTick()
  const panel=document.getElementById('plan-detail')
  panel?.scrollIntoView({block:'start'})
  panel?.focus({preventScroll:true})
}
async function loadDetail(id:string){
  detail.value=await api<Detail>('admin/plans/'+id)
  follow.value=detail.value.follow_status
  note.value=detail.value.note
  copyStatus.value=''
  await focusDetail()
}
function retryWechatNotification(){return run(async()=>{
  const plan=detail.value
  if(!plan?.notification || plan.notification.status!=='failed') return
  await api('admin/wechat-notifications/retry',{id:plan.notification.id})
  detail.value=await api<Detail>('admin/plans/'+plan.id)
},'已加入微信提醒重发队列。')}
function openPlan(id:string){return run(()=>loadDetail(id))}
function filterPlans(){page.value=1;return run(()=>fetchRows())}
async function copyWechat(){
  const wechat=detail.value?.contact?.wechat
  if(!wechat) return
  try{
    await navigator.clipboard.writeText(wechat)
    copyStatus.value='微信号已复制'
  }catch{
    copyStatus.value='请选中微信号后手动复制'
  }
}
function saveFollowUp(){return run(async()=>{
  const p=detail.value
  if(!p) return
  detail.value=await api<Detail>('admin/plans/'+p.id,{follow_status:follow.value,note:note.value,previousStatus:p.follow_status,previousNote:p.note})
  const row=rows.value.find(r=>r.id===p.id)
  if(planFilter.value==='pending' && row && detail.value.follow_status==='已联系'){
    if(page.value>1 && rows.value.length===1) page.value--
    await fetchRows(true)
  }else if(row) row.follow_status=detail.value.follow_status
},'跟进记录已保存。')}
</script>

<template>
<div class="fleet-admin" :class="{'admin-shell':authed && !checking && !inMarket,'rail-mini':compact,'admin-auth':!authed && !checking}">
  <p v-if="checking" class="admin-loading" role="status">正在检查登录状态…</p>
  <form v-else-if="!authed" class="admin-box admin-login" @submit.prevent="login">
    <p class="admin-brand"><span class="admin-brand-mark">喜</span> 喜元素 001</p>
    <h1>车队管理后台</h1>
    <label>管理密码<input v-model="password" required type="password" autocomplete="current-password"></label>
    <p v-if="error" class="admin-error" role="alert">{{error}}</p>
    <button :disabled="busy">登录</button>
  </form>
  <AgentMarketplace v-else-if="inMarket" @session-expired="authed=false;error='请先登录管理后台'"
    @exit="router.replace({query:{tab:links[tab]}})"/>
  <template v-else>
    <aside class="admin-sidebar" :class="{'nav-open':mobileNav}" @keydown.esc="mobileNav=false">
      <div class="admin-brand"><span class="admin-brand-mark">喜</span><div><strong>喜元素 001</strong><small>车队管理后台</small></div></div>
      <button class="nav-toggle" aria-label="管理菜单" :aria-expanded="mobileNav" @click="mobileNav=!mobileNav"><component :is="mobileNav?X:Menu" :size="20"/></button>
      <nav class="admin-nav" aria-label="管理功能">
        <div v-for="section in sections" :key="section.name" class="admin-nav-group">
          <span>{{section.name}}</span>
          <button v-for="item in section.items" :key="item.name" :title="item.name" :aria-label="item.name" :aria-current="tab===item.name?'page':undefined" :disabled="busy" @click="selectTab(item.name)">
            <component :is="item.icon" :size="17" aria-hidden="true"/><span>{{item.name}}</span>
          </button>
        </div>
      </nav>
      <button class="rail-toggle" :aria-label="compact?'展开侧栏':'收起侧栏'" @click="compact=!compact"><component :is="compact?PanelLeftOpen:PanelLeftClose" :size="17"/><span>收起侧栏</span></button>
    </aside>
    <div class="admin-workspace">
    <header class="admin-top">
      <div><span class="console-kicker"><Gauge :size="15"/> XIYUANSU 001 &nbsp; / &nbsp; FLEET</span><h1>{{tab}}</h1></div>
      <div class="console-links">
        <button v-if="tab==='经营驾驶舱' && stats" class="brief-shortcut" @click="jumpBrief"><Sparkles :size="16"/> AI 经营简报</button>
        <a href="/" target="_blank" rel="noopener" aria-label="查看客户网站" title="查看客户网站"><ExternalLink :size="16"/><span>客户网站</span></a>
        <button class="admin-secondary" :disabled="busy" aria-label="退出登录" title="退出登录" @click="logout"><LogOut :size="16"/><span>退出登录</span></button>
      </div>
    </header>
    <p v-if="error && (tab!=='车型与报价'||!stock)" class="admin-error" role="alert">{{error}}</p>
    <p v-if="notice && tab!=='车型与报价'" class="admin-notice" role="status">{{notice}}</p>
    <p v-if="busy && tab!=='经营驾驶舱'" role="status" class="admin-working">处理中…</p>
    <OperationsDashboard v-if="tab==='经营驾驶舱'" :stats="stats" :busy="busy" :range="range"
      @range="changeRange" @refresh="run(refresh)" @plans="showPlans($event)" @open="showPlans('pending',$event)"
      @brief-action="$event==='pending'?showPlans('pending'):selectTab('车型与报价')"/>
    <WechatNotificationSettings v-if="tab==='微信接单提醒'" @session-expired="authed=false;error='请先登录管理后台'"
      @open-plan="showPlans('leads',$event)"/>

    <form v-if="tab==='车型与报价' && stock" class="garage" novalidate @submit.prevent="saveCatalog">
      <div class="garage-dock">
        <div class="garage-tools">
          <div class="garage-tabs" role="group" aria-label="报价设置">
            <button v-for="s in pricingSections" :key="s.title" type="button" :aria-pressed="pricingTab===s.title" @click="showPricing(s.title)">
              <component :is="s.icon" :size="16"/>{{s.title}}<i v-if="s.title==='婚期日历'?dateFeesChanged:s.title==='车型目录'?modelsChanged:ratesChanged"/>
            </button>
          </div>
          <button type="submit" :disabled="busy || (pricingTab==='婚期日历'?!dateFeesChanged:!dirty)" class="garage-save">
            <Save :size="16"/>{{pricingTab==='婚期日历'?'保存日期加价':'保存车型与报价'}}
          </button>
        </div>
        <p v-if="error" class="admin-error" role="alert">{{error}}</p>
        <p v-else-if="pricingTab==='婚期日历' && dateFeesChanged" class="garage-changed" role="status">日期加价尚未保存</p>
        <p v-else-if="pricingTab!=='婚期日历' && dirty" class="garage-changed" role="status">{{orderChanged?'顺序已调整':'有未保存的修改'}} · 保存后同步到客户网站</p>
        <p v-else-if="notice && pricingTab!=='婚期日历'" class="garage-done" role="status"><Check :size="15"/>{{notice}}</p>
      </div>
      <fieldset v-show="pricingTab==='车型目录'" class="garage-list" :disabled="busy">
      <div class="garage-search">
        <label><Search :size="17"/><input v-model="vehicleSearch" type="search" aria-label="搜索车型或编号" placeholder="搜索车型或编号" @keydown.enter.prevent></label>
        <small>{{needle?'清空搜索后可调整顺序':'点击价格直接修改基础价，拖动左侧手柄排序'}}</small>
      </div>
      <div class="garage-roles" v-if="!needle">
        <button v-for="g in vehicleGroups" :key="g.role" type="button" :aria-pressed="mobileRole===g.role" @click="mobileRole=g.role">{{g.label}} · {{g.items.length}}</button>
      </div>
      <div class="admin-vehicle-columns">
        <section v-for="group in visibleGroups" :key="group.role" class="admin-vehicle-column" :class="{'role-hidden':group.role!==mobileRole && !needle}" :aria-label="group.label+'车型'">
          <header class="admin-row">
            <h3><component :is="group.role==='头车'?Crown:CarFront" :size="18"/>{{group.label}} <small>{{group.items.length}} 款</small></h3>
            <button class="admin-secondary" type="button" :disabled="busy" @click="addVehicle(group.role)"><Plus :size="16"/> 添加{{group.label}}</button>
          </header>
          <p v-if="!group.items.length" class="admin-help">{{needle?'没有匹配的'+group.label:'还没有'+group.label+'，可添加第一款。'}}</p>
          <article v-for="(v,i) in group.items" :key="vehicleKey(v)" class="admin-vehicle-row"
            :data-vehicle-row="vehicleKey(v)" :class="{
              'vehicle-invalid':visibleIdError(v),
              'vehicle-dragging':drag?.active && drag.vehicle===v,
              'vehicle-drop-before':drag?.placement?.target===v && !drag.placement.after,
              'vehicle-drop-after':drag?.placement?.target===v && drag.placement.after
            }">
            <span class="admin-vehicle-grip" :class="{ 'can-drag':!needle && group.items.length>1 && !busy }" aria-hidden="true"
              @pointerdown="!needle && group.items.length>1 && beginVehicleDrag($event,v)" @pointermove="trackVehicleDrag"
              @pointerup="finishVehicleDrag" @lostpointercapture="drag=undefined"><GripVertical :size="20"/></span>
            <label class="quick-rate" title="修改基础价（元／辆）"><span>¥</span>
              <input type="number" min="0" max="1000000" step="0.01" v-model.number="v.price" :aria-label="(v.name||'新车型')+'基础价（元）'" placeholder="待核" @keydown.enter.prevent="($event.target as HTMLInputElement).blur()">
            </label>
            <div class="admin-vehicle-moves">
              <button type="button" class="admin-secondary" :aria-label="(v.name || '新车型')+'上移'" :disabled="busy || !!needle || i===0"
                @click="moveVehicle(v,group.items[i-1],false)"><ArrowUp :size="15"/></button>
              <button type="button" class="admin-secondary" :aria-label="(v.name || '新车型')+'下移'" :disabled="busy || !!needle || i===group.items.length-1"
                @click="moveVehicle(v,group.items[i+1],true)"><ArrowDown :size="15"/></button>
            </div>
            <details :id="'vehicle-details-'+vehicleKey(v)">
              <summary>
                <img v-if="v.image" :src="v.image" loading="lazy" alt="" class="garage-thumb"><ImagePlus v-else :size="28"/>
                <span class="garage-meta">
                  <span class="admin-vehicle-name">{{v.name || '新车型'}}</span>
                  <small :data-state="v.status">{{v.status}}<template v-if="v.unitPrices.some(p=>p!=null)"> · 单车价</template></small>
                  <span v-if="visibleIdError(v)" class="admin-vehicle-warning">编号有误</span>
                </span>
                <ChevronDown class="garage-chevron" :size="14"/>
              </summary>
              <div class="admin-vehicle-fields">
                <div class="admin-form-grid">
                  <label>车型名称<input :id="'vehicle-name-'+vehicleKey(v)" v-model.trim="v.name" maxlength="80" @focus="vehicleSearch=''"></label>
                  <label>车型编号
                    <input :id="'vehicle-id-'+vehicleKey(v)" v-model.trim="v.id" placeholder="例如 s450-head" maxlength="64"
                      aria-label="车型编号" autocapitalize="none" spellcheck="false" @focus="vehicleSearch=''" :aria-invalid="visibleIdError(v)?'true':undefined"
                      :aria-describedby="'vehicle-id-hint-'+vehicleKey(v)" @blur="checkedIds.add(vehicleKey(v))">
                    <span :id="'vehicle-id-hint-'+vehicleKey(v)" :class="visibleIdError(v)?'admin-vehicle-warning':'admin-help'">
                      {{visibleIdError(v) || '新增车型会自动生成编号，通常无需修改。'}}
                    </span>
                  </label>
                  <label>用途<select v-model="v.role" @change="changeRole(v)"><option>头车</option><option value="跟车">尾车</option></select></label>
                  <label>地区<select v-model="v.region"><option>全部</option><option>县城</option><option>乡镇</option></select></label>
                  
                  <label>状态<select v-model="v.status"><option>试配</option><option>已核准</option><option>下架</option></select></label>
                  <label>图片说明<input v-model.trim="v.caption" maxlength="100"></label>
                </div>
                <label class="model-upload">
                  <img v-if="v.image" :src="v.image" :alt="v.caption" class="admin-photo">
                  <span><Upload :size="16"/> {{v.image?'更换照片':'上传车型照片'}}</span>
                  <small class="admin-help">JPG、PNG 或 WebP，最大 5 MB</small>
                  <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy" @change="uploadPhoto($event,v)">
                </label>
                <details class="garage-units"><summary>按单车设置价格 · {{v.unitPrices.filter(p=>p!=null).length}} 项</summary>
                <p class="admin-help">单车价优先于基础价，留空时沿用基础价。</p>
                <div class="admin-form-grid"><label v-for="n in v.role==='头车'?1:maxTailCount" :key="n">第 {{n}} 辆单车价（元）
                  <input v-model.number="v.unitPrices[n-1]" type="number" min="0" step="0.01" placeholder="沿用基础价">
                </label></div>
                </details>
                <button type="button" class="admin-secondary remove-model" :disabled="busy" @click="removeVehicle(v)">从清单移除</button>
              </div>
            </details>
          </article>
        </section>
      </div>
      </fieldset>
      <section v-show="pricingTab==='婚期日历'" class="admin-box garage-dates">
        <div class="calendar-settings"><h2>婚期日历</h2>
          <p class="admin-help">普通日期不加价。选择标注类型后点击日期，标注会立即保存。再点一次同类型标注可取消。</p>
          <div class="admin-form-grid">
            <label>热门日期加价（元／辆）
              <input v-model.number="dateFeeDraft.popular" type="number" min="0" max="1000000" step="0.01" placeholder="待核" :disabled="busy">
            </label>
            <label>特别热门日期加价（元／辆）
              <input v-model.number="dateFeeDraft.special" type="number" min="0" max="1000000" step="0.01" placeholder="待核" :disabled="busy">
            </label>
          </div>
          <WeddingCalendar :marked-dates="markedDates" :busy="busy" @change="markWeddingDate"/>
          <p v-if="calendarError" class="admin-error" role="alert">{{calendarError}}</p>
          <p v-else-if="calendarMessage" class="admin-help" role="status">{{calendarMessage}}</p>
        </div>
      </section>
      <fieldset v-show="pricingTab==='里程与附加费'" class="admin-box garage-distance" :disabled="busy">
      <h2>往返里程加价</h2>
      <p class="admin-help">前 30 公里按车辆底价。30 到 50 公里之间的路程按第一档计费，超过 50 公里的路程再按第二档计费，两段相加。留空表示待核，填 0 表示该段免里程费。</p>
      <div class="admin-form-grid">
        <label>第一档 · 30–50 公里段（元／辆／公里）
          <input v-model.number="stock.distanceFees.over30" type="number" min="0" max="1000000" step="0.01" placeholder="待核">
        </label>
        <label>第二档 · 超过 50 公里段（元／辆／公里）
          <input v-model.number="stock.distanceFees.over50" type="number" min="0" max="1000000" step="0.01" placeholder="待核">
        </label>
      </div>
      <DistanceFeePreview :rates="stock.distanceFees"/>
      <h2>其他路线附加费</h2>
      <div v-for="(fee,name) in stock.routes" :key="name" class="admin-form-grid admin-config-row">
        <label>{{name}}<input v-model.number="fee.value" type="number" min="0" step="0.01" placeholder="金额"></label>
        <label>计费单位<select v-model="fee.unit"><option v-for="u in unitOptions[name]" :key="u">{{u}}</option></select></label>
        <label class="admin-checkbox"><input v-model="fee.approved" type="checkbox"> 已核准</label>
      </div>
      </fieldset>
    </form>

    <section v-if="tab==='方案与客资'" class="admin-box admin-plans">
      <header class="admin-row"><h2>客户方案</h2><small>共 {{total}} 份匹配方案</small></header>
      <form class="admin-plan-filter" @submit.prevent="filterPlans">
        <label>搜索<input v-model.trim="search" maxlength="100" placeholder="咨询编号、方案编号、姓名、电话或微信"></label>
        <label>跟进筛选<select v-model="planFilter" :disabled="busy" @change="filterPlans"><option value="all">全部方案</option><option value="leads">已留资</option><option value="pending">待跟进</option></select></label>
        <label>婚期<input v-model="weddingDate" type="date"></label>
        <button :disabled="busy">查询</button>
      </form>
      <p v-if="!rows.length && !busy" class="ops-empty">当前没有匹配的方案。</p>
      <div v-else-if="rows.length" class="admin-table-scroll"><table><thead><tr><th>客户</th><th>婚期</th><th>来源</th><th>车辆搭配</th><th>参考报价</th><th>跟进</th><th>详情</th></tr></thead>
        <tbody><tr v-for="row in rows" :key="row.id" :class="{'admin-selected-row':detail?.id===row.id}">
          <td><strong>{{row.name || '未留资'}}</strong></td><td>{{row.date}}</td><td>{{source(row.source)}}</td>
          <td>{{[row.head,row.tail].filter(Boolean).join(' + ') || '—'}}<small v-if="row.count" class="admin-table-count">{{row.count}} 辆</small></td>
          <td>{{yuan(row.total)}}</td><td><span v-if="row.lead_id" class="admin-status" :data-status="row.follow_status">{{row.follow_status}}</span><span v-else>—</span></td>
          <td><button class="admin-secondary" :disabled="busy" @click="openPlan(row.id)">查看方案</button></td>
        </tr></tbody>
      </table></div>
      <div v-if="total>30" class="admin-row admin-pagination"><button class="admin-secondary" :disabled="busy || page===1" @click="page--;run(()=>fetchRows())">上一页</button><small>第 {{page}} 页，共 {{total}} 份</small><button class="admin-secondary" :disabled="busy || page*30>=total" @click="page++;run(()=>fetchRows())">下一页</button></div>
      <article v-if="detail" id="plan-detail" class="admin-record admin-detail" tabindex="-1">
        <header class="admin-row"><h3>方案详情</h3><button class="admin-secondary" @click="detail=undefined">收起详情</button></header>
        <section v-if="detail.contact" class="admin-contact">
          <div><small>客户</small><strong>{{detail.contact.name || '客户'}}</strong></div>
          <div><small>手机号码</small><strong>{{detail.contact.phone || detail.contact.value || '—'}}</strong></div>
          <div><small>微信号</small><strong>{{detail.contact.wechat || '—'}}</strong></div>
          <button v-if="detail.contact.wechat" class="admin-secondary" type="button" @click="copyWechat"><Copy :size="15" aria-hidden="true"/> 复制微信号</button>
          <p v-if="detail.contact.note" class="admin-contact-note">{{detail.contact.note}}</p>
          <p v-if="copyStatus" class="admin-contact-note" role="status">{{copyStatus}}</p>
        </section>
        <p v-else class="admin-help">客户尚未留资。</p>
        <div v-if="detail.notification" class="admin-row admin-wechat-status">
          <div>
            <p>微信提醒 · {{notificationLabels[detail.notification.status]}}</p>
            <small v-if="detail.notification.error">{{detail.notification.error}}</small>
          </div>
          <button v-if="detail.notification.status==='failed'" type="button" class="admin-secondary" :disabled="busy" @click="retryWechatNotification">重发提醒</button>
        </div>
        <form class="admin-follow" @submit.prevent="saveFollowUp">
          <label v-if="detail.contact">跟进状态<select v-model="follow"><option>待联系</option><option>已联系</option><option>待核档</option></select></label>
          <label>内部备注<textarea v-model="note" maxlength="2000" rows="2"></textarea></label>
          <button :disabled="busy">保存跟进</button>
        </form>
        <PlanArtwork :plan="{id:detail.id,source:detail.source,...detail.payload}" show-poster/>
      </article>
    </section>

    <form v-if="tab==='诊断顾问设置' && advisor" class="admin-box" @submit.prevent="saveAdvisor">
      <h2>对话模型 API</h2>
      <p class="admin-help">支持 OpenAI 官方和兼容 Chat Completions 的中转服务。请选择账号已开通、支持 JSON 输出的对话模型，例如 gpt-4o-mini。</p>
      <label class="admin-checkbox"><input v-model="advisor.enabled" type="checkbox"> 启用在线诊断</label>
      <div class="admin-form-grid">
        <div class="admin-service-field">
          <label>API 接口地址<input v-model.trim="advisor.endpoint" type="url" required maxlength="500" :disabled="busy" placeholder="https://api.openai.com/v1/chat/completions"></label>
          <button v-if="advisorDomesticEndpoint" type="button" class="admin-secondary" :disabled="busy" @click="advisor.endpoint=advisorDomesticEndpoint">使用 302.AI 国内节点</button>
        </div>
        <label>对话模型名称<input v-model.trim="advisor.model" required maxlength="150" :disabled="busy" placeholder="例如 gpt-4o-mini"
          :aria-invalid="imageModelSelected?true:undefined" :aria-describedby="imageModelSelected?'advisor-model-error':undefined"></label>
        <label>API 密钥<input v-model.trim="key" type="password" autocomplete="new-password" maxlength="512" :disabled="busy" :placeholder="advisor.hasKey?'已配置，留空保留':'输入服务商的 API Key'"></label>
        <label v-if="advisor.hasKey" class="admin-checkbox"><input v-model="clearKey" type="checkbox" :disabled="!!key || busy"> 清除已配置密钥</label>
      </div>
      <div v-if="imageModelSelected" class="admin-error" role="alert">
        <p id="advisor-model-error">{{imageModelForAdvisorMessage}}</p>
        <button type="button" class="admin-secondary" :disabled="busy" @click="selectTab('婚礼海报设置')">打开婚礼海报设置</button>
      </div>
      <p class="admin-help">系统提示词控制客户看到的顾问话术。车型、路线确认和参考价格由车队规则核验。</p>
      <label>系统提示词<textarea v-model="advisor.prompt" required maxlength="8000" rows="6" :disabled="busy"></textarea></label>
      <div class="admin-row"><h2>顾问知识库</h2><button class="admin-secondary" type="button" @click="advisor.articles.push({title:'',body:'',scope:'',source:'',status:'草稿',audience:'对客'})"><Plus :size="16"/> 新增条目</button></div>
      <p class="admin-help">设为「发布」且可见范围为「对客」的资料会供顾问使用。</p>
      <details v-for="(item,i) in advisor.articles" :key="i" class="admin-record">
        <summary>{{item.title || '新知识条目'}} <small>{{item.status}} · {{item.audience}}</small></summary>
        <div class="admin-form-grid">
          <label>标题<input v-model.trim="item.title" maxlength="120"></label>
          <label>来源<input v-model.trim="item.source" maxlength="200"></label>
          <label>适用范围<input v-model.trim="item.scope" maxlength="200"></label>
          <label>发布状态<select v-model="item.status"><option>草稿</option><option>发布</option><option>下架</option></select></label>
          <label>可见范围<select v-model="item.audience"><option>对客</option><option>内部</option></select></label>
        </div>
        <label>正文<textarea v-model="item.body" rows="4" maxlength="4000"></textarea></label>
        <button class="admin-secondary" type="button" @click="advisor.articles.splice(i,1)">移除条目</button>
      </details>
      <div class="admin-save admin-service-actions">
        <button :disabled="busy || imageModelSelected">保存诊断配置</button>
        <button type="button" class="admin-secondary" :disabled="busy || imageModelSelected" @click="testAdvisor()">{{testingAdvisor==='connection'?'正在测试…':'测试连接'}}</button>
        <button type="button" class="admin-secondary" :disabled="busy || imageModelSelected" @click="testAdvisor(true)">{{testingAdvisor==='prompt'?'正在试聊…':'试聊提示词'}}</button>
      </div>
      <p class="admin-help admin-service-help">测试连接检查 API 格式。试聊用当前提示词回复「你好，你是谁？」。这两项都可在保存前进行，可能产生少量模型费用。</p>
      <p v-if="advisorTest" :class="advisorTest.ok?'admin-notice':'admin-error'" :role="advisorTest.ok?'status':'alert'">{{advisorTest.message}}</p>
      <p v-if="advisorTest?.preview" class="admin-record admin-chat-preview">{{advisorTest.preview}}</p>
    </form>

    <PosterSettings v-if="tab==='婚礼海报设置'"/>

    </div>
  </template>
</div>
</template>

<style src="../admin.css"></style>
<style src="../motor.css"></style>
<style src="../agent-work.css"></style>
<style src="../cockpit.css" lang="css"></style>
