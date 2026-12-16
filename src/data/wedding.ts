import { computed, reactive, ref, watch } from 'vue'

export interface Vehicle {
  id: string
  name: string
  role: '头车' | '跟车'
  price: number | null
  unitPrices?: (number | null)[]
  status?: string
  image: string
  caption: string
  region: string
}
export interface Cart { head: string; tails: Record<string, number> }
export const TAIL_COUNTS:readonly number[]=[5,7,9]
export interface Trip {
  date: string
  from: string
  to: string
  stops: string[]
  km: number | ''
  town: boolean
  mountain: boolean
  highway: boolean
}
export interface Line {id:string;name:string;role:string;quantity:number;unit:number|null;amount:number|null}
export interface Quote {
  version:string; preview:boolean; lines:Line[]; count:number; base:number; package:string
  fees:{label:string;amount:number}[]; pending:string[]; total:number; dateTier:string
}
export type Source = 'self' | 'advisor'
export type WeddingDateTier = '普通' | '热门' | '特别热门'
export interface PlanPhoto {id:string;image:string;caption:string}
export interface PlanPresentation {
  id:string; quote:Quote
  trip:Omit<Trip,'km'|'stops'> & {km:number | null | '';stops?:string[]}
  photos?:PlanPhoto[]
  source:Source|'legacy'
}
export interface Plan extends PlanPresentation {
  trip:PlanPresentation['trip'] & {stops:string[]}
  source:Source; cart:Cart; createdAt:number; submitted:boolean
}
export interface Reply {
  day?:string
  stage:string; text:string; options:string[]; cart?:Cart; lines?:Line[]; subtotal?:number
  trip?:Partial<Trip>; fallback?:boolean; online?:boolean; pending?:string[]; budget?:number|null; cardMessage?:string; followUp?:string
}
export interface Message {stage:string;text:string;role:'user'|'advisor';day?:string}
export const initial:Reply={stage:'date',text:'你好，我是喜元素婚车顾问。你们的婚期定在哪天？还没定的话，也可以先聊聊喜欢的车。',options:[]}
const emptyTrip=():Trip=>({date:'',from:'',to:'',stops:[],km:'',town:false,mountain:false,highway:false})
const defaults=()=>({
  schema:2, cart:{head:'',tails:{}} as Cart, tailCount:TAIL_COUNTS[0], trip:emptyTrip(), source:'self' as Source,
  messages:[] as Message[], reply:{...initial}, applied:false, generationKey:'', generationBody:'', lastPlanId:''
})
function restore(){
  const state=defaults()
  try {
    const saved=JSON.parse(sessionStorage.getItem('qinan-wedding-v1') || 'null')
    if(!saved) return state
    if(typeof saved.cart?.head==='string' && saved.cart.tails && typeof saved.cart.tails==='object'){
      state.cart={head:saved.cart.head,tails:{...saved.cart.tails}}
    }
    const quantity=Object.values(state.cart.tails)[0] ?? saved.tailCount
    if(TAIL_COUNTS.includes(quantity)) state.tailCount=quantity
    if(saved.trip) {
      state.trip={...emptyTrip(),...saved.trip,stops:Array.isArray(saved.trip.stops)?saved.trip.stops.filter((s:unknown)=>typeof s==='string'):[],km:typeof saved.trip.km==='number'?saved.trip.km:''}
    }
    if(saved.schema===2 && Array.isArray(saved.messages) && saved.reply?.stage && Array.isArray(saved.reply.options)){
      state.messages=saved.messages
      state.reply=saved.reply
      state.applied=!!saved.applied
      state.source=saved.source==='advisor'?'advisor':'self'
      for(const k of ['generationKey','generationBody','lastPlanId'] as const) if(typeof saved[k]==='string') state[k]=saved[k]
    }
  } catch { /* The draft also works in memory. */ }
  return state
}
export const draft=reactive(restore())
watch(draft,()=>{try{sessionStorage.setItem('qinan-wedding-v1',JSON.stringify(draft))}catch{/* storage unavailable */}})
export interface Catalog { version:string;preview:boolean;vehicles:Vehicle[];baseKm:number;tailCounts?:number[];combos:{head:string;tail:string}[] }
export const catalog=ref<Catalog>()
export const tailCounts=computed(()=>catalog.value?.tailCounts ?? TAIL_COUNTS)
export const catalogError=ref('')
let loading:Promise<void>|undefined
export async function api<T>(path:string,data?:unknown):Promise<T>{
  const res=await fetch('/api/'+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
  const json=await res.json().catch(()=>({error:'无法连接婚车服务，请检查网络后重试'}))
  if(!res.ok || json.error) throw new Error(json.error || '服务暂不可用，请重试')
  return json as T
}
export function loadCatalog(){
  if(loading) return loading
  catalogError.value=''
  loading=api<Catalog>('catalog').then(data=>{
    catalog.value=data
    if(!data.vehicles.some(v=>v.id===draft.cart.head && v.role==='头车')) draft.cart.head=''
    const tail=tailSelection(draft.cart)
    if(!tail || !data.combos.some(pair=>pair.tail===tail[0] && (!draft.cart.head || pair.head===draft.cart.head))) draft.cart.tails={}
  }).catch(e=>{catalogError.value=e.message}).finally(()=>{loading=undefined})
  return loading
}
function tailSelection(cart:Cart){
  const tails=Object.entries(cart.tails)
  return tails.length===1 && tailCounts.value.includes(tails[0][1])?tails[0]:undefined
}
export function isAllowedCart(cart:Cart){
  const tail=tailSelection(cart)
  return !!tail && canPair(cart.head,tail[0])
}
export function canPair(head:string,tail:string){
  return !!catalog.value?.combos.some(c=>c.head===head && c.tail===tail)
}
export function prices(vehicle:Vehicle,quantity:number){
  return Array.from({length:quantity},(_,i)=>vehicle.unitPrices?.[i] ?? vehicle.price)
}
export const selected=computed(()=>(catalog.value?.vehicles || []).flatMap(v=>{
  const quantity=v.role==='头车'?Number(draft.cart.head===v.id):draft.cart.tails[v.id] || 0
  return quantity?[{...v,quantity}]:[]
}))
export const count=computed(()=>selected.value.reduce((s,v)=>s+v.quantity,0))
export const subtotal=computed(()=>selected.value.flatMap(v=>prices(v,v.quantity)).reduce<number>((s,n)=>s+(n ?? 0),0))
export const hasUnknown=computed(()=>selected.value.some(v=>prices(v,v.quantity).includes(null)))
export const yuan=(n:number)=>'¥'+n.toLocaleString('zh-CN',{maximumFractionDigits:2})
export function applyCart(cart:Cart,source:Source='self'){
  draft.cart={head:cart.head,tails:{...cart.tails}}
  const quantity=Object.values(cart.tails)[0]
  if(tailCounts.value.includes(quantity)) draft.tailCount=quantity
  draft.source=source
}
export function setTailCount(quantity:number){
  if(!tailCounts.value.includes(quantity)) return
  draft.tailCount=quantity
  const [tail]=Object.keys(draft.cart.tails)
  if(tail) applyCart({head:draft.cart.head,tails:{[tail]:quantity}})
}
export function selectVehicle(v:Vehicle){
  if(v.role==='头车'){
    const cart={head:v.id,tails:{...draft.cart.tails}}
    if(!isAllowedCart(cart)) cart.tails={}
    applyCart(cart)
  }else {
    const cart={head:draft.cart.head,tails:{[v.id]:draft.tailCount}}
    if(isAllowedCart(cart)) applyCart(cart)
  }
}
export function removeVehicle(role:Vehicle['role']){
  const {head,tails}=draft.cart
  applyCart(role==='头车'?{head:'',tails}:{head,tails:{}})
}
function uuid(){
  if(crypto.randomUUID) return crypto.randomUUID()
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}
export function startRevision(){
  draft.generationBody=''
  draft.generationKey=''
}
export async function generatePlan():Promise<Plan>{
  if(!isAllowedCart(draft.cart)) throw new Error('请选择一辆头车，再配 5、7 或 9 辆与头车不同的同型号尾车。')
  const trip={...draft.trip,from:draft.trip.from.trim(),to:draft.trip.to.trim(),stops:draft.trip.stops.map(s=>s.trim()).filter(Boolean),km:draft.trip.km===''?null:draft.trip.km}
  const payload={cart:draft.cart,trip,source:draft.source}
  const body=JSON.stringify([catalog.value?.version,payload])
  if(body!==draft.generationBody || !draft.generationKey){
    draft.generationBody=body
    draft.generationKey=uuid()
  }
  const plan=await api<Plan>('plans',{...payload,key:draft.generationKey})
  draft.lastPlanId=plan.id
  return plan
}
