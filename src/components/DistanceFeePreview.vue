<script setup lang="ts">
import { computed, ref } from 'vue'
import { distanceChargeRows, type DistanceRates } from '../../pricing/distance.mjs'
import { TAIL_COUNTS, yuan } from '../data/wedding'

const props=defineProps<{rates:Record<keyof DistanceRates, number|null|''>}>()
const km=ref('51')
const vehicleCounts=TAIL_COUNTS.map(count=>count+1)
const count=ref(vehicleCounts[0])
const validDistance=computed(()=>/^\d+(?:\.\d{1,2})?$/.test(km.value) && Number(km.value)<=10000)
function usableRate(value:number|null|''){
  return typeof value==='number' && value>=0 && value<=1_000_000 && Math.abs(Math.round(value*100)-value*100)<1e-6 ? value : null
}
const rows=computed(()=>validDistance.value?distanceChargeRows(Number(km.value),count.value,{
  over30:usableRate(props.rates.over30),
  over50:usableRate(props.rates.over50)
}):[])
const pending=computed(()=>rows.value.some(row=>row.amount===null))
const total=computed(()=>rows.value.reduce((sum,row)=>sum+(row.amount ?? 0),0))
</script>

<template>
  <section class="distance-preview" aria-labelledby="distance-preview-title">
    <h3 id="distance-preview-title">试算里程费</h3>
    <div class="admin-form-grid">
      <label>试算往返公里数
        <input v-model.trim="km" type="text" inputmode="decimal" maxlength="8" @keydown.enter.prevent>
      </label>
      <label>试算车辆数
        <select v-model.number="count"><option v-for="n in vehicleCounts" :key="n" :value="n">{{n}} 辆</option></select>
      </label>
    </div>
    <template v-if="validDistance">
      <dl class="distance-rows">
        <div v-for="row in rows" :key="row.key">
          <dt>{{row.label}}</dt>
          <dd class="distance-explanation">
            <template v-if="row.key==='base'">{{row.km}} 公里 · 免里程费</template>
            <template v-else-if="!row.km">本次未走该段</template>
            <template v-else-if="row.rate===null">{{row.km}} 公里 · 单价待核</template>
            <template v-else>{{row.km}} 公里 × {{count}} 辆 × {{row.rate}} 元／辆／公里</template>
          </dd>
          <dd class="distance-amount">{{row.amount===null?'待核':yuan(row.amount)}}</dd>
        </div>
      </dl>
      <p class="distance-total" role="status">
        <span>{{pending?'已知里程加价':'里程加价合计'}}</span><strong>{{yuan(total)}}</strong>
      </p>
    </template>
    <p v-else class="admin-help" role="status">请输入 0 到 10000 之间的公里数，最多两位小数。</p>
  </section>
</template>

<style scoped>
.distance-preview{margin:12px 0 20px;padding:14px;border:1px solid var(--admin-border);border-radius:9px;background:var(--admin-bg)}
.distance-preview h3{margin:0}
.distance-rows{margin:5px 0 0}
.distance-rows>div{
  display:grid;grid-template-columns:minmax(7em,.75fr) minmax(0,1.5fr) auto;
  align-items:baseline;gap:3px 12px;border-bottom:1px solid var(--admin-border);padding:8px 0;
}
.distance-rows dt,.distance-amount{font-weight:650}
.distance-rows dd{margin:0}
.distance-explanation{color:var(--admin-muted);font-size:13px}
.distance-amount{text-align:right;white-space:nowrap}
.distance-total{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-top:8px}
.distance-total strong{color:var(--admin-accent);font-size:21px}
@media(max-width:540px){
  .distance-rows>div{grid-template-columns:minmax(0,1fr) auto}
  .distance-amount{grid-column:2;grid-row:1}
  .distance-explanation{grid-column:1/-1}
}
</style>
