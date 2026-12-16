export const BASE_KM = 30
export const SECOND_RATE_START_KM = 50

export function distanceChargeRows(totalKm, vehicleCount, rates) {
  const bands = [
    {key:'base', label:'前 '+BASE_KM+' 公里', distance:Math.min(totalKm, BASE_KM), rate:0},
    {key:'over30', label:BASE_KM+'–'+SECOND_RATE_START_KM+' 公里段', distance:Math.min(totalKm, SECOND_RATE_START_KM)-BASE_KM, rate:rates?.over30 ?? null},
    {key:'over50', label:'超过 '+SECOND_RATE_START_KM+' 公里段', distance:totalKm-SECOND_RATE_START_KM, rate:rates?.over50 ?? null}
  ]
  return bands.map(({key,label,distance,rate}) => {
    const km = Math.round(Math.max(0,distance)*100)/100
    const amount = km===0 ? 0 : rate===null ? null : Math.round(km*vehicleCount*rate*100)/100
    return {key,label,km,rate,amount}
  })
}
