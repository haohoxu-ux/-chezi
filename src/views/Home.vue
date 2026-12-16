<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ArrowUpRight, ArrowRight, MapPin, Sparkles } from 'lucide-vue-next'
import HeroFilm from '../components/HeroFilm.vue'
import FloralShowcase from '../components/FloralShowcase.vue'
import HomeFleet from '../components/HomeFleet.vue'

const brandValues = [
  {key:'喜',copy:'为幸福而来。'},
  {key:'礼',copy:'让体面有温度。'},
  {key:'诚',copy:'认真对待每一次托付。'},
  {key:'责',copy:'对每一次服务负责。'}
]
const culture = [
  {tab:'凤山',title:'凤山檐下，迎一城喜色。',copy:'抬头看凤山牌楼，层叠的檐线和彩绘勾出秦安的轮廓。将檐下的一抹金借给请柬，再用朱红缎带系上车门，让迎亲从熟悉的风景里启程。',img:'fengshan',place:'秦安 · 凤山',en:'FENGSHAN',url:'/assets/culture/credits.html'},
  {tab:'桃花',title:'借一枝春色，作迎亲花。',copy:'春日的刘坪镇秦洼村，桃花沿着山坡盛开。婚车花艺取一层花瓣粉，配暖白花材与细绿枝叶，把家乡的春意带到新人身边。',img:'',place:'刘坪镇 · 桃花色谱',en:'PEACH BLOSSOM',url:'https://news.cri.cn/n/20250413/1cefebfc-c104-3043-d74e-1758eb2b3285.html'},
  {tab:'大地湾',title:'从一笔陶纹，读懂秦安。',copy:'大地湾博物馆收藏的鱼纹彩陶盆，以弧线勾勒纹饰。把陶土的暖色融进席位卡和车队手册，让古老纹样在婚礼细节中延续。',img:'dadiwan',place:'秦安 · 大地湾博物馆',en:'DADIWAN',url:'/assets/culture/credits.html'},
  {tab:'女娲',title:'把团圆的祝愿，带回家。',copy:'陇城镇传承着女娲祭典。我们从当地人对平安与团圆的祈愿出发，以一封写给新人的家书，作为迎亲仪式的开篇。',img:'',place:'陇城镇 · 祝愿手记',en:'NÜWA HERITAGE',url:'https://www.tianshui.gov.cn/wlj/info/2712/132072.htm'},
  {tab:'古建筑',title:'一面红墙，映照新喜。',copy:'兴国寺红墙、木构与层叠的屋檐，是秦安街巷里熟悉的景致。让婚礼的朱砂红与这片古建筑的色彩呼应，为车队留下一张温暖的合影。',img:'xingguo',place:'秦安 · 兴国寺',en:'XINGGUO TEMPLE',url:'/assets/culture/credits.html'}
]
const c = ref(0)
const story = computed(()=>culture[c.value])
let observer:IntersectionObserver|undefined
onMounted(()=>{
 if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
 observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('seen');observer?.unobserve(e.target)}}),{threshold:0.05})
 document.querySelectorAll('.reveal').forEach(el=>{el.classList.add('will-reveal');observer?.observe(el)})
})
onBeforeUnmount(()=>observer?.disconnect())
</script>
<template>
<HeroFilm/>
<section id="story" class="fleet-brand" aria-labelledby="fleet-brand-title">
  <div class="wrap fleet-brand-inner reveal">
    <span class="fleet-brand-mark" aria-hidden="true"></span>
    <h2 id="fleet-brand-title">喜元素 <i>001</i></h2>
    <p class="fleet-brand-roman" lang="en">XIYUANSU 001</p>
    <p class="fleet-brand-promise">以车为礼，<wbr>为幸福启程。</p>
    <p class="fleet-brand-copy">让喜悦有仪式，让托付有回应，让幸福有始有终。</p>
    <dl class="fleet-brand-values">
      <div v-for="value in brandValues" :key="value.key">
        <dt>{{value.key}}</dt>
        <dd>{{value.copy}}</dd>
      </div>
    </dl>
    <p class="fleet-brand-location"><MapPin :size="15" aria-hidden="true"/> 甘肃省天水市秦安县</p>
  </div>
</section>
<HomeFleet/>
<FloralShowcase/>
<section class="section story-section" id="culture"><div class="wrap">
  <div class="section-heading reveal"><div><p class="eyebrow"><i></i> ROOTED IN QIN'AN</p><h2>婚礼的灵感，<em>生长在秦安。</em></h2></div><span class="place"><MapPin :size="14"/> 中国 · 甘肃 · 秦安</span></div>
  <div class="story-layout reveal"><div class="story-visual" :key="story.tab">
    <img v-if="story.img" :src="'/assets/culture/'+story.img+'.webp'" :alt="story.place+'实景摄影'" loading="lazy">
    <div v-else class="story-swatch" :class="{clay:c===3}"><img src="/blossom.svg" alt=""><span>{{c===1?'桃花粉':'朱砂红'}}</span></div>
    <span class="photo-caption"><MapPin :size="13"/> {{story.place}} <b>/ {{story.en}}</b></span></div>
    <div class="story-copy"><div class="culture-tabs" aria-label="秦安文化主题"><button v-for="(s,i) in culture" :key="s.tab" :aria-pressed="i===c" :class="{chosen:i===c}" @click="c=i">{{s.tab}}</button></div><h3>{{story.title}}</h3><p>{{story.copy}}</p><a :href="story.url" target="_blank" rel="noopener" class="inline-link">文化与影像出处 <ArrowUpRight :size="16"/></a></div></div>
