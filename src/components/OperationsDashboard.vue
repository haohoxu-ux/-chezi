<script setup lang="ts">
import { computed, ref } from 'vue'
import { ArrowRight, ArrowUpRight, CalendarDays, CarFront, ClipboardList, Eye, MessageCircle, RefreshCw, Users } from 'lucide-vue-next'
import MetricPlot from './MetricPlot.vue'
import OperationsBrief, { type Brief, type BriefTarget } from './OperationsBrief.vue'

type Metric='visitors'|'generated'|'leads'|'views'
type Model={id:string;name:string;n:number;image:string;caption:string}
const props=defineProps<{
  busy:boolean; range:string;
  stats?:{day:string;updatedAt:number;startDay:string;endDay:string;viewsPartial:boolean;
    views:number|null;visitors:number;generated:number;leads:number;pending:number;
    series:({day:string}&Record<Metric,number|null>)[];
    trend?:({day:string}&Record<Metric,number|null>)[];
    sources:{source:string;n:number}[];
    notices:{mail:boolean};
    tasks:{id:string;follow_status:string;date:string;name:string|null;head:string|null}[];
    upcoming:{date:string;n:number}[];
    popular:{heads:Model[];tails:Model[]};
    brief:Brief;briefAvailable:boolean;
  }
}>()
const emit=defineEmits<{range:[key:string];refresh:[];plans:[filter:'all'|'leads'|'pending'];open:[id:string];briefAction:[target:BriefTarget]}>()
const ranges=[{key:'today',label:'今日'},{key:'yesterday',label:'昨日'},{key:'7d',label:'近 7 天'},{key:'30d',label:'近 30 天'}]
const metrics=[
  {key:'views',label:'页面浏览',unit:'次',hint:'每次打开客户页面计一次',icon:Eye},
  {key:'visitors',label:'独立访客',unit:'位',hint:'所选周期内按浏览器去重',icon:Users},
  {key:'generated',label:'生成报价',unit:'份',hint:'自选及智能诊断的方案',icon:ClipboardList},
  {key:'leads',label:'客户留资',unit:'份',hint:'已提交姓名、电话及微信号',icon:MessageCircle}
] as const
const active=ref<Metric>('generated')
const metric=computed(()=>metrics.find(item=>item.key===active.value)!)
const accents={views:'#80b5ff',visitors:'#b39bff',generated:'#f7c37e',leads:'#62dbc3'}
const week=computed(()=>Array.from({length:7},(_,i)=>{
  const date=new Date((props.stats?.day??'2000-01-01')+'T00:00:00Z')
  date.setUTCDate(date.getUTCDate()+i)
  const key=date.toISOString().slice(0,10)
  return {key,label:i?'日一二三四五六'[date.getUTCDay()]:'今',n:props.stats?.upcoming.find(item=>item.date===key)?.n??0}
}))
const maxModel=computed(()=>Math.max(1,...(props.stats?.popular.heads??[]).map(row=>row.n),...(props.stats?.popular.tails??[]).map(row=>row.n)))
const trend=computed(()=>props.stats?.trend??props.stats?.series??[])
const dateLabel=computed(()=>props.stats?.trend?'截至 '+props.stats.endDay+' 的 7 天':`${props.stats?.startDay} — ${props.stats?.endDay}`)
const sourceRows=computed(()=>[
  {key:'self',label:'自主选车',n:props.stats?.sources.find(s=>s.source==='self')?.n??0},
  {key:'advisor',label:'智能诊断',n:props.stats?.sources.find(s=>s.source==='advisor')?.n??0}
])
const format=(value:number|null|undefined)=>value==null?'—':value.toLocaleString('zh-CN')
const time=(ms:number)=>new Date(ms).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit'})
function period(key:string){emit('range',key)}
</script>

