<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ArrowUpRight, ArrowUp, Menu, X, MapPin, Bookmark } from 'lucide-vue-next'
import { draft } from './data/wedding'
import Brand from './components/Brand.vue'
const route = useRoute()
const open = ref(false)
const scrolled = ref(false)
const activeSection = ref('')
const onHero = computed(() => route.path === '/' && !scrolled.value && !open.value)
function scroll() {
  scrolled.value = window.scrollY > 40
  activeSection.value = ''
  if (route.path === '/') {
    for (const id of ['story','fleet','design','culture']) {
      const el = document.getElementById(id)
      if (el && el.getBoundingClientRect().top < 170) activeSection.value = id==='culture'?'story':id
    }
  }
}
function escapeMenu(e: KeyboardEvent) { if (e.key === 'Escape') open.value = false }
watch(() => route.fullPath, () => { open.value = false; requestAnimationFrame(scroll) })
onMounted(() => { scroll(); window.addEventListener('scroll',scroll,{passive:true}); window.addEventListener('keydown',escapeMenu) })
onBeforeUnmount(() => { window.removeEventListener('scroll',scroll); window.removeEventListener('keydown',escapeMenu) })
const links = [{ title:'首页', to:'/', id:'' },{ title:'婚车展厅', to:'/fleet', id:'fleet' },{ title:'头车花艺', to:'/#design', id:'design' },{ title:'搭配顾问', to:'/advisor', id:'advisor' },{ title:'品牌故事', to:'/#story', id:'story' }]
const selected = (id:string) => route.path==='/' ? activeSection.value===id : route.path.slice(1)===id
</script>
<template>
<a href="#main" class="skip">跳至正文</a>
<header v-if="route.path!=='/admin'" class="site-header" :class="{ glass:onHero, expanded:open }">
  <div class="header-inner"><Brand/>
    <nav class="desktop-nav" aria-label="主导航"><RouterLink v-for="l in links" :key="l.to" :to="l.to" :class="{selected:selected(l.id)}">{{ l.title }}</RouterLink></nav>
    <RouterLink v-if="draft.lastPlanId" class="nav-extra saved" :to="{path:'/quote',query:{plan:draft.lastPlanId}}"><Bookmark :size="15"/> 我的方案</RouterLink>
    <span v-else class="nav-extra"><MapPin :size="15"/> 甘肃 · 秦安</span>
    <button class="menu-btn" :aria-expanded="open" aria-controls="mobile-nav" aria-label="导航菜单" @click="open=!open"><component :is="open?X:Menu"/></button>
  </div>
  <nav v-if="open" id="mobile-nav" class="mobile-nav" aria-label="手机导航"><RouterLink v-for="l in links" :key="l.to" :to="l.to" @click="open=false">{{ l.title }} <ArrowUpRight :size="18"/></RouterLink></nav>
</header>
<main id="main"><RouterView :key="route.path"/></main>
<footer v-if="route.path!=='/admin'" class="footer"><div class="wrap footer-top"><Brand/><div><RouterLink to="/fleet">婚车展厅</RouterLink><RouterLink to="/advisor">搭配顾问</RouterLink><a href="/assets/culture/credits.html" target="_blank" rel="noopener">影像出处</a></div><button aria-label="返回顶部" class="circle" @click="windowScroll"><ArrowUp :size="17"/></button></div><div class="wrap footer-bottom"><span>© 2026 QIN'AN WEDDING AI</span><span>甘肃 · 天水 · 秦安</span></div></footer>
</template>
<script lang="ts">
function windowScroll(){window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
</script>
