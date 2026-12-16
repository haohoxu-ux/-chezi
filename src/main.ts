import { createApp, nextTick } from 'vue'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import Home from './views/Home.vue'
import { recordPageView } from './data/analytics'
import './style.css'
import './customer.css'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', component: Home },
    { path: '/fleet', component: () => import('./views/Fleet.vue'), meta: { title: '自己选车算价' } },
    { path: '/advisor', component: () => import('./views/Advisor.vue'), meta: { title: '聊聊我想要的婚礼' } },
    { path: '/quote', component: () => import('./views/Quote.vue'), meta: { title: '我的婚车报价' } },
    { path: '/admin', component: () => import('./views/Admin.vue'), meta: { title: '车队后台' } },
    { path: '/agents/:pathMatch(.*)*', redirect: '/fleet' },
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ],
  async scrollBehavior(to, from, saved) {
    await nextTick()
    if (to.hash && document.getElementById(to.hash.slice(1))) return {
      el: to.hash, top: document.querySelector('.header-inner')?.clientHeight ?? 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    }
    if (saved) return saved
    if (to.path !== from.path || from.hash || to.path === '/') return { top: 0 }
  }
})
let lastPublicPage=''
router.afterEach((to,_,failure) => {
  if(failure) return
  document.title = (to.meta.title || '秦安婚车 AI') + " · QIN'AN WEDDING AI"
  if(to.path==='/admin'){lastPublicPage='';return}
  const page=to.fullPath.split('#')[0]
  if(page!==lastPublicPage){
    lastPublicPage=page
    recordPageView()
  }
})
createApp(App).use(router).mount('#app')
