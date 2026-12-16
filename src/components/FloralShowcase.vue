<script setup lang="ts">
import { ref } from 'vue'
import { ArrowRight, ChevronDown, Maximize2, X } from 'lucide-vue-next'
import { floralLooks, type FloralLook } from '../../pricing/floral.mjs'
import FloralPhoto from './FloralPhoto.vue'

const selected=ref<FloralLook>(floralLooks[0])
const expanded=ref(false)
const previewing=ref(false)
const preview=ref<HTMLDialogElement>()
const caption='AI 头车花艺效果图 · 车型与花材以实际确认为准'
const advisorLink=(look:FloralLook)=>({path:'/advisor',query:{floral:look.id}})

function inspect(look:FloralLook){
  selected.value=look
  previewing.value=true
  preview.value?.showModal()
  preview.value?.scrollTo({top:0})
}
</script>

<template>
  <section id="design" class="section design-section floral-showcase" aria-labelledby="floral-title">
    <div class="wrap">
      <div class="floral-layout reveal">
        <div class="floral-copy">
          <p class="eyebrow"><i></i> FLORAL DESIGN</p>
          <h2 id="floral-title">头车花艺，<br>选你心里的那抹色。</h2>
          <p class="section-desc">切换花艺看上车效果，喜欢的款式可以带给搭配顾问。</p>
          <div class="scheme-tabs" role="group" aria-label="精选头车花艺风格">
            <button v-for="look in floralLooks" :key="look.id" type="button" :aria-pressed="look.id===selected.id"
              :class="{chosen:look.id===selected.id}" @click="selected=look">{{look.name}}</button>
          </div>
          <div class="floral-selection" aria-live="polite">
            <div>
              <h3>{{selected.name}}</h3>
              <p>{{selected.detail}}</p>
            </div>
            <div class="floral-swatches" aria-hidden="true"><i v-for="(color,name) in selected.palette" :key="name" :style="{'--swatch':color}"></i></div>
          </div>
          <div class="floral-actions">
            <RouterLink :to="advisorLink(selected)" class="floral-cta">聊聊这款头车花艺 <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
            <button class="floral-gallery-button" type="button" :aria-expanded="expanded" aria-controls="floral-gallery" @click="expanded=!expanded">
              {{expanded?'收起全部花艺':'对比全部 6 款'}} <ChevronDown :size="16" aria-hidden="true"/>
            </button>
          </div>
        </div>

        <figure class="floral-feature">
          <button class="floral-feature-button" type="button" aria-haspopup="dialog" :aria-label="'查看'+selected.name+'头车花艺详情'" @click="inspect(selected)">
            <FloralPhoto :key="selected.id" :look="selected" lazy/>
            <span class="floral-zoom"><Maximize2 :size="16" aria-hidden="true"/> 查看花艺详情</span>
          </button>
          <figcaption><strong>头车示意 · {{selected.vehicle}}</strong><span>{{caption}}</span></figcaption>
        </figure>
      </div>

      <div v-if="expanded" id="floral-gallery" class="floral-gallery" aria-label="全部头车花艺风格">
        <button v-for="look in floralLooks" :key="look.id" type="button" class="floral-card"
          :class="{current:look.id===selected.id}" aria-haspopup="dialog" @click="inspect(look)">
          <FloralPhoto :look="look" lazy/>
          <span class="floral-card-label"><span><strong>{{look.name}}</strong><small>头车示意 · {{look.vehicle}}</small></span><Maximize2 :size="15" aria-hidden="true"/></span>
        </button>
      </div>
    </div>

    <dialog ref="preview" class="floral-dialog" aria-labelledby="floral-preview-title" @close="previewing=false">
      <header>
        <div><h3 id="floral-preview-title">{{selected.name}} · 头车花艺</h3><p>头车示意 · {{selected.vehicle}}</p></div>
        <button type="button" class="floral-close" autofocus aria-label="关闭花艺效果图" @click="preview?.close()"><X :size="21" aria-hidden="true"/></button>
      </header>
      <div v-if="previewing" class="floral-detail">
        <figure class="floral-detail-visual">
          <FloralPhoto :look="selected"/>
          <div class="floral-angle-strip">
            <img :src="'/assets/floral/'+selected.id+'.jpg'" :alt="selected.vehicle+'头车花艺的正面、侧面和尾部效果'" width="1460" height="1078">
          </div>
          <figcaption class="floral-angle-labels"><span>正面</span><span>侧面</span><span>尾部</span></figcaption>
        </figure>
        <dl class="floral-detail-copy">
          <dt>设计理念</dt>
          <dd>{{selected.detail}}</dd>
          <dt>配色</dt>
          <dd><ul class="floral-detail-palette"><li v-for="(color,name) in selected.palette" :key="name"><i :style="{'--swatch':color}" aria-hidden="true"></i>{{name}}</li></ul></dd>
          <dt>参考花材</dt>
          <dd>{{selected.flowers}}</dd>
          <dt>装饰细节</dt>
          <dd>{{selected.accents}}</dd>
        </dl>
      </div>
      <footer>
        <div><p>{{caption}}</p><a :href="'/assets/floral/'+selected.id+'.jpg'" target="_blank" rel="noopener">打开原始设计图</a></div>
        <RouterLink :to="advisorLink(selected)" class="floral-cta" @click="preview?.close()">聊聊这款头车花艺 <ArrowRight :size="17" aria-hidden="true"/></RouterLink>
      </footer>
    </dialog>
  </section>
