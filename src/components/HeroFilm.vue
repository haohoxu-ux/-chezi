<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ArrowRight, Sparkles, ArrowDown, Pause, Play } from 'lucide-vue-next'

const film=ref<HTMLVideoElement>()
const elapsed=ref(0)
const duration=ref(35.52)
const playing=ref(false)
const failed=ref(false)
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const saveData=(navigator as Navigator & {connection?:{saveData:boolean}}).connection?.saveData
const enabled=ref(!reduce.matches && !saveData)
const scenes=[{at:0,name:'桃境迎亲'},{at:10,name:'车队集结'},{at:25.04,name:'双车并肩'}]
const current=computed(()=>elapsed.value>=scenes[2].at?2:elapsed.value>=scenes[1].at?1:0)
const progress=computed(()=>{
  const start=scenes[current.value].at
  return (elapsed.value-start)/((scenes[current.value+1]?.at ?? duration.value)-start)
})
let observer:IntersectionObserver|undefined
let inView=true
function playback(){
  if(enabled.value && inView && !document.hidden) film.value?.play().catch(()=>{playing.value=false})
  else film.value?.pause()
}
function preference(){
  if(reduce.matches){ enabled.value=false; playback() }
}
function toggle(){
  enabled.value=!playing.value
  playback()
}
function seek(i:number){
  if(!film.value)return
  film.value.currentTime=elapsed.value=scenes[i].at
  enabled.value=true
  playback()
}
onMounted(()=>{
  if('IntersectionObserver' in window && film.value){
    observer=new IntersectionObserver(([entry])=>{inView=entry.isIntersecting;playback()})
    observer.observe(film.value)
  }else playback()
  document.addEventListener('visibilitychange',playback)
  reduce.addEventListener('change',preference)
})
onBeforeUnmount(()=>{
  observer?.disconnect()
  document.removeEventListener('visibilitychange',playback)
  reduce.removeEventListener('change',preference)
})
</script>
<template>
<section class="hero" aria-labelledby="hero-title" :class="{rolling:playing && !failed}">
  <div class="film-frame" :class="{street:current>0}">
    <video v-if="!failed" ref="film" src="/assets/videos/wedding-web.mp4" poster="/assets/images/wedding-film.webp"
      muted loop playsinline :preload="enabled?'auto':'none'" aria-label="秦安婚车品牌影像"
      @error="failed=true" @timeupdate="elapsed=film?.currentTime || 0" @loadedmetadata="duration=film?.duration || 35.52"
      @play="playing=true" @pause="playing=false"></video>
  </div>
  <div v-if="!failed" class="petals" aria-hidden="true"><i v-for="n in 9" :key="n" :style="{'--n':n}"></i></div>
  <div class="hero-content wrap">
    <p class="hero-overline">喜元素 001 <i></i> 秦安婚车</p>
    <h1 id="hero-title"><span>花开秦安，</span><span>迎你回家<span class="seal" aria-hidden="true">囍</span></span></h1>
    <svg class="vow" viewBox="0 0 322 36" fill="none" aria-hidden="true">
      <path pathLength="1" d="M2 30 Q86 6 207 20 C261 26 289 26 282 11 C276 0 265 10 260 20 C259 5 249 5 248 14 C247 22 260 34 260 33 C267 19 299 12 320 12"/>
    </svg>
    <p class="hero-intro">挑一辆心仪的婚车，或让 AI 按预算为你搭配。</p>
    <div class="hero-actions">
      <RouterLink class="btn primary" to="/fleet">自己选车算价 <ArrowRight :size="18"/></RouterLink>
      <RouterLink class="btn ghost" to="/advisor"><Sparkles :size="17"/> AI 帮我搭配</RouterLink>
    </div>
  </div>
  <div class="hero-bottom wrap">
    <RouterLink to="/#story" class="scroll-link"><ArrowDown :size="17"/> 探索喜元素</RouterLink>
    <div v-if="!failed" class="film-panel" role="group" aria-label="品牌影像分幕">
      <span class="film-name">{{scenes[current].name}}</span>
      <button v-for="(s,i) in scenes" :key="s.at" @click="seek(i)" :aria-label="'播放第'+(i+1)+'幕：'+s.name"
        :title="s.name" :aria-pressed="i===current" class="chapter">
        0{{i+1}}<span><i :style="{transform:'scaleX('+(i===current?progress:0)+')'}"></i></span>
      </button>
      <button class="circle film-toggle" :aria-label="playing?'暂停品牌影像':'播放品牌影像'" @click="toggle">
        <component :is="playing?Pause:Play" :size="15" fill="currentColor"/>
      </button>
    </div>
  </div>
