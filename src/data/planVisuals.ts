import type { Line, PlanPresentation } from './wedding'

export interface FleetGroup {
  id:string
  name:string
  role:string
  quantity:number
  lines:Line[]
  photo?:{image:string;caption:string}
}

export function groupFleet(plan:PlanPresentation) {
  const groups = new Map<string,FleetGroup>()
  for (const line of plan.quote.lines) {
    const existing = groups.get(line.id)
    if (existing) {
      existing.quantity += line.quantity
      existing.lines.push(line)
    } else {
      groups.set(line.id, {
        id:line.id,name:line.name,role:line.role==='跟车'?'尾车':line.role,
        quantity:line.quantity,lines:[line],photo:plan.photos?.find(photo=>photo.id===line.id)
      })
    }
  }
  return [...groups.values()]
}
