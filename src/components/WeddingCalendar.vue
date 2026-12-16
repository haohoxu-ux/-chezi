<script setup lang="ts">
import { computed, ref } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import type { WeddingDateTier } from '../data/wedding'

const props = defineProps<{markedDates: Record<string, WeddingDateTier>; busy: boolean}>()
const emit = defineEmits<{change: [date: string, tier: WeddingDateTier]}>()
const marking = ref<WeddingDateTier>('热门')
const modes = ['热门', '特别热门', '普通'] as const
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10)
const month = ref(new Date(today.slice(0, 7) + '-01T00:00:00Z'))
const weekdays = ['一', '二', '三', '四', '五', '六', '日']
const year = computed(() => month.value.getUTCFullYear())
const monthIndex = computed(() => month.value.getUTCMonth())
const firstColumn = computed(() => (month.value.getUTCDay() + 6) % 7)
const days = computed(() => {
  const count = new Date(Date.UTC(year.value, monthIndex.value + 1, 0)).getUTCDate()
  return Array.from({length: count}, (_, index) => {
    const number = index + 1
    const date = new Date(Date.UTC(year.value, monthIndex.value, number)).toISOString().slice(0, 10)
    return {number, date, tier: props.markedDates[date] ?? '普通'}
  })
})

function moveMonth(amount: number) {
  month.value = new Date(Date.UTC(year.value, monthIndex.value + amount, 1))
}

function mark(date: string, currentTier: WeddingDateTier) {
  const nextTier = currentTier === marking.value ? '普通' : marking.value
  if (!props.busy && nextTier !== currentTier) emit('change', date, nextTier)
}
</script>

<template>
  <div class="wedding-calendar" aria-label="婚期日历">
    <div class="calendar-modes" role="group" aria-label="选择标注类型">
      <button v-for="mode in modes" :key="mode" type="button" class="admin-secondary calendar-mode"
        :data-tier="mode" :aria-pressed="marking===mode" @click="marking=mode">
        <i aria-hidden="true"></i>{{mode}}日期
      </button>
    </div>
    <div class="calendar-header">
      <button type="button" class="admin-secondary" aria-label="上个月" @click="moveMonth(-1)"><ChevronLeft :size="17"/></button>
      <strong aria-live="polite">{{year}} 年 {{monthIndex + 1}} 月</strong>
      <button type="button" class="admin-secondary" aria-label="下个月" @click="moveMonth(1)"><ChevronRight :size="17"/></button>
    </div>
    <div class="calendar-grid">
      <span v-for="weekday in weekdays" :key="weekday" class="calendar-weekday">{{weekday}}</span>
      <span v-for="n in firstColumn" :key="'empty-' + n" aria-hidden="true"></span>
      <button
        v-for="day in days" :key="day.date" type="button" class="calendar-day"
        :aria-label="day.date+'，'+day.tier+'日期'" :aria-pressed="day.tier!=='普通'" :data-tier="day.tier"
        :aria-current="day.date === today ? 'date' : undefined" :aria-disabled="busy"
        @click="mark(day.date,day.tier)"
      >
        <span>{{day.number}}</span>
        <span v-if="day.tier!=='普通'" class="calendar-tag" aria-hidden="true">{{day.tier}}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.wedding-calendar{--popular:#955c20;--special:#9b3e5a;max-width:720px;margin-block:12px;padding:12px;border:1px solid var(--admin-border);border-radius:10px;background:var(--admin-paper)}
.calendar-modes{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.calendar-modes .calendar-mode{font-size:13px;padding:6px 9px}
.calendar-modes .calendar-mode[aria-pressed=true]{border-color:var(--admin-accent);background:var(--admin-gold-surface)}
.calendar-mode i{width:9px;height:9px;flex:none;border-radius:50%;background:var(--admin-muted)}
.calendar-mode[data-tier=热门] i{background:var(--popular)}
.calendar-mode[data-tier=特别热门] i{background:var(--special)}
.calendar-header{display:flex;gap:8px;justify-content:space-between;align-items:center;margin-bottom:8px}
.calendar-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
.calendar-weekday{text-align:center;color:var(--admin-muted);font-size:12px;padding:6px 0}
.calendar-grid .calendar-day{min-width:0;min-height:46px;display:flex;flex-direction:column;gap:0;border:1px solid var(--admin-border);background:var(--admin-surface);color:var(--admin-ink);padding:3px 0;font-size:14px;font-variant-numeric:tabular-nums}
.calendar-grid .calendar-day:hover{border-color:var(--admin-accent)}
.calendar-grid .calendar-day[aria-current=date]{border-color:var(--admin-accent)}
.calendar-grid .calendar-day[data-tier=热门]{background:var(--popular);border-color:var(--popular);color:#fff}
.calendar-grid .calendar-day[data-tier=特别热门]{background:var(--special);border-color:var(--special);color:#fff}
.calendar-tag{font-size:10px;line-height:1.2;white-space:nowrap}
@media(max-width:430px){.wedding-calendar{padding:7px}.calendar-grid{gap:3px}.calendar-tag{font-size:9px}}
</style>