</template>

<style scoped>
.floral-showcase{background:radial-gradient(ellipse at 76% 36%,#734637,#341f1d 62%,#291816)}
.floral-layout{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);align-items:center;gap:clamp(22px,5vw,72px)}
.floral-copy h2{margin:12px 0 0}
.floral-copy .section-desc{max-width:30ch}
.floral-copy .scheme-tabs{margin-top:18px;display:grid;grid-template-columns:repeat(3,1fr);max-width:390px}
.floral-copy .scheme-tabs button{padding:10px 4px;color:#fae6db;border-color:#c6a49675;font-size:13px}
.floral-copy .scheme-tabs button:hover{border-color:#f0c9b4}
.floral-feature-button :deep(.floral-photo){animation:curtain .55s ease-out}
@keyframes curtain{from{clip-path:inset(0 12% 0 0);opacity:.45}to{clip-path:inset(0);opacity:1}}
.floral-dialog[open]{animation:arrive .35s both}
.floral-cta svg{transition:transform .3s}
.floral-cta:hover svg{transform:translateX(4px)}
.floral-copy .scheme-tabs .chosen{color:#421c16;background:#eed0bb;border-color:#eed0bb}
.floral-selection{margin-block:18px;min-height:72px;display:flex;justify-content:space-between;align-items:center;gap:10px;border-block:1px solid #d2bba43a;padding:9px 0}
.floral-selection h3{margin:0 0 3px;color:#f4ded0;font-size:19px}
.floral-selection p{margin:0;color:#d5c9bf;font-size:13px;line-height:1.65}
.floral-swatches{display:flex;gap:4px;flex:none}
.floral-swatches i,.floral-detail-palette i{background:var(--swatch);width:13px;height:13px;border-radius:50%;border:1px solid #fff4}
.floral-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px 14px}
.floral-cta,.floral-gallery-button,.floral-zoom,.floral-close{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.floral-cta{min-height:47px;padding:9px 20px;border-radius:30px;background:#ebc4ac;color:#36231e;font-weight:650;font-size:13px}
.floral-cta:hover{background:#f2d5c1}
.floral-gallery-button{min-height:43px;padding:7px 3px;color:#f6e6d8;font-size:13px}
.floral-gallery-button[aria-expanded=true] svg{transform:rotate(180deg)}
.floral-gallery-button svg{transition:transform .2s}
.floral-feature{min-width:0;margin:0;padding:0}
.floral-feature-button,.floral-card{display:block;position:relative;width:100%;padding:0;overflow:hidden;border-radius:14px;text-align:left}
.floral-zoom{position:absolute;bottom:10px;right:10px;padding:6px 9px;background:#211713e8;color:#fff5ec;border:1px solid #ead4c380;border-radius:4px;font-size:12px}
.floral-feature figcaption{display:flex;justify-content:space-between;flex-wrap:wrap;gap:3px 9px;padding:8px 5px 3px;color:#dfd0c4;font-size:11px}
.floral-feature figcaption strong{color:#f4e1d1;font-weight:600}
.floral-gallery{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-top:26px}
.floral-card{border:1px solid #8c74675f;background:#222120;color:#f2e3d6}
.floral-card:is(:hover,.current){border-color:#dfab8c}
.floral-card-label{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 11px;font-size:13px}
.floral-card-label small{display:block;color:#cdbdb2;font-size:11px}
.floral-showcase :is(button,a):focus-visible{outline:2px solid #f5c6a7;outline-offset:3px}
.floral-dialog{width:min(calc(100% - 24px),1040px);max-height:calc(100dvh - 20px);overflow:auto;margin:auto;padding:clamp(13px,2vw,22px);border:1px solid #b18c77;border-radius:10px;color:#f4e5d9;background:#25201e}
.floral-dialog::backdrop{background:#110d0cdc;backdrop-filter:blur(4px)}
.floral-dialog header{display:flex;justify-content:space-between;gap:12px;align-items:flex-start;margin-bottom:15px}
.floral-dialog header h3{font-size:clamp(22px,2.7vw,30px);line-height:1.3}
.floral-dialog header p{font-size:14px;color:#dfcbbc;margin-top:5px}
.floral-close{width:36px;height:36px;flex:none;border:1px solid #786356;border-radius:6px;color:#f4e5d9}
.floral-detail{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);align-items:start;gap:clamp(14px,2.6vw,28px)}
.floral-detail-visual{min-width:0;margin:0}
.floral-detail-visual :deep(.floral-photo){border-radius:5px}
/* All six originals use the same horizontal band for the three angles. */
.floral-angle-strip{position:relative;overflow:hidden;aspect-ratio:1460 / 254;margin-top:7px;border-radius:4px;background:#211b19}
.floral-angle-strip img{display:block;position:absolute;top:-250.4%;left:0;width:100%;height:auto}
.floral-angle-labels{display:grid;grid-template-columns:3fr 4fr 3fr;text-align:center;margin-top:4px;color:#e6d2c4;font-size:13px}
.floral-detail-copy{margin:0;min-width:0}
.floral-detail-copy dt{font-size:17px;font-weight:650;color:#f2cdb3;margin-top:13px;padding-top:11px;border-top:1px solid #d2bba43a}
.floral-detail-copy dt:first-child{margin-top:0;padding-top:0;border-top:0}
.floral-detail-copy dd{margin:4px 0 0;color:#f7eee8;font-size:16px;line-height:1.65}
.floral-detail-palette{display:flex;flex-wrap:wrap;gap:5px 12px;list-style:none;margin:0;padding:0}
.floral-detail-palette li{display:flex;align-items:center;gap:5px;white-space:nowrap;font-size:14px}
.floral-dialog footer{display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:9px 16px;margin-top:15px;border-top:1px solid #d2bba43a;padding-top:12px}
.floral-dialog footer p,.floral-dialog footer a:not(.floral-cta){font-size:13px;color:#dfcbbc}
.floral-dialog footer a:not(.floral-cta){text-decoration:underline;text-underline-offset:3px}
@media(max-width:830px){
  .floral-layout{grid-template-columns:minmax(0,1fr);gap:18px}
  .floral-copy{display:contents}
  .floral-copy .eyebrow{order:0}
  .floral-copy h2{order:1;margin:0;font-size:clamp(25px,6vw,37px);text-wrap:balance}
  .floral-copy .section-desc{display:none}
  .floral-feature{order:2}
  .floral-copy .scheme-tabs{order:3;margin:0;max-width:none}
  .floral-selection{order:4;margin:0}
  .floral-actions{order:5}
  .floral-feature figcaption{font-size:12px}
  .floral-cta{padding-inline:14px}
  .floral-selection{min-height:0}
}
@media(max-width:710px){.floral-detail{grid-template-columns:minmax(0,1fr)}}
@media(max-width:560px){.floral-gallery{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}}
@media(prefers-reduced-motion:reduce){.floral-gallery-button svg{transition:none}}
</style>
