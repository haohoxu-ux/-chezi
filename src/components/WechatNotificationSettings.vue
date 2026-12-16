<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Bell, CircleHelp, RefreshCw, Send } from 'lucide-vue-next'
import { api } from '../data/wedding'
import { notificationLabels, type WechatNotificationSettings } from '../data/wechatNotifications'

const emit=defineEmits<{sessionExpired:[];openPlan:[id:string]}>()
const path='admin/wechat-notifications'
const saved=ref<WechatNotificationSettings>()
const enabled=ref(false), adminUrl=ref(''), key=ref(''), clearKey=ref(false)
const busy=ref(false), loadingRecords=ref(false), error=ref(''), notice=ref('')
const changed=computed(()=>!saved.value || enabled.value!==saved.value.enabled || adminUrl.value!==saved.value.adminUrl || !!key.value || clearKey.value)
const formatter=new Intl.DateTimeFormat('zh-CN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Shanghai'})
let poll:ReturnType<typeof setInterval>

function apply(config:WechatNotificationSettings){
  saved.value=config
  enabled.value=config.enabled
  adminUrl.value=config.adminUrl
  key.value=''
  clearKey.value=false
}
function report(cause:unknown){
  error.value=(cause as Error).message
  if(error.value==='请先登录管理后台') emit('sessionExpired')
}
async function load(){
  if(busy.value) return
  busy.value=true;error.value=''
  try{apply(await api<WechatNotificationSettings>(path))}
  catch(cause){report(cause)}
  finally{busy.value=false}
}
async function refreshRecords(silent=false){
  if(loadingRecords.value || !saved.value) return
  loadingRecords.value=true
  if(!silent) error.value=''
  try{
    const latest=await api<WechatNotificationSettings>(path)
    if(saved.value) saved.value.recent=latest.recent
  }catch(cause){if(!silent || (cause as Error).message==='请先登录管理后台') report(cause)}
  finally{loadingRecords.value=false}
}
async function save(){
  if(!saved.value || busy.value) return
  busy.value=true;error.value='';notice.value=''
  try{
    apply(await api<WechatNotificationSettings>(path,{
      version:saved.value.version,enabled:enabled.value,adminUrl:adminUrl.value,key:key.value,clearKey:clearKey.value
    }))
    notice.value='微信接单提醒设置已保存。'
  }catch(cause){report(cause)}
  finally{busy.value=false}
}
async function send(kind:'test'|'retry',id?:string){
  if(busy.value) return
  busy.value=true;error.value='';notice.value=''
  try{
    await api(path+'/'+kind,id?{id}:{})
    notice.value=kind==='test'?'测试已排队。请在微信查看 WPush 公众号消息。':'已加入重发队列。'
    await refreshRecords()
  }catch(cause){report(cause)}
  finally{busy.value=false}
}
onMounted(()=>{
  void load()
  poll=setInterval(()=>{
    if(!busy.value && saved.value?.recent.some(row=>row.status==='accepted' || row.status==='sending' || row.status==='queued')){
      void refreshRecords(true)
    }
  },5000)
})
onBeforeUnmount(()=>clearInterval(poll))
</script>

