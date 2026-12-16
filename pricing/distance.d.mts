export const BASE_KM: 30
export const SECOND_RATE_START_KM: 50

export type DistanceRates = { over30: number | null; over50: number | null }
export type DistanceChargeRow = {
  key: 'base' | 'over30' | 'over50'
  label: string
  km: number
  rate: number | null
  amount: number | null
}

export function distanceChargeRows(totalKm: number, vehicleCount: number, rates?: DistanceRates): DistanceChargeRow[]
