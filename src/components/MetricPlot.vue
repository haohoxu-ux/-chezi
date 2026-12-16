<script setup lang="ts">
import {computed, ref} from 'vue'
const props=defineProps<{values:(number|null)[];id:string;days?:string[];unit?:string}>()
const selected=ref(-1)
const max=computed(()=>Math.max(...props.values.map(v=>v??0),1))
const active=computed(()=>selected.value<0?props.values.length-1:selected.value)
const x=(i:number)=>(i+.5)*100/props.values.length
const y=(v:number|null)=>96-(v??0)*87/max.value
// Break the plot where page tracking had not started.
const segments=computed(()=>{
  const paths:{line:string;area:string}[]=[]
  let line='', start=0
  props.values.forEach((v,i)=>{
    if(v===null)return
    if(!line){start=x(i);line='M'+start+' '+y(v)}
    else{
      const mid=(x(i-1)+x(i))/2
      line+=' C'+mid+' '+y(props.values[i-1])+' '+mid+' '+y(v)+' '+x(i)+' '+y(v)
    }
    if(props.values[i+1]==null){
      paths.push({line,area:line+' L'+x(i)+' 100 L'+start+' 100 Z'})
      line=''
    }
  })
  return paths
})
const ticks=computed(()=>[max.value,...(max.value>1?[Math.ceil(max.value/2)]:[]),0])
function dateVisible(i:number){
  return props.values.length<=7 || i===0 || i===props.values.length-1 || (i%7===0 && i<props.values.length-4)
}
</script>
<template>
  <div class="metric-plot" :class="{'plot-mini':!days}" :aria-hidden="!days" @mouseleave="selected=-1">
    <div class="plot-area">
      <template v-if="days">
        <i v-for="tick in ticks" :key="tick" class="plot-tick" :style="{top:y(tick)+'%'}"><span>{{tick}}</span></i>
      </template>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient :id="id" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="currentColor" stop-opacity=".32"/><stop offset="100%" stop-color="currentColor" stop-opacity="0"/>
        </linearGradient></defs>
        <g v-for="(segment,i) in segments" :key="i">
          <path :d="segment.area" :fill="'url(#'+id+')'"/>
          <path :d="segment.line" stroke="currentColor" :stroke-width="days?2.6:1.6" fill="none" vector-effect="non-scaling-stroke" stroke-linecap="round"/>
        </g>
      </svg>
      <template v-if="days">
        <button v-for="(day,i) in days" :key="day" class="plot-point" type="button" :aria-pressed="active===i"
          :aria-label="day+' '+(values[i]??'暂无记录')+(values[i]==null?'':unit)" :style="{width:100/days.length+'%',left:(i*100/days.length)+'%'}"
          @focus="selected=i" @click="selected=i" @mouseenter="selected=i">
          <i v-if="values[i]!=null" :style="{top:y(values[i])+'%'}"></i>
          <small v-if="dateVisible(i)">{{day.slice(5)}}</small>
        </button>
        <div class="plot-readout"><span>{{days[active]}}</span><strong>{{values[active]??'暂无记录'}} {{values[active]==null?'':unit}}</strong></div>
      </template>
      <i v-else-if="values.at(-1)!=null" class="plot-tip" :style="{top:y(values.at(-1)!)+'%',left:x(values.length-1)+'%'}"/>
    </div>
  </div>
</template>