<template>
  <section class="admin-box wechat-settings">
    <header class="admin-row">
      <h2><Bell :size="19" aria-hidden="true"/> 微信公众号接单提醒</h2>
      <span v-if="saved" class="admin-status" :data-status="saved.enabled?'已联系':'待联系'">{{saved.enabled?'已开启':'已关闭'}}</span>
    </header>
    <p class="admin-help">客户成功留资后，WPush 会向绑定的微信发送客户称呼、手机尾号、婚期、区域和车队搭配。完整客资在驾驶舱查看。</p>
    <div class="wechat-bind">
      <CircleHelp :size="18" aria-hidden="true"/>
      <div>
        <strong>绑定车队长微信</strong>
        <p>登录 WPush，用要收提醒的微信扫码关注公众号，然后复制该账号的 API Key 填到下方。</p>
        <a href="https://wpush.cn/channels" target="_blank" rel="noopener noreferrer">去 WPush 绑定微信</a>
        <a href="https://wpush.cn/settings" target="_blank" rel="noopener noreferrer">获取 API Key</a>
      </div>
    </div>
    <p v-if="error" role="alert" class="admin-error">{{error}}</p>
    <p v-if="notice" role="status" class="admin-notice">{{notice}}</p>
    <form v-if="saved" @submit.prevent="save">
      <fieldset :disabled="busy">
        <label class="admin-checkbox"><input v-model="enabled" type="checkbox" :disabled="clearKey"> 启用新留资提醒</label>
        <div class="admin-form-grid">
          <label>WPush API Key
            <input v-model.trim="key" type="password" autocomplete="new-password" maxlength="128" :disabled="clearKey"
              :placeholder="saved.hasKey?'已配置，留空保留':'粘贴 WPush API Key'">
          </label>
          <label>手机可访问的驾驶舱地址（选填）
            <input v-model.trim="adminUrl" type="url" maxlength="320" placeholder="https://admin.example.com">
          </label>
          <label v-if="saved.hasKey" class="admin-checkbox">
            <input v-model="clearKey" type="checkbox" :disabled="!!key" @change="clearKey && (enabled=false)"> 清除已保存密钥
          </label>
        </div>
        <p class="admin-help">地址留空也会发送咨询摘要。需要查看完整客资时，可在「方案与客资」按咨询编号查找。</p>
        <div class="admin-service-actions">
          <button type="submit">保存提醒设置</button>
          <button type="button" class="admin-secondary" :disabled="changed || !saved.hasKey" @click="send('test')">
            <Send :size="15" aria-hidden="true"/> 发送测试通知
          </button>
        </div>
        <p class="admin-help admin-service-help">先保存密钥，再发送一条包含虚构咨询的测试通知。测试时可以先关闭自动提醒。</p>
      </fieldset>
    </form>
    <button v-else-if="!busy" type="button" class="admin-secondary" @click="load">重新载入设置</button>
  </section>

  <section v-if="saved" class="admin-box wechat-deliveries">
    <header class="admin-row">
      <h2>最近投递</h2>
      <button type="button" class="admin-secondary" :disabled="loadingRecords || busy" @click="refreshRecords()">
        <RefreshCw :size="15" aria-hidden="true"/> 刷新状态
      </button>
    </header>
    <p class="admin-help">「WPush 已受理」表示通知已进入平台队列。「平台确认已投递」来自平台回执。</p>
    <p v-if="!saved.recent.length" class="ops-empty">还没有微信通知记录。</p>
    <ol v-else class="wechat-delivery-list">
      <li v-for="record in saved.recent" :key="record.id" class="admin-record wechat-delivery">
        <div>
          <strong>{{record.kind==='test'?'测试通知':'新婚车咨询'}}</strong>
          <small v-if="record.leadId">{{record.leadId}}</small>
          <small>{{record.sentAt?'发送于':'更新于'}} {{formatter.format(record.sentAt??record.updatedAt)}}</small>
          <small v-if="record.messageId">WPush 消息 ID {{record.messageId}}</small>
          <p v-if="record.error" class="wechat-error">{{record.error}}</p>
        </div>
        <div class="wechat-record-actions">
          <span class="admin-status" :data-status="record.status==='delivered'?'已联系':record.status==='failed'?'待核档':'待联系'">{{notificationLabels[record.status]}}</span>
          <button v-if="record.planId" class="admin-secondary" type="button" :disabled="busy" @click="emit('openPlan',record.planId)">查看咨询</button>
          <button v-if="record.kind==='lead' && record.status==='failed'" class="admin-secondary" type="button"
            :disabled="busy || !saved.enabled" @click="send('retry',record.id)">重发提醒</button>
        </div>
      </li>
    </ol>
  </section>
</template>

<style scoped>
.wechat-settings h2{display:flex;align-items:center;gap:9px}
.wechat-settings fieldset{margin:0;padding:0;border:0;min-width:0}
.wechat-bind{display:flex;gap:10px;margin:16px 0;padding:14px;background:var(--admin-inner,#15191f);border:1px solid var(--admin-line);border-radius:8px}
.wechat-bind>svg{flex:none;color:var(--admin-accent);margin-top:2px}
.wechat-bind p{margin:5px 0 7px;color:var(--admin-muted);font-size:13px;line-height:1.55}
.wechat-bind a{display:inline-block;margin-right:16px;color:var(--admin-accent);font-size:13px;text-decoration:underline;text-underline-offset:3px}
.wechat-deliveries{margin-top:18px}
.wechat-delivery-list{display:grid;gap:9px;margin:12px 0 0;padding:0;list-style:none}
.wechat-delivery{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap}
.wechat-delivery small{display:block;overflow-wrap:anywhere}
.wechat-record-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.wechat-error{margin:4px 0 0;color:var(--admin-danger,#f49c8a);font-size:13px}
</style>
