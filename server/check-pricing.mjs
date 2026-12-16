import { checkInitialPhotos } from './local-initial.mjs'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadPricing, fleetPairs } from './pricing.mjs'
import catalog from './catalog.json' with {type:'json'}

const csv = loadPricing({folder:process.env.PRICING_DIR || 'pricing',live:true})
const vehicles = process.env.PRICING_DIR ? csv.vehicles : catalog.vehicles.filter(v=>v.status==='已核准')
if (!process.env.PRICING_DIR) console.log('本地上传原图',checkInitialPhotos(),'张')
for(const car of vehicles){
  if (!process.env.PRICING_DIR && car.image.startsWith('/api/vehicle-photo/')) continue
  if(!car.image.startsWith('/assets/') || !existsSync(resolve('public','.'+car.image))) throw Error('缺少车型照片 '+car.name)
}
console.log('初始核准车型',vehicles.length,'项，可选组合',fleetPairs(vehicles).length,'组')
