<script setup lang="ts">
import {computed,onMounted,ref} from 'vue'
import {Check,Download,LoaderCircle,ImagePlus} from 'lucide-vue-next'
import {api,type Catalog} from '../data/wedding'
import {posterThemes,type PosterTemplate} from '../data/weddingPoster'
import {useWork,type Work} from '../data/agentWork'
import DeskPhotos from './DeskPhotos.vue'

const props=defineProps<Work>()
const {request,busy,error}=useWork(props)
const styles:{id:PosterTemplate;title:string;ratio:string}[]=[
  {id:'T001',title:'中式红金',ratio:'2:3'},
  {id:'T002',title:'极简轻奢',ratio:'横版 1.17:1'},
  {id:'T003',title:'新中式官宣',ratio:'9:16'},
  {id:'convoy',title:'婚车纪念',ratio:'3:4'}
]
const template=ref<PosterTemplate>('T001')
const names=computed(()=>template.value==='convoy')
const invite=computed(()=>['T001','T002'].includes(template.value))
const photos=ref<string[]>([]),confirmed=ref(false),name1=ref(''),name2=ref(''),date=ref(''),time=ref(''),venue=ref('')
const head=ref(''),tail=ref(''),count=ref(5),catalog=ref<Catalog>(),result=ref(''),resultTitle=ref('')
const tails=computed(()=>catalog.value?.vehicles.filter(v=>catalog.value?.combos.some(p=>p.head===head.value && p.tail===v.id)))
onMounted(async()=>{try{catalog.value=await api<Catalog>('catalog')}catch{error.value='车型目录暂不可用，请刷新重试'}})
function select(id:PosterTemplate){
  template.value=id;confirmed.value=false;error.value=''
}
async function submit(){
  const data={template:template.value,mode:names.value?'names':'photos',photos:names.value?[]:photos.value,
    name1:name1.value,name2:name2.value,date:date.value,time:invite.value?time.value:'',venue:invite.value?venue.value:'',
    confirmed:confirmed.value,head:head.value,tail:tail.value,count:count.value}
  const response=await request<{image:string}>(data)
  if(response){result.value=response.image;resultTitle.value=posterThemes[template.value].label}
}
</script>
<template>
  <form @submit.prevent="submit">
    <fieldset :disabled="busy">
      <h2>为新人挑一款设计</h2>
      <p>前三款使用新人照片，婚车纪念款只需姓名和车队搭配。</p>
      <div class="desk-themes">
        <button v-for="s in styles" :key="s.id" type="button" :aria-pressed="template===s.id" @click="select(s.id)">
          <span class="desk-cover" :class="s.id"><Check v-if="template===s.id" :size="20"/></span>
          <strong>{{s.title}}</strong><small>{{s.ratio}}</small>
        </button>
      </div>
      <h3>{{posterThemes[template].label}}</h3>
      <template v-if="!names">
        <DeskPhotos v-model="photos" :max="2" label="一张合照或两张单人照"/>
      </template>
      <div v-else class="desk-fields">
        <label>头车<select v-model="head" required @change="tail=''"><option disabled value="">选一辆头车</option>
          <option v-for="v in catalog?.vehicles.filter(v=>v.role==='头车')" :key="v.id" :value="v.id">{{v.name}}</option></select></label>
        <label>尾车<select v-model="tail" required :disabled="!head"><option disabled value="">选择同款尾车</option>
          <option v-for="v in tails" :key="v.id" :value="v.id">{{v.name}}</option></select></label>
        <div class="desk-pills"><button v-for="n in [5,7,9]" :key="n" type="button" :aria-pressed="count===n" @click="count=n">1 + {{n}}</button></div>
      </div>
      <div class="desk-fields">
        <label>男方姓名{{template==='T003'?'（选填）':''}}<input v-model.trim="name1" maxlength="32" :required="template!=='T003'" placeholder="姓名或昵称"></label>
        <label>女方姓名{{template==='T003'?'（选填）':''}}<input v-model.trim="name2" maxlength="32" :required="template!=='T003'" placeholder="姓名或昵称"></label>
        <label>婚礼日期{{!invite?'（选填）':''}}<input v-model="date" type="date" :required="invite"></label>
        <label v-if="invite">婚宴开席时间<input v-model="time" type="time" required></label>
      </div>
      <label v-if="invite">宴会地点<input v-model.trim="venue" maxlength="100" required placeholder="酒店名称、宴会厅"></label>
      <div class="desk-proof">
        <small>文字校对 · {{posterThemes[template].label}}</small>
        <strong>{{name1||'男方'}} &amp; {{name2||'女方'}}</strong>
        <span>{{date||'婚期待确认'}} {{invite?time+' '+venue:''}}</span>
      </div>
      <small>图片为风格示例，生成时使用模板文字描述。交付前请核对人像、姓名和婚宴信息。</small>
      <label v-if="online" class="admin-checkbox"><input v-model="confirmed" required type="checkbox">已核对资料并获得授权，同意发给图像服务商制作海报</label>
      <button class="motor-primary" :disabled="!online || (!names && !photos.length)">
        <component :is="busy?LoaderCircle:ImagePlus" :class="{'desk-spin':busy}" :size="17"/>
        {{!online?'接入图像 API 后可生成':busy?'正在制作海报…':'生成婚礼海报'}}
      </button>
    </fieldset>
    <p v-if="error" class="admin-error" role="alert">{{error}}</p>
    <div v-if="result" class="desk-artwork">
      <h3>最近生成 · {{resultTitle}}</h3><img :src="result" :alt="resultTitle">
      <a :href="result" :download="resultTitle+'.'+result.split(';')[0].split('/')[1]"><Download :size="17"/>下载海报</a>
    </div>
  </form>
</template>
