import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { parse } from 'csv-parse/sync'

export const BASE_KM = 30
export const TAIL_COUNTS = Object.freeze([5,7,9])
export const DEFAULT_DATE_FEES = Object.freeze({popular:50,special:null})
const LONG_KM = 50

export function requireValue(condition, message) {
  if (!condition) throw new Error(message)
}
function amount(value) {
  if (value === '') return null
  const n = Number(value)
  requireValue(/^\d+(\.\d{1,2})?$/.test(value) && n <= 1000000, '价格或公里数格式有误')
  return n
}
export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const parsed = new Date(value + 'T12:00:00Z')
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value
}
export function loadPricing({ folder = 'pricing', live = false } = {}) {
  const read = name => parse(readFileSync(resolve(folder,name + '.csv')), {columns:true, bom:true, trim:true, skip_empty_lines:true})
  const all = read('vehicles').map(row => {
    requireValue(/^[a-z][a-z0-9-]+$/.test(row.编号) && row.车型 && ['头车','跟车'].includes(row.用途) && ['试配','已核准','下架'].includes(row.状态), '车型行无效：' + row.编号)
    requireValue(/^\/assets\/images\/[\w.-]+\.(webp|jpg|png)$/i.test(row.图片) && existsSync(resolve('public', '.' + row.图片)) && row.图片说明, '请提供车型图片和说明：' + row.编号)
    requireValue(['县城','乡镇','全部'].includes(row.地区), '车型地区无效')
    return {id:row.编号, name:row.车型, role:row.用途, price:amount(row.对客价), status:row.状态, image:row.图片, caption:row.图片说明, region:row.地区}
  })
  requireValue(new Set(all.map(v=>v.id)).size === all.length,'车型用途编号重复')
  const vehicles = all.filter(v=>v.status === '已核准' || (!live && v.status === '试配'))
  const packages = read('packages').map(row => {
    const tails = {}
    for (const pair of row.跟车编号及数量.split('|')) {
      const [id,q] = pair.split('*')
      requireValue(all.some(v=>v.id===id && v.role==='跟车') && !Object.hasOwn(tails,id) && /^[1-9]\d?$/.test(q), '套餐跟车配置错误')
      tails[id] = Number(q)
    }
    requireValue(all.some(v=>v.id===row.头车编号 && v.role==='头车') && ['已核准','待核'].includes(row.状态) && ['县城','乡镇'].includes(row.地区), '套餐条件无效')
    const price=amount(row.价格), maxKm=amount(row.里程上限)
    requireValue(price!==null && maxKm!==null && row.名称,'套餐缺少价格、名称或里程')
    return {name:row.名称, head:row.头车编号,tails,region:row.地区,maxKm,price,status:row.状态}
  })
  const units = {基础公里:['公里'],超公里:['整队每公里','每台每公里'],乡镇:['整单','每台'],山路:['整单','每台'],高速:['整单']}
  const routes = {}
  for (const row of read('routes')) {
    const value = amount(row.金额)
    requireValue(Object.hasOwn(units,row.项目) && units[row.项目].includes(row.计费单位) && !routes[row.项目] && ['已核准','待核'].includes(row.状态) && (row.状态!=='已核准' || value!==null),'路线规则无效：' + row.项目)
    routes[row.项目] = {unit:row.计费单位,value,approved:row.状态==='已核准'}
  }
  requireValue(Object.keys(routes).length===5 && routes.基础公里.approved,'请补齐路线规则')
  const dates = {}
  for (const row of read('dates')) {
    const value = amount(row.调整金额)
    requireValue(validDate(row.婚期) && !dates[row.婚期] && ['普通','热门','特别热门'].includes(row.档位) && ['已核准','待核'].includes(row.状态) && (row.状态!=='已核准' || value!==null) && (row.档位!=='普通' || value===0),'婚期行无效')
    dates[row.婚期] = {tier:row.档位,value,approved:row.状态==='已核准'}
  }
  const preview = !live && vehicles.some(v=>v.status==='试配')
  const version = createHash('sha256').update(JSON.stringify([vehicles,packages,routes,dates,preview])).digest('hex').slice(0,12)
  return {vehicles,allVehicles:all,packages,routes,dates,version,preview,live}
}
function money(value){return Math.round(value*100)/100}
const modelName = v => v.name.normalize('NFKC').replace(/[\s·‐‑–—-]+/g,'').toLowerCase()
const differentModels = (head,tail) => head.id!==tail.id && modelName(head)!==modelName(tail)

