import { requireValue } from './pricing.mjs'
import { buildBrief, vehicleDemand } from './operations-brief.mjs'

const dayMs=86_400_000
export function chinaDay(ms=Date.now()){
  return new Date(ms+8*3600_000).toISOString().slice(0,10)
}
const countByDay=rows=>new Map(rows.map(row=>[row.day,row.n]))
const inChinaDay=column=>`date(${column}/1000,'unixepoch','+8 hours')`

export function operationsStats(db,range,vehicles,notices,briefAvailable,listedVehicles=vehicles){
  requireValue(['today','yesterday','7d','30d'].includes(range),'请选择有效统计周期')
  const updatedAt=Date.now(), day=chinaDay(updatedAt)
  const midnight=Date.parse(day+'T00:00:00+08:00')
  const span=range==='7d'?7:range==='30d'?30:1
  const end=midnight+(range==='yesterday'?0:dayMs)
  const start=end-span*dayMs
  const startDay=chinaDay(start), endDay=chinaDay(end-dayMs)
  const rows=(sql,...args)=>db.prepare(sql).all(...args)
  const one=(sql,...args)=>db.prepare(sql).get(...args).n
  const generatedWhere="created_at>=? AND created_at<? AND source IN ('self','advisor')"
  const linkedLead='FROM plans p JOIN leads l ON l.id=p.lead_id'
  const validContact=`length(trim(json_extract(l.payload,'$.contact.name')))>0
    AND length(trim(json_extract(l.payload,'$.contact.phone')))>0
    AND length(trim(json_extract(l.payload,'$.contact.wechat')))>0`
  const leadsWhere='l.created_at>=? AND l.created_at<? AND '+validContact
  const sources=rows(`SELECT source,count(*) n FROM plans WHERE ${generatedWhere} GROUP BY source`,start,end)
  const plotSpan=Math.max(span,7), plotStart=end-plotSpan*dayMs
  const quoteDays=countByDay(rows(`SELECT ${inChinaDay('created_at')} day,count(*) n FROM plans WHERE ${generatedWhere} GROUP BY day`,plotStart,end))
  const leadDays=countByDay(rows(`SELECT ${inChinaDay('l.created_at')} day,count(DISTINCT p.lead_id) n ${linkedLead} WHERE ${leadsWhere} GROUP BY day`,plotStart,end))
  const visitDays=countByDay(rows('SELECT day,count(*) n FROM visits WHERE day BETWEEN ? AND ? GROUP BY day',chinaDay(plotStart),endDay))
  const viewDays=countByDay(rows('SELECT day,views AS n FROM page_views WHERE day BETWEEN ? AND ?',chinaDay(plotStart),endDay))
  const trackedFrom=db.prepare('SELECT min(day) day FROM page_views').get().day
  const trend=Array.from({length:plotSpan},(_,i)=>{
    const date=chinaDay(plotStart+i*dayMs)
    return {day:date,visitors:visitDays.get(date)??0,generated:quoteDays.get(date)??0,leads:leadDays.get(date)??0,
      views:trackedFrom && date>=trackedFrom?viewDays.get(date)??0:null}
  })
  const series=trend.slice(-span)
  const totals=key=>series.reduce((sum,row)=>sum+(row[key]??0),0)
  const pendingCondition="p.follow_status<>'已联系'"
  const tasks=rows(`SELECT p.id,p.follow_status,l.created_at submitted_at,
    json_extract(l.payload,'$.contact.name') name,json_extract(p.payload,'$.trip.date') date,
    (SELECT json_extract(line.value,'$.name') FROM json_each(p.payload,'$.quote.lines') line
      WHERE json_extract(line.value,'$.role')='头车' LIMIT 1) head
    ${linkedLead} WHERE ${pendingCondition}
    ORDER BY CASE WHEN date>=? THEN 0 ELSE 1 END,CASE WHEN date>=? THEN date END,l.created_at DESC LIMIT 5`,day,day)
  const upcoming=rows(`SELECT json_extract(p.payload,'$.trip.date') date,count(DISTINCT p.lead_id) n
    ${linkedLead} WHERE date BETWEEN ? AND ? GROUP BY date ORDER BY date`,day,chinaDay(midnight+6*dayMs))
  const vehiclePhotos=new Map(vehicles.map(v=>[v.id,v]))
  // 车型移出目录后，历史报价仍可通过原编号找回当时保存的图片。
  const savedPhoto=db.prepare(`SELECT json_extract(photo.value,'$.image') image,
      json_extract(photo.value,'$.caption') caption
    FROM plans p JOIN json_each(p.payload,'$.photos') photo
    WHERE json_extract(photo.value,'$.id')=? AND length(json_extract(photo.value,'$.image'))>0
    ORDER BY p.created_at DESC,p.id DESC LIMIT 1`)
  function withPhoto(row){
    const current=vehiclePhotos.get(row.id)
    const photo=current?.image ? current : savedPhoto.get(row.id)
    return {...row,image:photo?.image || '',caption:photo?.caption || ''}
  }
  const popular=role=>rows(`SELECT json_extract(j.value,'$.id') id, max(json_extract(j.value,'$.name')) name,count(DISTINCT p.id) n
    FROM plans p JOIN json_each(p.payload,'$.quote.lines') j
    WHERE p.created_at>=? AND p.created_at<? AND p.source IN ('self','advisor')
      AND json_extract(j.value,'$.role')=? AND json_extract(j.value,'$.id') IS NOT NULL
    GROUP BY json_extract(j.value,'$.id') ORDER BY n DESC,name LIMIT 3`,start,end,role)
    .map(withPhoto)
  const pending=one(`SELECT count(DISTINCT p.lead_id) n ${linkedLead} WHERE ${pendingCondition}`)
  const generated=totals('generated'), leads=totals('leads')
  const demand=vehicleDemand(db,{start,end,startDay,endDay},listedVehicles,validContact)
  const brief=buildBrief({vehicles:demand,generated,leads,pending})
  return { day,updatedAt,startDay,endDay,range,series,trend:span===1?trend:undefined,sources,
    visitors:one('SELECT count(DISTINCT visitor) n FROM visits WHERE day BETWEEN ? AND ?',startDay,endDay),
    generated,leads,views:series.some(row=>row.views!==null)?totals('views'):null,
    viewsPartial:series.some(row=>row.views===null), pending,
    upcoming,tasks,popular:{heads:popular('头车'),tails:popular('跟车')},notices,brief,briefAvailable}
}
