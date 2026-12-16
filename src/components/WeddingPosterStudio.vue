<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowDown, CarFront, Check, Clock3, Download, ImagePlus, Images, Sparkles, X } from 'lucide-vue-next'
import { api } from '../data/wedding'
import { posterThemes, preparePortrait, type PosterMode, type PosterTemplate } from '../data/weddingPoster'

const props=defineProps<{planId:string;date:string;vehicleImage?:string}>()
type PhotoTemplate=Exclude<PosterTemplate,'convoy'>
const expanded=ref(false)
const mode=ref<PosterMode>('photos')
const photoTemplate=ref<PhotoTemplate>('T001')
const photoTemplates=[
  {key:'T001',caption:'红灯笼与暖金色'},
  {key:'T002',caption:'香槟色与留白'},
  {key:'T003',caption:'红白配色与喜字'}
] as const
const template=computed<PosterTemplate>(()=>mode.value==='names'?'convoy':photoTemplate.value)
const invite=computed(()=>template.value==='T001' || template.value==='T002')
const name1=ref(''), name2=ref(''), venue=ref('')
const hour=ref(''), minute=ref('00')
const minutes=Array.from({length:60},(_,n)=>String(n).padStart(2,'0'))
const hours=minutes.slice(0,24)
const time=computed(()=>hour.value?`${hour.value}:${minute.value}`:'')
const photos=ref<{file:File;url:string}[]>([])
const confirmed=ref(false)
const ready=ref(false), checking=ref(true), busy=ref(false)
const statusError=ref(''), error=ref(''), result=ref('')
const resultLabel=ref('')
const resultExtension=ref('png')
const needsNames=computed(()=>mode.value==='names' || invite.value)
const missingDetails=computed(()=>{
  if(mode.value==='photos' && photos.value.length===0) return '先选择一到两张照片。'
  if(needsNames.value && (!name1.value || !name2.value)) return '请填写两位新人的姓名或昵称。'
  if(invite.value && !time.value) return '请选择婚宴开席时间。'
  if(invite.value && !venue.value) return '请填写婚宴地点。'
  if(!confirmed.value) return '请勾选确认信息。'
  return ''
})
const formHeading=ref<HTMLElement>(), resultHeading=ref<HTMLElement>()
let request:AbortController|undefined
let disposed=false

async function checkAvailability(){
  checking.value=true;statusError.value=''
  try{ready.value=(await api<{enabled:boolean}>('wedding-poster/status')).enabled}
  catch{ready.value=false;statusError.value='海报服务状态暂时无法读取。'}
  finally{checking.value=false}
}
onMounted(checkAvailability)
watch([name1,name2,time,venue],()=>{confirmed.value=false})
onBeforeUnmount(()=>{
  disposed=true
  request?.abort()
  if(result.value) URL.revokeObjectURL(result.value)
  for(const photo of photos.value) URL.revokeObjectURL(photo.url)
})
function focusSection(heading?:HTMLElement){
  heading?.focus({preventScroll:true})
  heading?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
}
async function toggleStudio(){
  expanded.value=!expanded.value
  if(expanded.value){
    await nextTick()
    focusSection(formHeading.value)
  }
}
function chooseMode(next:PosterMode){
  if(mode.value===next) return
  mode.value=next
  confirmed.value=false
  error.value=''
}
function chooseTemplate(next:PhotoTemplate){
  if(photoTemplate.value===next) return
  photoTemplate.value=next
  confirmed.value=false
  error.value=''
}
function selectPhotos(event:Event){
  const input=event.target as HTMLInputElement
  const selected=Array.from(input.files??[])
  input.value=''
  if(!selected.length) return
  if(photos.value.length+selected.length>2){error.value='最多上传两张照片，请先移除多余的照片。';return}
  if(selected.some(file=>!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>15*1024*1024)){
    error.value='请选择不超过 15 MB 的 JPG、PNG 或 WebP 照片。'
    return
  }
  photos.value.push(...selected.map(file=>({file,url:URL.createObjectURL(file)})))
  confirmed.value=false;error.value=''
}
function removePhoto(index:number){
  const [removed]=photos.value.splice(index,1)
  if(removed) URL.revokeObjectURL(removed.url)
  confirmed.value=false
}
async function generate(){
  if(!ready.value || busy.value || missingDetails.value) return
  busy.value=true;error.value=''
  const order={
    mode:mode.value,template:template.value,name1:name1.value,name2:name2.value,
    time:invite.value?time.value:'',venue:invite.value?venue.value:'',confirmed:true
  }
  const controller=new AbortController()
  request=controller
  try{
    const portraits=order.mode==='photos'?await Promise.all(photos.value.map(p=>preparePortrait(p.file))):[]
    if(order.mode==='photos' && !portraits.length) throw new Error('请上传一到两张照片。')
    const response=await fetch('/api/plans/'+encodeURIComponent(props.planId)+'/wedding-poster',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...order,photos:portraits}),signal:controller.signal
    })
    if(!response.ok){
      const data=await response.json().catch(()=>null)
      throw new Error(data?.error || '海报生成失败，请稍后重试。')
    }
    const output=await response.blob()
    if(disposed) return
    if(result.value) URL.revokeObjectURL(result.value)
    result.value=URL.createObjectURL(output)
    resultLabel.value=posterThemes[order.template].label
    resultExtension.value=output.type==='image/jpeg'?'jpg':output.type==='image/webp'?'webp':'png'
    await nextTick()
    if(!disposed) focusSection(resultHeading.value)
  }catch(e){
    if(!disposed) error.value=(e as Error).message
  }finally{
    busy.value=false
    request=undefined
  }
}
</script>