export function fleetPairs(vehicles){
  const tails=vehicles.filter(v=>v.role==='跟车')
  return vehicles.filter(v=>v.role==='头车').flatMap(head=>
    tails.filter(tail=>differentModels(head,tail)).map(tail=>({head,tail})))
}
export function fleetLines(db,cart) {
  requireValue(cart && typeof cart.head==='string' && cart.tails && typeof cart.tails==='object' && !Array.isArray(cart.tails),'请选择头车和尾车')
  const tails=Object.entries(cart.tails)
  requireValue(tails.length===1 && TAIL_COUNTS.includes(tails[0][1]),'请选择一辆头车和 5、7 或 9 辆同型号尾车')
  const [tailId,tailCount]=tails[0]
  const head=db.vehicles.find(v=>v.id===cart.head && v.role==='头车')
  const tail=db.vehicles.find(v=>v.id===tailId && v.role==='跟车')
  requireValue(head && tail,'车型已变更，请重新选择')
  requireValue(differentModels(head,tail),'头车和尾车必须选不同车型')
  const lines=[]
  for(const [v,quantity] of [[head,1],[tail,tailCount]]) {
    const groups=new Map()
    for(let i=0;i<quantity;i++){
      const price=v.unitPrices?.[i]??v.price
      groups.set(price,(groups.get(price)??0)+1)
    }
    for(const [unit,n] of groups) lines.push({id:v.id,name:v.name,role:v.role,quantity:n,unit,amount:unit===null?null:money(n*unit)})
  }
  return lines
}
export function normalizeTrip(trip){
  requireValue(trip && validDate(trip.date),'请确认公历婚期')
  const address=s=>typeof s==='string' && s.trim() && s.trim().length<=100
  requireValue(address(trip.from) && address(trip.to),'请填写出发地和最后一站')
  const stops=trip.stops??[]
  requireValue(Array.isArray(stops) && stops.length<=24 && stops.every(address),'请检查途经地点')
  const km=trip.km==='' || trip.km==null ? null : trip.km
  requireValue(km===null || (Number.isFinite(km) && km>=0 && km<=10000),'请核对往返总公里数')
  requireValue(['town','mountain','highway'].every(k=>typeof trip[k]==='boolean'),'请核对路线选项')
  return {date:trip.date,from:trip.from.trim(),stops:stops.map(s=>s.trim()),to:trip.to.trim(),km,town:trip.town,mountain:trip.mountain,highway:trip.highway}
}
export function quote(db,cart,rawTrip){
  return priceFleet(db,cart,normalizeTrip(rawTrip))
}

export function priceFleet(db,cart,trip){
  const lines=fleetLines(db,cart)
  const count=lines.reduce((sum,line)=>sum+line.quantity,0)
  const pending=new Set(),fees=[]
  const region=trip.town?'乡镇':'县城'
  for(const line of lines){
    const vehicle=db.vehicles.find(v=>v.id===line.id)
    if(line.amount===null || ![region,'全部'].includes(vehicle.region)){
      pending.add(line.name+'（'+line.role+'）'+region+'用车价')
      line.amount=null;line.unit=null
    }
  }
  const base=money(lines.reduce((s,l)=>s+(l.amount??0),0))
  const dateRule=db.dates[trip.date]
  const tier=dateRule?.approved?dateRule.tier:'普通'
  const dateTier=tier+'日期'
  if(tier!=='普通'){
    const rate=(db.dateFees ?? DEFAULT_DATE_FEES)[tier==='特别热门'?'special':'popular']
    if(rate==null) pending.add(dateTier+'加价')
    else if(rate>0) fees.push({label:dateTier+'加价（'+count+' 辆 × '+rate+' 元）',amount:money(rate*count)})
  }
  function addFee(label,rule,multiplier){
    if(!rule?.approved || rule.value==null) pending.add(label)
    else fees.push({label,amount:money(rule.value*multiplier)})
  }
  function addDistanceFee(band,distance,rate){
    const km=money(distance)
    if(km<=0) return
    const label='往返里程加价（'+band+'）'
    if(rate==null) pending.add(label)
    else fees.push({label:label+' · '+km+' 公里 × '+count+' 辆 × '+rate+' 元/辆/公里',amount:money(km*count*rate)})
  }
  if(trip.km==null || trip.km==='') pending.add('往返总公里数及路程费用')
  else {
    addDistanceFee('超过 30 至 50 公里',Math.min(trip.km,LONG_KM)-BASE_KM,db.distanceFees?.over30)
    addDistanceFee('超过 50 公里',trip.km-LONG_KM,db.distanceFees?.over50)
  }
  for(const [flag,label] of [['town','乡镇'],['mountain','山路'],['highway','高速']]){
    if(trip[flag]) addFee(label==='高速'?'高速过路费':label+'附加费',db.routes[label],db.routes[label].unit==='每台'?count:1)
  }
  return {version:db.version,preview:db.preview,lines,count,dateTier,base,package:'',fees,pending:[...pending],total:money(base+fees.reduce((s,f)=>s+f.amount,0))}
}