</div></section>
<section class="finale" aria-labelledby="finale-title">
  <div class="wrap reveal">
    <img src="/blossom.svg" width="40" height="40" alt="">
    <h2 id="finale-title">你们的婚期，定了吗？</h2>
    <p>告诉我们婚期、路线和预算，看看哪支车队适合你们。</p>
    <div><RouterLink to="/advisor" class="btn"><Sparkles :size="17"/> 聊聊我的婚礼</RouterLink><RouterLink to="/fleet" class="inline-link">自己选车算价 <ArrowRight :size="16"/></RouterLink></div>
  </div>
</section>
</template>

<style scoped>
.fleet-brand{
  isolation:isolate;
  padding-block:clamp(50px,6vw,84px);

  background:radial-gradient(ellipse at 50% 65%,#a34f3633,transparent 68%),linear-gradient(180deg,var(--fleet-brand-start) 0%,#602d24 55%,#51271f 100%);
  color:#f6dfbe;
  text-align:center;
}
.fleet-brand-inner{max-width:850px}
.fleet-brand-mark{
  display:block;
  width:94px;
  height:58px;
  margin:0 auto 12px;
  /* The original mark occupies this region of the supplied 1075 × 541 design. */
  background:url('/assets/images/xiyuansu-001-brand.png') no-repeat -490px -84px / 1075px 541px;
  filter:brightness(.73) contrast(2.1);
  mix-blend-mode:screen;
}
#fleet-brand-title{
  color:inherit;
  font:700 clamp(35px,5vw,62px)/1.15 var(--sans);
  letter-spacing:.07em;
}
#fleet-brand-title i{
  font:italic 450 .66em/1 Georgia,serif;
  letter-spacing:.025em;
}
.fleet-brand-roman{
  margin:6px 0 0;
  font:600 12px/1.5 Georgia,serif;
  letter-spacing:.23em;
}
.fleet-brand-promise{
  margin:clamp(23px,3.4vw,38px) 0 0;
  font:500 clamp(24px,3.2vw,39px)/1.45 var(--serif);
  text-wrap:balance;
}
.fleet-brand-copy{
  margin:10px auto 0;
  max-width:38em;
  color:#f2d5b9;
  font-size:clamp(14px,1.4vw,16px);
  line-height:1.8;
  text-wrap:balance;
}
.fleet-brand-values{
  display:grid;
  grid-template-columns:repeat(4,minmax(0,1fr));
  gap:16px;
  margin:clamp(24px,4vw,40px) auto 0;
  max-width:720px;
}
.fleet-brand-values dt{
  color:#f1cda5;
  font:600 clamp(23px,2.7vw,32px)/1.2 var(--serif);
}
.fleet-brand-values dd{margin:7px 0 0;font-size:13px;line-height:1.6}
.fleet-brand-location{
  display:inline-flex;
  align-items:center;
  gap:6px;
  margin:clamp(24px,3.5vw,37px) 0 0;
  color:#efd1b0;
  font-size:13px;
}
@media(max-width:600px){
  .fleet-brand-values{grid-template-columns:repeat(2,minmax(0,1fr));gap:19px 12px;max-width:350px}
}
.fleet-brand-values div{position:relative;transition:transform .45s}
.fleet-brand-values div:hover{transform:translateY(-5px)}
.fleet-brand-values div+div:before{content:"";position:absolute;inset:6% auto 6% -8px;width:1px;background:linear-gradient(transparent,#edc99d88,transparent)}
.story-section{background:#fff9f1;color:#452921}
.story-section h2{letter-spacing:0}
.story-section em{color:#994d3e}
.story-visual{border-radius:15px;aspect-ratio:1.6}
.culture-tabs button{font-size:13px;min-height:38px}
.culture-tabs button.chosen{background:#773b32;border-color:#773b32}
.finale{text-align:center;padding:clamp(55px,7vw,100px) 0;background:linear-gradient(#351d19b3,#2b1917),url('/assets/images/wedding-film.webp') center 42%/cover;color:#fff2e3}
.finale img{margin:auto auto 18px}
.finale h2{letter-spacing:.03em;font-size:clamp(26px,3.1vw,52px)}
.finale p{font-size:15px;line-height:1.8;margin:16px auto 29px;text-wrap:balance;color:#f6dfd2}
.finale .wrap>div{display:flex;justify-content:center;align-items:center;gap:24px;flex-wrap:wrap}
.finale .btn{border-radius:35px;background:#f6cbb6;color:#55281e;gap:9px;font-size:14px;min-height:48px}
.finale .inline-link{font-size:14px;gap:9px}
@media(max-width:600px){
  .story-section h2 em{display:block}
  .fleet-brand-values div:nth-child(3):before{display:none}
  .culture-tabs{justify-content:space-between;gap:3px}
  .culture-tabs button{padding:7px 2.2vw;font-size:12px}
  .finale .wrap>div{gap:12px}
  .finale .inline-link{font-size:13px}
}
</style>