<template>
<section id="wedding-poster-studio" class="wedding-poster-studio" aria-labelledby="wedding-poster-title">
  <header class="studio-invitation">
    <div class="studio-invitation-copy">
      <div class="studio-receipt" role="status"><Check :size="16" aria-hidden="true"/> 婚车方案已提交</div>
      <p class="studio-follow-up">车队会联系你确认档期和费用。</p>
      <h2 id="wedding-poster-title" tabindex="-1">把你们的喜事，<br>做成一张海报。</h2>
      <p class="studio-intro">用相片做婚礼邀请函，或给选好的婚车配上你们的名字。保存高清图，发给亲友或分享到朋友圈。</p>
      <button class="studio-start" type="button" :aria-expanded="expanded" aria-controls="wedding-poster-builder" :disabled="busy" @click="toggleStudio">
        {{expanded?'收起定制':'挑一款婚礼海报'}} <ArrowDown :size="17" aria-hidden="true"/>
      </button>
    </div>
    <div class="studio-invitation-art" aria-hidden="true">
      <div class="invitation-sample invitation-sample-light">
        <span class="sample-image sample-T002"></span><span class="sample-title">诚邀亲友</span>
      </div>
      <div class="invitation-sample invitation-sample-red">
        <span class="sample-image sample-T001"></span><span class="sample-title">婚礼邀请函</span>
      </div>
    </div>
  </header>

  <div v-show="expanded" id="wedding-poster-builder" class="studio-builder">
    <div class="studio-builder-heading">
      <h3 ref="formHeading" tabindex="-1">定制你们的婚礼海报</h3>
      <span class="studio-date">婚期 <time :datetime="date">{{date}}</time></span>
    </div>
    <div class="poster-builder-grid" :class="{'poster-builder-grid--result':result}">
      <form class="studio-form" @submit.prevent="generate">
        <fieldset :disabled="busy">
          <div class="studio-modes" role="group" aria-label="定制方式">
            <button class="studio-mode" type="button" :aria-pressed="mode==='photos'" @click="chooseMode('photos')">
              <Images :size="20" aria-hidden="true"/>
              <span>用新人照片</span>
            </button>
            <button class="studio-mode" type="button" :aria-pressed="mode==='names'" @click="chooseMode('names')">
              <CarFront :size="21" aria-hidden="true"/>
              <span>只填两位姓名</span>
            </button>
          </div>

          <template v-if="mode==='photos'">
            <div class="studio-step-heading">
              <h4>选一个喜欢的样式</h4><span>样式示例</span>
            </div>
            <div class="studio-themes" role="group" aria-label="选择海报样式">
              <button v-for="item in photoTemplates" :key="item.key" type="button" class="studio-theme"
                :aria-label="posterThemes[item.key].label" :aria-pressed="photoTemplate===item.key" @click="chooseTemplate(item.key)">
                <span class="studio-theme-art" :class="'theme-'+item.key" aria-hidden="true">
                  <span class="sample-image" :class="'sample-'+item.key"></span>
                  <span v-if="photoTemplate===item.key" class="theme-selected"><Check :size="14"/></span>
                </span>
                <span class="studio-theme-label"><strong>{{posterThemes[item.key].label}}</strong><small>{{item.caption}}</small></span>
              </button>
            </div>
          </template>
          <div v-else class="studio-convoy">
            <img :src="vehicleImage || '/assets/images/fleet-line.webp'" alt="">
            <div><h4>婚车纪念海报</h4><p>用你们选好的车队，配上两位新人的名字和婚期。</p></div>
          </div>

          <div class="studio-customize">
            <h4>填入你们的婚礼信息</h4>
            <div v-if="mode==='photos'" class="studio-upload">
              <label v-if="photos.length<2" class="studio-upload-target">
                <ImagePlus :size="22" aria-hidden="true"/>
                <span><strong>{{photos.length?'再选一张照片':'选择新人照片'}}</strong><small>一张合照，或两张单人照。单张不超过 15 MB。</small></span>
                <input :aria-label="photos.length?'再选一张照片':'选择新人照片'" type="file" accept="image/jpeg,image/png,image/webp"
                  :multiple="photos.length===0" @change="selectPhotos">
              </label>
              <ul v-if="photos.length" class="studio-photos" aria-label="已选照片">
                <li v-for="(photo,index) in photos" :key="photo.url">
                  <img :src="photo.url" :alt="'已选照片 '+(index+1)">
                  <button type="button" :aria-label="'移除照片 '+(index+1)" @click="removePhoto(index)"><X :size="15" aria-hidden="true"/></button>
                </li>
              </ul>
            </div>
            <div class="studio-fields">
              <label>男方姓名{{needsNames?'':'（选填）'}}<input v-model.trim="name1" :required="needsNames" maxlength="32" placeholder="姓名或昵称"></label>
              <label>女方姓名{{needsNames?'':'（选填）'}}<input v-model.trim="name2" :required="needsNames" maxlength="32" placeholder="姓名或昵称"></label>
              <template v-if="invite">
                <div class="studio-serving-time" role="group" aria-labelledby="poster-serving-title" aria-describedby="poster-serving-example">
                  <span id="poster-serving-title"><Clock3 :size="15" aria-hidden="true"/> 婚宴开席时间</span>
                  <div class="studio-time-inputs">
                    <select v-model="hour" aria-label="开席小时" required>
                      <option value="" disabled>选小时</option>
                      <option v-for="option in hours" :key="option" :value="option">{{option}} 时</option>
                    </select>
                    <select v-model="minute" aria-label="开席分钟" required>
                      <option v-for="option in minutes" :key="option" :value="option">{{option}} 分</option>
                    </select>
                  </div>
                  <p id="poster-serving-example">填婚宴正式开席的时间。例如晚上 6 点，选 18 时 00 分。</p>
                  <p v-if="time" class="studio-time-preview" role="status">邀请函将显示「开席时间 {{time}}」</p>
                </div>
                <label>婚宴地点<input v-model.trim="venue" maxlength="100" placeholder="酒店和宴会厅" required></label>
              </template>
            </div>
            <label class="studio-confirm">
              <input v-model="confirmed" type="checkbox" required>
              <span v-if="mode==='photos'">我已核对婚礼信息，并获得照片中人物的同意，允许图像服务使用这些照片和填写的信息制作海报。</span>
              <span v-else>我已核对新人姓名和婚期，并同意图像服务使用这些信息制作海报。</span>
            </label>
            <p v-if="error" class="form-error" role="alert">{{error}}</p>
            <div class="studio-actions">
              <button type="submit" class="studio-submit" :disabled="!ready || busy || !!missingDetails"
                :aria-describedby="!ready || missingDetails?'poster-next-step':undefined">
                <Sparkles :size="16" aria-hidden="true"/> {{busy?'正在生成…':invite?'生成婚礼邀请函':'生成分享海报'}}
              </button>
              <p v-if="busy" class="studio-next" role="status">通常需要一两分钟，请保持页面打开。</p>
              <p v-else-if="checking" id="poster-next-step" class="studio-next" role="status">正在检查海报生成服务…</p>
              <div v-else-if="!ready" class="studio-next studio-offline">
                <p id="poster-next-step" role="status">{{statusError || '海报生成暂未开放。你可以先选照片、填信息，照片暂留在当前页面。'}}</p>
                <button class="wedding-link" type="button" @click="checkAvailability">重新检查</button>
              </div>
              <p v-else-if="missingDetails" id="poster-next-step" class="studio-next">{{missingDetails}}</p>
            </div>
          </div>
        </fieldset>
      </form>

      <figure v-if="result" class="studio-result">
        <figcaption><h4 ref="resultHeading" tabindex="-1">你们的{{resultLabel}}已做好</h4></figcaption>
        <img :src="result" :alt="resultLabel+'成品'">
        <a class="studio-submit" :href="result" :download="'喜元素001-'+resultLabel+'.'+resultExtension"><Download :size="17" aria-hidden="true"/> 下载高清图片</a>
        <p>请核对姓名和婚礼信息，再保存分享给亲友。</p>
      </figure>
    </div>
  </div>