<template>
  <section class="ops">
    <header class="ops-heading">
      <div class="ops-timestamp"><i/>{{stats?.day}} <span v-if="stats">· {{time(stats.updatedAt)}} 更新</span></div>
      <div class="ops-controls">
        <div class="ops-periods" aria-label="统计周期" role="group">
          <button v-for="item in ranges" :key="item.key" type="button" :disabled="busy" :aria-pressed="range===item.key" @click="period(item.key)">{{item.label}}</button>
        </div>
        <button type="button" class="admin-secondary" :disabled="busy" @click="emit('refresh')"><RefreshCw :size="15" aria-hidden="true"/> 刷新</button>
      </div>
    </header>
    <div v-if="!stats && busy" class="ops-loading" role="status">正在读取经营数据…</div>
    <div v-else-if="!stats" class="admin-box"><p>经营数据暂时无法读取。</p><button type="button" class="admin-secondary" @click="emit('refresh')">重试</button></div>
    <template v-else>
      <div class="ops-metrics">
        <button v-for="item in metrics" :key="item.key" type="button" class="ops-card ops-metric"
          :style="{'--signal':accents[item.key]}" :aria-pressed="active===item.key" @click="active=item.key">
          <span class="ops-metric-label"><span class="ops-icon"><component :is="item.icon" :size="17" aria-hidden="true"/></span>{{item.label}}<ArrowUpRight :size="15" aria-hidden="true" class="ops-metric-arrow"/></span>
          <span class="ops-value"><span class="ops-number">{{format(stats[item.key])}}<small>{{item.unit}}</small></span>
            <MetricPlot :id="'mini-'+item.key" :values="trend.map(row=>row[item.key])"/>
          </span>
          <span class="ops-hint" :data-partial="item.key==='views' && stats.viewsPartial">{{item.key==='views' && stats.viewsPartial?'部分日期尚无浏览量记录':item.hint}}</span>
        </button>
      </div>
      <div class="ops-grid">
        <section class="ops-card ops-trend" :style="{'--signal':accents[active]}">
          <header class="ops-card-head">
            <div><h3>{{metric.label}}趋势</h3><p>{{dateLabel}}</p></div>
            </header>
          <MetricPlot :key="active+range" id="ops-area" :values="trend.map(row=>row[active])" :days="trend.map(row=>row.day)" :unit="metric.unit"/>
          <div class="ops-share" aria-hidden="true"><i v-for="s in sourceRows" :key="s.key" :style="{flexGrow:s.n}"/></div>
          <div class="ops-source">
            <span v-for="item in sourceRows" :key="item.key">{{stats.trend?(range==='today'?'今日':'昨日'):''}}{{item.label}} <strong>{{item.n}} 份</strong></span>
            <button type="button" class="ops-text-button" @click="emit('plans','all')">查看报价 <ArrowRight :size="15"/></button>
          </div>
        </section>
        <section class="ops-card ops-queue">
          <header class="ops-card-head"><div><h3>待跟进客户</h3><p>按婚期优先展示</p></div><span class="ops-count">{{stats.pending}}</span></header>
          <ul v-if="stats.tasks.length" class="ops-tasks">
            <li v-for="item in stats.tasks" :key="item.id">
              <button type="button" @click="emit('open',item.id)"><span><strong>{{item.name || '客户'}}</strong><small>{{item.date}}<template v-if="item.head"> · {{item.head}}</template></small></span><span class="ops-task-status" :data-status="item.follow_status">{{item.follow_status}}</span><ArrowRight :size="14" aria-hidden="true"/></button>
            </li>
          </ul>
          <p v-else class="ops-empty"><MessageCircle :size="23" aria-hidden="true"/>暂无待跟进客户</p>
          <button type="button" class="ops-text-button" @click="emit('plans','pending')">查看全部待跟进 <ArrowRight :size="15"/></button>
        </section>
        <section class="ops-card ops-models">
          <header class="ops-card-head"><div><h3>热门车型</h3><p>按所选周期内出现的报价方案数排名</p></div><CarFront :size="19" aria-hidden="true"/></header>
          <div class="ops-model-columns">
            <div v-for="group in [{label:'头车',rows:stats.popular.heads},{label:'尾车',rows:stats.popular.tails}]" :key="group.label">
              <h4>{{group.label}}</h4>
              <p v-if="!group.rows.length" class="ops-hint">当前周期暂无报价记录</p>
              <ul v-else class="ops-model-list">
                <li v-for="row in group.rows" :key="row.id">
                  <img v-if="row.image" :src="row.image" :title="row.caption || row.name" alt="" width="40" height="32" loading="lazy">
                  <span v-else class="ops-model-placeholder"><CarFront :size="16" aria-hidden="true"/></span>
                  <span>{{row.name}}<i :style="{width:(row.n/maxModel*100)+'%'}"></i></span><b>{{row.n}} 份</b>
                </li>
              </ul>
            </div>
          </div>
        </section>
        <section class="ops-card ops-calendar">
          <header class="ops-card-head"><div><h3>近期意向婚期</h3><p>未来 7 天 · 按已留资方案登记</p></div><CalendarDays :size="19" aria-hidden="true"/></header>
          <div class="ops-week"><div v-for="day in week" :key="day.key" :class="{intent:day.n}" :title="day.key+' · '+day.n+' 份意向'"><small>{{day.label}}</small><strong>{{day.key.slice(-2)}}</strong><i/></div></div>
          <ul v-if="stats.upcoming.length" class="ops-dates"><li v-for="item in stats.upcoming" :key="item.date"><time :datetime="item.date">{{item.date}}</time><strong>{{item.n}} 份意向</strong></li></ul>
          <p v-else class="ops-empty"><CalendarDays :size="22" aria-hidden="true"/>近期暂无已留资方案</p>
          <button type="button" class="ops-text-button" @click="emit('plans','leads')">前往客资 <ArrowRight :size="15"/></button>
        </section>
      </div>
      <OperationsBrief :key="stats.updatedAt" :brief="stats.brief" :range="range" :start-day="stats.startDay"
        :end-day="stats.endDay" :configured="stats.briefAvailable" :busy="busy" @action="emit('briefAction',$event)"/>
    </template>
  </section>
</template>