</section>
</template>
<style scoped>
.hero{height:100svh;min-height:640px;position:relative;isolation:isolate;background:var(--fleet-brand-start);color:#fff9ef;display:flex;align-items:center;overflow:hidden}
.film-frame,.film-frame:after,.petals{position:absolute;inset:0;pointer-events:none}
.film-frame{z-index:-2;background:url('/assets/images/wedding-film.webp') 55% center/cover}
.film-frame video{width:100%;height:100%;object-fit:cover;object-position:55% center}
.film-frame:after{content:"";background:linear-gradient(#170e0d8a,transparent 24%,transparent 64%,var(--fleet-brand-start)),linear-gradient(90deg,#1b100fca,#2414158c 30%,#33171418 65%,transparent)}
.film-frame:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#160a0882 26%,transparent 60%),linear-gradient(#1b0b0859,transparent 24%);opacity:0;transition:opacity .4s}
.film-frame.street:before{opacity:1}
.petals{z-index:-1;overflow:hidden;mask-image:linear-gradient(black 55%,transparent 100%)}
.petals i{position:absolute;top:-5%;left:calc(var(--n)*10%);width:11px;height:16px;background:linear-gradient(130deg,#ffe2d5,#df8d88);border-radius:90% 12% 80% 25%;animation:fall calc(11s + var(--n)*.55s) linear infinite paused;animation-delay:calc(var(--n)*-4.2s)}
.petals i:nth-child(3n){filter:blur(2px);width:15px}
.petals i:nth-child(even){width:7px;height:11px}
.rolling .petals i{animation-play-state:running}
@keyframes fall{
  0%{transform:translate(6vw,0) rotate(10deg);opacity:0}
  18%{opacity:.8}
  35%{transform:translate(-4vw,36svh) rotate(165deg) rotateX(72deg)}
  70%{transform:translate(0,65svh) rotate(310deg) rotateX(195deg);opacity:.6}
  100%{transform:translate(-10vw,98svh) rotate(480deg) rotateX(320deg);opacity:0}
}
.hero-content{padding-block:100px 88px}
.hero-overline{display:flex;align-items:center;gap:14px;font-size:13px;letter-spacing:.24em;color:#ffdbca;margin:0 0 24px}
.hero-overline i{height:1px;width:38px;background:currentColor}
.hero h1{font:500 clamp(58px,min(6.45vw,10.2svh),118px)/1.22 var(--serif);letter-spacing:.055em;text-shadow:0 3px 30px #15060544}
.hero h1>span{display:block;width:fit-content;position:relative}
.hero h1>span+span{color:#ffd6c6}
.seal{position:absolute;left:103%;top:16%;font:600 .32em/1.2 var(--serif);text-align:center;border:1px solid #ffd7ba99;border-radius:13%;background:#a5362d;color:#ffe5c9;padding:.09em .14em;letter-spacing:0;box-shadow:inset 0 0 0 2px #a5362d,inset 0 0 0 3px #ffdeb690;transform:rotate(5deg)}
.vow{display:block;margin:-.35em 0 0 4%;width:clamp(208px,min(27vw,43svh),480px);stroke:#efb79f;stroke-width:1.45;stroke-linecap:round;stroke-dasharray:1;animation:ink 1.25s .48s ease-out both}
@keyframes ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
.hero-intro{font-size:clamp(14px,1.14vw,18px);line-height:1.7;letter-spacing:.06em;margin-top:21px;text-shadow:0 1px 8px #190808}
.hero-actions{display:flex;gap:16px;margin-top:32px}
.hero-actions .btn{min-width:178px;border-radius:40px;min-height:54px;font-size:15px;font-weight:550;padding:0 25px}
.hero-actions .primary{background:linear-gradient(108deg,#ffdfc9,#f3bca9);color:#47251f;box-shadow:0 6px 25px #48120e32}
.hero-actions .ghost{border:1px solid #ffede1a8;background:#32211d55;backdrop-filter:blur(10px);gap:10px}
.hero-actions .ghost:hover{background:#56332eb3}
.hero-actions svg{transition:transform .32s}
.primary:hover svg{transform:translateX(5px)}
.ghost:hover svg{transform:rotate(-18deg) scale(1.16)}
.hero-overline,.hero h1>span,.hero-intro,.hero-actions,.hero-bottom{animation:unveil .8s cubic-bezier(.2,.7,.1,1) both}
.hero h1>span{animation-delay:.08s}.hero h1>span+span{animation-delay:.16s}.hero-intro{animation-delay:.25s}.hero-actions{animation-delay:.32s}.hero-bottom{animation-delay:.45s}
@keyframes unveil{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
.hero-bottom{position:absolute;bottom:clamp(24px,5svh,60px);inset-inline:0;display:flex;align-items:center;justify-content:space-between;color:#fff2e6}
.scroll-link,.film-panel,.chapter{display:flex;align-items:center}
.scroll-link{gap:12px;font-size:12px;letter-spacing:.15em;min-height:44px}
.scroll-link svg{transition:transform .3s}.scroll-link:hover svg{transform:translateY(5px)}
.film-panel{gap:5px}
.film-name{font-size:13px;letter-spacing:.15em;margin-right:15px}
.chapter{color:#ffffffa6;gap:8px;min-height:44px;justify-content:center;padding:0 4px;font:15px Georgia,serif}
.chapter span{display:block;width:22px;height:2px;background:#fff4;transition:width .55s}
.chapter i{display:block;height:100%;background:#ffcebb;transform-origin:left}
.chapter[aria-pressed=true],.chapter:hover{color:#fff6ed}
.chapter[aria-pressed=true] span{width:90px}
.chapter[aria-pressed=true] i{transition:transform .28s linear}
.film-toggle{margin-left:14px;border-color:#ffefdd80;width:44px;height:44px}
@media(max-width:760px){
  .hero{align-items:end;min-height:635px}
  .film-frame{bottom:29%;background-position:74% center}
  .film-frame video{object-position:74% center}
  .film-frame:before{background:linear-gradient(transparent 48%,#210b09a6 78%)}
  .film-frame:after{background:linear-gradient(#1e0e10a6,transparent 26%,transparent 48%,#3317167a 70%,var(--fleet-brand-start)),linear-gradient(70deg,#21100f8c,transparent 50%)}
  .hero-content{padding:0 0 clamp(105px,13svh,145px)}
  .hero-overline{font-size:11px;margin-bottom:14px}
  .hero h1{font-size:clamp(40px,min(12.5vw,6.5svh),64px)}
  .vow{width:clamp(160px,49vw,260px)}
  .hero-intro{margin-top:12px;letter-spacing:0;font-size:clamp(12px,3.5vw,15px)}
  .hero-actions{gap:10px;margin-top:21px}
  .hero-actions .btn{flex:1;min-width:0;min-height:49px;gap:7px;font-size:clamp(13px,3.55vw,15px);padding:0 5px}
  .hero-bottom{bottom:21px}
  .scroll-link{font-size:11px;gap:6px}
  .chapter{font-size:0;gap:0;min-width:28px;padding:0}
  .chapter[aria-pressed=true] span{width:46px}
  .film-toggle{margin-left:6px;width:40px;height:40px}
  .film-name{font-size:11px;margin-right:5px}
}
@media(max-width:365px){.film-name{display:none}}
@media(max-width:760px) and (max-height:640px){
  .hero{min-height:555px}
  .hero-content{padding-bottom:78px}
  .hero-bottom{bottom:12px}
  .hero-overline{margin-bottom:7px}
  .hero-actions{margin-top:13px}
  .hero-intro{margin-top:7px}
  .film-frame{bottom:32%}
}
@media(prefers-reduced-motion:reduce){.petals{display:none}.hero *{animation:none!important}}
</style>