</section>
</template>

<style scoped>
.wedding-poster-studio{
  --studio-wine:#7c2534;
  --studio-ink:#382622;
  --studio-muted:#6c5149;
  --studio-line:#e7d7cc;
  margin-top:22px;
  scroll-margin-top:98px;
  color:var(--studio-ink);
}
.studio-invitation{
  display:grid;
  grid-template-columns:minmax(0,1fr) minmax(233px,.72fr);
  align-items:center;
  gap:clamp(15px,3vw,42px);
  padding:clamp(25px,5vw,64px);
  border-radius:18px;
  overflow:hidden;
  background:radial-gradient(ellipse at 95% 10%,#a84e53 0%,transparent 64%),#591f2b;
  color:#fff5eb;
}
.studio-invitation-copy{position:relative;z-index:1}
.studio-receipt{display:inline-flex;align-items:center;gap:6px;color:#f8dfc8;font-size:14px;font-weight:650}
.studio-follow-up{color:#f2d1c8;margin:3px 0 19px;font-size:13px}
.studio-invitation h2{color:inherit;font:600 clamp(33px,5vw,62px)/1.14 var(--serif,serif);letter-spacing:-.035em;margin:0}
.studio-intro{color:#fae8df;font-size:14px;line-height:1.85;max-width:26rem;margin-top:14px}
.studio-start,.studio-submit{
  display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;
  padding:10px 18px;border:1px solid transparent;border-radius:8px;font-size:14px;font-weight:700;
}
.studio-start{margin-top:19px;background:#f8e5d0;color:#55202a}
.studio-start:hover{background:#fff1e1}
.studio-start[aria-expanded=true] svg{transform:rotate(180deg)}
.studio-invitation-art{
  position:relative;
  display:grid;
  place-items:center;
  justify-self:center;
  width:min(100%,360px);
  aspect-ratio:1.24;
  isolation:isolate;
}
.studio-invitation-art::before{
  content:"";
  position:absolute;
  width:79%;
  aspect-ratio:1;
  border-radius:50%;
  background:#e9a98529;
  box-shadow:0 0 0 1px #f3c6ad52,0 0 0 13px #f3c6ad19;
}
.invitation-sample{
  position:absolute;
  width:49%;
  padding:6px;
  border-radius:9px;
  box-shadow:0 15px 32px #2609198c;
  text-align:center;
}
.invitation-sample-red{background:#781e29;color:#ffe2a8;left:11%;top:17%;transform:rotate(-9deg)}
.invitation-sample-light{background:#f9eadd;color:#79323b;right:9%;top:8%;transform:rotate(10deg)}
.sample-image{
  display:block;
  aspect-ratio:1;
  width:100%;
  background-image:url('/assets/images/wedding-poster-examples.jpg');
  background-size:300% 100%;
  background-repeat:no-repeat;
  border-radius:4px 4px 0 0;
}
.sample-T001{background-position:left center}
.sample-T002{background-position:center}
.sample-T003{background-position:right center}
.sample-title{display:block;padding:8px 3px 5px;font:600 clamp(11px,1.6vw,20px)/1.2 var(--serif,serif)}
.studio-builder{
  margin-top:12px;
  padding:clamp(16px,4vw,38px);
  background:#fffcf7;
  border:1px solid var(--studio-line);
  border-radius:16px;
}
.studio-builder-heading,.studio-step-heading{display:flex;align-items:center;justify-content:space-between;gap:8px 12px;flex-wrap:wrap}
.studio-builder-heading{margin-bottom:16px}
.studio-builder h3{font:600 clamp(24px,3.8vw,35px)/1.2 var(--serif,serif)}
.studio-builder h4{font:675 17px/1.4 var(--sans,sans-serif)}
.studio-builder-heading h3,.studio-result h4{scroll-margin-top:105px}
.studio-date{padding:6px 10px;border-radius:20px;background:#f3e8df;color:#683b35;white-space:nowrap;font-size:12px}
.poster-builder-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:clamp(18px,3vw,32px)}
.poster-builder-grid--result{grid-template-columns:minmax(0,1fr) minmax(210px,.56fr)}
.studio-form fieldset{border:0;margin:0;padding:0;min-width:0}
.studio-modes{
  display:inline-flex;flex-wrap:wrap;gap:4px;padding:4px;
  border-radius:24px;background:#f2e8de;
}
.studio-mode{
  display:inline-flex;align-items:center;gap:7px;min-height:38px;
  padding:7px 14px;border-radius:20px;color:#6b4540;font-size:13px;font-weight:650;
  transition:background-color .18s,color .18s,box-shadow .18s;
}
.studio-mode>svg{flex:none;width:17px}
.studio-mode[aria-pressed=true]{color:var(--studio-wine);background:#fffdf9;box-shadow:0 2px 7px #5b27181a}
.studio-upload-target strong{display:block;font-size:14px}
.studio-theme small,.studio-upload-target small{display:block;margin-top:2px;color:var(--studio-muted);font-size:12px;line-height:1.5}
.studio-step-heading{margin:21px 0 9px}
.studio-step-heading>span{font-size:12px;color:var(--studio-muted)}
.studio-themes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(9px,1.8vw,18px)}
.studio-theme{
  display:grid;align-content:start;gap:8px;min-width:0;text-align:left;
  border-radius:12px;transition:transform .2s;
}
.studio-theme-art{
  display:block;position:relative;overflow:hidden;aspect-ratio:4/3;
  border-radius:10px;transition:box-shadow .2s;
}
.studio-theme-art .sample-image{
  height:100%;aspect-ratio:auto;background-size:300% auto;
  border-radius:0;transition:transform .24s ease-out;
}
.theme-T001{background:#801f27;color:#ffe4ab}
.theme-T002{background:#f2e4d1;color:#683436}
.theme-T003{background:#f8ebe2;color:#a12131}
.studio-theme[aria-pressed=true] .studio-theme-art{box-shadow:0 0 0 2px #fffcf7,0 0 0 4px var(--studio-wine)}
.studio-theme[aria-pressed=true] strong{color:var(--studio-wine)}
.theme-selected{
  position:absolute;top:7px;right:7px;
  display:grid;place-items:center;width:24px;height:24px;border:1px solid #fff5ed;border-radius:50%;
  background:var(--studio-wine);color:#fff;
}
.studio-theme-label{display:block;padding-inline:1px;overflow-wrap:anywhere}
.studio-theme-label strong{display:block;font-size:clamp(12px,1.6vw,16px);line-height:1.4}
.studio-theme:focus-visible,.studio-mode:focus-visible{outline:2px solid var(--studio-wine);outline-offset:5px}
@media(hover:hover){
  .studio-mode:hover:not([aria-pressed=true]){background:#f9f2eb;color:var(--studio-wine)}
  .studio-theme:hover{transform:translateY(-3px)}
  .studio-theme:hover .sample-image{transform:scale(1.05)}
  .studio-theme:not([aria-pressed=true]):hover .studio-theme-art{box-shadow:0 9px 18px #5d292132}
}
.studio-convoy{display:flex;gap:13px;align-items:center;padding:10px;margin-top:13px;border-radius:10px;background:#f2e7dc}
.studio-convoy img{width:clamp(70px,25%,120px);aspect-ratio:1.35;border-radius:6px;object-fit:cover}
.studio-convoy p,.studio-result p{font-size:13px;line-height:1.65;color:var(--studio-muted)}
.studio-customize{
  margin-top:23px;padding:clamp(13px,2.8vw,22px);
  border-radius:12px;background:#f8f0e8;
}
.studio-upload{margin-top:11px}
.studio-upload-target{
  position:relative;display:inline-flex;align-items:center;gap:10px;
  padding:7px 10px 7px 7px;border-radius:10px;color:#6b2e34;
  transition:background-color .18s;
}
.studio-upload-target>svg{box-sizing:content-box;flex:none;padding:8px;border-radius:50%;background:#f0d9d5}
.studio-upload-target:hover{background:#f3e3db}
.studio-upload-target:focus-within{outline:2px solid var(--studio-wine);outline-offset:2px}
.studio-upload-target input{position:absolute;inset:0;width:100%;height:100%;cursor:pointer;opacity:0}
.studio-photos{list-style:none;padding:0;display:flex;gap:8px;margin:10px 0 0}
.studio-photos li{position:relative}
.studio-photos img{display:block;width:88px;height:88px;object-fit:cover;background:#e9d9cc;border-radius:8px}
.studio-photos button{
  position:absolute;right:3px;top:3px;display:grid;place-items:center;width:31px;height:31px;
  border-radius:50%;background:#492831e8;color:#fff;
}
.studio-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px 18px;margin-block:14px}
.studio-fields label{display:grid;gap:6px;min-width:0;font-size:14px;font-weight:550}
.studio-fields input,.studio-time-inputs select{
  min-width:0;width:100%;min-height:43px;padding:8px 10px;border:0;border-bottom:1px solid #cbb7aa;
  border-radius:6px 6px 0 0;background:#fffdf9;font:inherit;color:inherit;
}
.studio-fields{align-items:start}
.studio-fields input:focus-visible,.studio-time-inputs select:focus-visible{outline:2px solid var(--studio-wine);outline-offset:1px}
.studio-serving-time{display:grid;gap:6px;min-width:0}
.studio-serving-time>span{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:550}
.studio-serving-time>span svg{color:var(--studio-wine)}
.studio-time-inputs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.studio-time-inputs select{font-size:14px;font-variant-numeric:tabular-nums}
.studio-serving-time p{font-size:12px;line-height:1.55;color:var(--studio-muted)}
.studio-serving-time .studio-time-preview{color:var(--studio-wine);font-weight:650}
.studio-confirm{display:flex;align-items:flex-start;gap:8px;color:var(--studio-muted);font-size:13px;line-height:1.55;margin-bottom:14px}
.studio-confirm input{margin-top:3px;accent-color:var(--studio-wine);flex:none}
.studio-actions{display:flex;align-items:center;gap:8px 12px;flex-wrap:wrap}
.studio-submit{border-color:var(--studio-wine);background:var(--studio-wine);color:#fff7ef}
.studio-submit:hover:not(:disabled){background:#62202b;border-color:#62202b}
.studio-start:disabled,.studio-submit:disabled{opacity:.62;cursor:not-allowed}
.studio-next{font-size:12px;line-height:1.55;color:var(--studio-muted)}
.studio-offline{display:flex;flex-wrap:wrap;align-items:center;gap:0 10px}
.studio-offline .wedding-link{font-size:12px}
.studio-result{align-self:start;display:grid;gap:10px;margin:0;padding:12px;border:1px solid var(--studio-line);border-radius:12px;background:#fcf2e8}
.studio-result img{width:100%;height:auto;display:block;border-radius:8px}
.studio-result .studio-submit{text-align:center}
@media(max-width:760px){
  .poster-builder-grid--result{grid-template-columns:1fr}
  .studio-result{width:min(100%,368px);margin-inline:auto}
}
@media(max-width:620px){
  .studio-invitation{grid-template-columns:1fr;gap:13px}
  .studio-invitation-art{width:min(78%,265px)}
  .sample-title{font-size:clamp(12px,3vw,17px)}
}
@media(max-width:410px){
  .studio-mode{padding-inline:9px;gap:5px}
  .studio-mode>svg{width:15px}
  .studio-theme small{font-size:10px}
  .studio-fields{grid-template-columns:1fr}
}
@media(prefers-reduced-motion:reduce){
  .studio-theme,.studio-theme-art,.studio-theme-art .sample-image,.studio-mode,.studio-upload-target{transition:none}
  .studio-theme:hover,.studio-theme:hover .sample-image{transform:none}
}
</style>
