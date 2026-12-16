import {readFileSync as readPrompt} from 'node:fs'
import {checkNetwork} from './model-network.mjs'

import catalogSeed from './catalog.json' with {type:'json'}
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { advise,advisorPrompt,testAdvisorConnection } from './advisor.mjs'
import { DEFAULT_DATE_FEES, TAIL_COUNTS, requireValue, validDate } from './pricing.mjs'
import { posterBase,posterDefaults,testPosterGeneration } from './posters.mjs'
import { advisorEndpoint,checkModelList,connectionKey,ModelServiceError } from './model-connection.mjs'
import { imageModelForAdvisorMessage,isImageOnlyModel } from '../pricing/model-compatibility.mjs'
import { operationsStats } from './operations.mjs'
import { analyzeBrief, canGenerateBrief } from './operations-brief.mjs'
import { createWPushNotifications, wpushAdminUrl, wpushDefaults } from './wpush.mjs'
import marketplaceAgents from '../src/data/marketplace-agents.json' with {type:'json'}
import { initialPrompt,runAgent } from './agent-work.mjs'

const digest = value => createHash('sha256').update(value).digest('hex')
const revision = value => digest(JSON.stringify(value)).slice(0, 24)
const statuses = ['待联系', '已联系', '待核档']
const defaults=new Map(marketplaceAgents.map(({slug})=>[slug,initialPrompt(slug)]))
const units = { 乡镇: ['整单', '每台'], 山路: ['整单', '每台'], 高速: ['整单'] }
const dateTiers = ['普通','热门','特别热门']
function string(value, max, label, required = true) {
  requireValue(typeof value === 'string' && value.length <= max && (!required || value.trim()), '请检查' + label)
  return value.trim()
}
function amount(value) {
  requireValue(value === null || (Number.isFinite(value) && value >= 0 && value <= 1000000 && Math.abs(Math.round(value * 100) - value * 100) < 1e-6), '金额或公里数应为非负数，最多两位小数')
  return value
}
function checkDateFees(data) {
  return {popular:amount(data?.popular),special:amount(data?.special)}
}
function list(value, limit, label) {
  requireValue(Array.isArray(value) && value.length <= limit, '请检查' + label)
  return value
}
function oneOf(value, choices, label) {
  requireValue(choices.includes(value), '请检查' + label)
  return value
}
function photoType(bytes) {
  if (bytes.length < 16) return ''
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) && bytes.toString('ascii',12,16) === 'IHDR') return 'image/png'
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return ''
}

export function createAdmin({ db, env, base, notices={mail:false}, wpushHttp }) {
  db.exec(`CREATE TABLE IF NOT EXISTS admin_settings (name TEXT PRIMARY KEY, payload TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS vehicle_photos (id TEXT PRIMARY KEY, mime TEXT NOT NULL, image BLOB NOT NULL);`)
  const get = (key, fallback) => {
    const row = db.prepare('SELECT payload FROM admin_settings WHERE name=?').get(key)
    return row ? JSON.parse(row.payload) : (key === 'catalog' ? catalogSeed : fallback)
  }
  const put = (key, value) => db.prepare('INSERT INTO admin_settings VALUES (?,?) ON CONFLICT(name) DO UPDATE SET payload=excluded.payload').run(key, JSON.stringify(value))
  const wechatSettings=()=>get('wechat-notifications',wpushDefaults)
  const notifications=createWPushNotifications(db,wechatSettings,wpushHttp)
  function wechatPublic(){
    const settings=wechatSettings()
    return {enabled:settings.enabled,adminUrl:settings.adminUrl,hasKey:!!settings.key,version:revision(settings),recent:notifications.recent()}
  }
  function saveWechatSettings(raw,previous){
    requireValue(typeof raw.enabled==='boolean','请检查微信提醒开关')
    requireValue(raw.clearKey===undefined || typeof raw.clearKey==='boolean','请检查密钥设置')
    const entered=string(raw.key??'',128,'WPush API Key',false)
    requireValue(!entered || /^WPUSH[A-Za-z0-9_-]{8,123}$/i.test(entered),'请检查 WPush API Key 格式')
    const key=raw.clearKey?'':entered||previous.key
    requireValue(!raw.enabled || key,'启用前请填写 WPush API Key')
    const adminUrl=wpushAdminUrl(string(raw.adminUrl??'',320,'驾驶舱地址',false))
    put('wechat-notifications',{enabled:raw.enabled,key,adminUrl})
    if(key!==previous.key) notifications.settingsChanged(key)
  }
  db.exec('CREATE TABLE IF NOT EXISTS admin_sessions(id TEXT PRIMARY KEY, expiry INTEGER NOT NULL)')
  const sessions={
    has:id=>!!db.prepare('SELECT 1 FROM admin_sessions WHERE id=? AND expiry>?').get(id,Date.now()),
    set:(id,expiry)=>db.prepare('INSERT INTO admin_sessions VALUES (?,?)').run(id,expiry),
    delete:id=>db.prepare('UPDATE admin_sessions SET expiry=0 WHERE id=?').run(id)
  }
  const attempts = new Map()
  const stockImages = new Set([...(base.allVehicles || base.vehicles),...catalogSeed.vehicles].map(v=>v.image))
  const template = {
    vehicles: base.allVehicles || base.vehicles,
    routes: base.routes, dates: base.dates
  }
  function catalog() {
    // The old single rate cannot set separate prices for the two distance bands.
    const raw = get('catalog', template)
    const routes = Object.fromEntries(Object.keys(units).map(key => [key,raw.routes[key]]))
    return {vehicles:raw.vehicles, dates:raw.dates, routes, distanceFees:raw.distanceFees ?? {over30:null,over50:null}, dateFees:raw.dateFees ?? DEFAULT_DATE_FEES}
  }
  function rules() {
    const raw = catalog()
    const live = base.live ?? env.PRICING_MODE === 'live'
    const vehicles = raw.vehicles.filter(v => v.status === '已核准' || (!live && v.status === '试配'))
    const preview = !live && vehicles.some(v => v.status === '试配')
    return { ...base, ...raw, allVehicles: raw.vehicles, vehicles, preview, version: revision([base.version, raw, live, TAIL_COUNTS]) }
  }
  function checkCatalog(data) {
    const ids = new Map()
    const vehicles = list(data.vehicles, 250, '车型清单').map((raw, index) => {
      const name = typeof raw?.name === 'string' ? raw.name.trim() : ''
      const label = name || '第 ' + (index + 1) + ' 个车型'
      const id = typeof raw?.id === 'string' ? raw.id.trim() : ''
      requireValue(id && raw.id.length <= 64 && /^[a-z][a-z0-9-]+$/.test(id),
        '「' + label + '」的车型编号格式有误。请填 2–64 位，以小写字母开头，可用小写字母、数字和短横线。')
      requireValue(!ids.has(id), '「' + label + '」的车型编号与「' + ids.get(id) + '」重复。')
      ids.set(id, label)
      const role = oneOf(raw.role, ['头车','跟车'], '用途')
      const max = role === '头车' ? 1 : TAIL_COUNTS.at(-1)
      const unitPrices = list(raw.unitPrices || [], max, '单车价格').map(amount)
      const image = string(raw.image, 200, '车型图片')
      const photoId = image.match(/^\/api\/vehicle-photo\/([a-f0-9]{64})$/)?.[1]
      requireValue(stockImages.has(image) || (photoId && db.prepare('SELECT 1 FROM vehicle_photos WHERE id=?').get(photoId)), '请上传车型照片')
      return { id, name: string(raw.name, 80, '车型名称'), role, price: amount(raw.price), unitPrices,
        status: oneOf(raw.status, ['试配','已核准','下架'], '上架状态'), region: oneOf(raw.region, ['全部','县城','乡镇'], '适用地区'),
        image, caption: string(raw.caption, 100, '图片说明') }
    })
    const routes = {}
    for (const [key, options] of Object.entries(units)) {
      const r = data.routes?.[key]
      requireValue(r && typeof r.approved === 'boolean', '请核对路线规则')
      const value = amount(r.value)
      const unit = oneOf(r.unit, options, '路线计费单位')
      requireValue(!r.approved || value !== null, '已核准费率须填写金额')
      routes[key] = { unit, value, approved: r.approved }
    }
    const distanceFees = {over30:amount(data.distanceFees?.over30), over50:amount(data.distanceFees?.over50)}
    requireValue(data.dates && typeof data.dates === 'object' && !Array.isArray(data.dates) && Object.keys(data.dates).length <= 3660, '请检查婚期日历')
    const dates = {}
    for (const [day, row] of Object.entries(data.dates)) {
      requireValue(validDate(day) && row && typeof row.approved === 'boolean', '请检查婚期日期')
      const tier = oneOf(row.tier, dateTiers, '婚期档位')
      dates[day] = { tier, approved: row.approved }
    }
    return { vehicles, routes, dates, distanceFees, dateFees:checkDateFees(data.dateFees) }
  }
  const endpoint = env.ADVISOR_API_URL || 'https://api.openai.com/v1/chat/completions'
  const advisorDefault = { enabled: Boolean(env.ADVISOR_API_KEY && env.ADVISOR_MODEL), model: env.ADVISOR_MODEL || 'gpt-4o-mini', prompt: readPrompt(new URL('./advisor-prompt.txt',import.meta.url),'utf8').trim() || advisorPrompt, articles: [] }
  function settings() { return get('advisor', advisorDefault) }
  function posterSettings() { return get('wedding-poster', posterDefaults) }
  function posterPublic() {
    const value=posterSettings()
    const {key,...settings}=value
    return {...settings,apiBase:posterBase(value.apiBase),hasKey:!!key,version:revision(value)}
  }
  function savePosterSettings(raw, previous) {
    requireValue(typeof raw.enabled==='boolean','请选择是否启用婚礼海报')
    const apiBase=posterBase(raw.apiBase)
    const model=string(raw.model,150,'图像模型')
    const prompt=string(raw.prompt,24000,'海报提示词')
    const key=connectionKey(raw,previous.key,previous.apiBase,apiBase)
    requireValue(!raw.enabled || key,'启用婚礼海报前请填写 API 密钥')
    put('wedding-poster',{enabled:raw.enabled,apiBase,model,prompt,key})
  }
  function advisorEnv() {
    const a = settings()
    const online=a.enabled && !isImageOnlyModel(a.model)
    const articles = a.articles.filter(k => k.status === '发布' && k.audience === '对客').map(({title,body,scope,source}) => ({title,body,scope,source}))
    return {
      ADVISOR_API_URL: online ? a.endpoint || endpoint : '', ADVISOR_MODEL: a.model, ADVISOR_API_KEY: online ? a.key ?? env.ADVISOR_API_KEY ?? '' : '',
      ADVISOR_SYSTEM_PROMPT: a.prompt, ADVISOR_KNOWLEDGE: JSON.stringify(articles)
    }
  }
  function dashboardStats(range,model=advisorEnv()){
    const fleet=rules()
    return operationsStats(db,range,fleet.allVehicles,notices,canGenerateBrief(model),fleet.vehicles)
  }
  let briefInFlight=false
  let briefRequestedAt=0
  function advisorPublic() {
    const a = settings()
    return { enabled: a.enabled, model: a.model, prompt: a.prompt, articles: a.articles, endpoint:a.endpoint || endpoint,
      hasKey: Boolean(a.key ?? env.ADVISOR_API_KEY), version: revision(a) }
  }
  function saveAdvisor(raw) {
    const a = settings()
    requireValue(typeof raw.enabled === 'boolean', '请选择顾问开关')
    const model = string(raw.model, 150, '模型名称'), prompt = string(raw.prompt, 8000, '系统提示词')
    requireValue(!isImageOnlyModel(model),imageModelForAdvisorMessage)
    const previousUrl=a.endpoint || endpoint
    const address=raw.endpoint===undefined || raw.endpoint===previousUrl ? previousUrl : advisorEndpoint(raw.endpoint)
    const effectiveKey=connectionKey(raw,a.key ?? env.ADVISOR_API_KEY,previousUrl,address)
    const key=raw.clearKey || raw.key?.trim()?effectiveKey:a.key
    requireValue(!raw.enabled || effectiveKey, '启用在线模型前请填写密钥')
    const articles = list(raw.articles, 100, '知识条目').map(r => ({
      title: string(r.title, 120, '知识标题'), body: string(r.body, 4000, '正文'), scope: string(r.scope, 200, '适用范围', false),
      source: string(r.source, 200, '来源', false), status: oneOf(r.status,['草稿','发布','下架'],'发布状态'),
      audience: oneOf(r.audience,['对客','内部'],'可见范围')
    }))
    requireValue(JSON.stringify(articles.filter(r => r.status === '发布' && r.audience === '对客')).length <= 16000, '已发布对客资料总长度超过 16000 字符')
    put('advisor', { enabled: raw.enabled, model, prompt, key, articles, endpoint:address===endpoint?undefined:address })
  }
  const probes=new Map()
  async function probe(kind,task){
    const now=Date.now()
    const prior=probes.get(kind)
    if(prior?.active || prior && now-prior.started<2500){
      return {ok:false,message:'测试请求正在处理或刚结束，请稍后再试。'}
    }
    const state={active:true,started:now}
    probes.set(kind,state)
    try{return await task()}
    catch(error){
      return {ok:false,message:error instanceof ModelServiceError?error.message:
        error.name==='TimeoutError'?'读取 API 响应超时，请稍后再试。':'未能读取服务商响应，请核对地址和网络后重试。'}
    }finally{state.active=false}
  }
  function agentSettings(slug) {
    return get('marketplace:'+slug, {endpoint:'',model:'',key:'',prompt:defaults.get(slug)})
  }
  function agentPublic(value) {
    const {key, ...settings} = value
    return {...settings, hasKey:!!key, version:revision(value)}
  }
  function saveAgent(slug, raw, previous) {
    const address = string(raw.endpoint, 500, 'API 地址', false)
    const endpoint = address ? (slug==='poster-designer'?posterBase(address):advisorEndpoint(address)) : ''
    const model = string(raw.model, 150, '模型名称', false)
    const prompt = string(raw.prompt, 32000, '系统提示词')
    const key = connectionKey(raw,previous.key,previous.endpoint,endpoint || previous.endpoint)
    requireValue(!key || endpoint,'保留密钥时请填写接口地址')
    const value = {endpoint, model, prompt, key}
    put('marketplace:'+slug, value)
    return agentPublic(value)
  }
  function plans(url) {
    const q = string(url.searchParams.get('q') || '', 100, '搜索词', false)
    const date = url.searchParams.get('date') || '', page = Number(url.searchParams.get('page') || '1')
    const filter = oneOf(url.searchParams.get('filter') || 'all',['all','leads','pending'],'客户筛选')
    requireValue((!date || validDate(date)) && Number.isSafeInteger(page) && page > 0 && page <= 1000000, '请检查查询条件')
    const where = ` FROM plans p LEFT JOIN leads l ON l.id=p.lead_id
      WHERE (?='' OR json_extract(p.payload,'$.trip.date')=?)
      AND (?='all' OR (p.lead_id IS NOT NULL AND (?='leads' OR p.follow_status<>'已联系')))
      AND (?='' OR instr(p.id,?)>0 OR instr(l.id,?)>0 OR instr(json_extract(l.payload,'$.contact.name'),?)>0 OR instr(json_extract(l.payload,'$.contact.phone'),?)>0 OR instr(json_extract(l.payload,'$.contact.wechat'),?)>0)`
    const args = [date,date,filter,filter,q,q,q,q,q,q]
    return { total: db.prepare('SELECT count(*) n'+where).get(...args).n,
      rows: db.prepare(`SELECT p.id,p.created_at,p.source,p.lead_id,p.follow_status,
        json_extract(p.payload,'$.trip.date') date,json_extract(p.payload,'$.quote.total') total,
        json_extract(p.payload,'$.quote.count') count,json_extract(l.payload,'$.contact.name') name,
        (SELECT json_extract(line.value,'$.name') FROM json_each(p.payload,'$.quote.lines') line WHERE json_extract(line.value,'$.role')='头车' LIMIT 1) head,
        (SELECT json_extract(line.value,'$.name') FROM json_each(p.payload,'$.quote.lines') line WHERE json_extract(line.value,'$.role')='跟车' LIMIT 1) tail`+where+
        " ORDER BY CASE WHEN ?='all' THEN p.created_at ELSE l.created_at END DESC,p.id DESC LIMIT 30 OFFSET ?").all(...args,filter,(page-1)*30) }
  }
  function detail(id) {
    const row = db.prepare(`SELECT p.*,l.payload AS lead,l.created_at AS submitted_at FROM plans p LEFT JOIN leads l ON l.id=p.lead_id WHERE p.id=?`).get(id)
    if (!row) return null
    const {lead,payload,visitor,request_key,fingerprint,...other} = row
    return {...other, payload:JSON.parse(payload), contact:lead ? JSON.parse(lead).contact : null, notification:notifications.forLead(row.lead_id)}
  }
  async function photo(req,res,path) {
    const id = path.match(/^\/api\/vehicle-photo\/([a-f0-9]{64})$/)?.[1]
    const row = id && req.method === 'GET' && db.prepare('SELECT mime,image FROM vehicle_photos WHERE id=?').get(id)
    if (!row) { res.writeHead(404); res.end(); return }
    const image=row.image.length?Buffer.from(row.image):await db.cloudPhoto(id)
    res.writeHead(200, {'Content-Type':row.mime,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"})
    res.end(image)
  }
  async function upload(req) {
    const chunks = []
    let size = 0
    for await (const chunk of req) {
      size += chunk.length
      requireValue(size <= 5*1024*1024, '照片最多 5 MB')
      chunks.push(chunk)
    }
    const image = Buffer.concat(chunks), mime = photoType(image)
    requireValue(mime && req.headers['content-type'] === mime, '请上传 JPG、PNG 或 WebP 照片')
    const id = digest(image)
    db.prepare('INSERT OR IGNORE INTO vehicle_photos VALUES (?,?,?)').run(id,mime,image)
    return { image:'/api/vehicle-photo/'+id }
  }
  async function handle(req,res,path,readBody,send) {
    if (!path.startsWith('/api/admin/')) return false
    const respond = (code,body) => { send(code,body); return true }
    const now = Date.now(), method = req.method
    
    for (const [ip,a] of attempts) if (now >= a.end) attempts.delete(ip)
    const token = (req.headers.cookie || '').match(/(?:^|;\s*)fleet_session=([a-f0-9]{64})(?:;|$)/)?.[1]
    const session = token && digest(token)
    const cookie = (value, age) => res.setHeader('Set-Cookie', 'fleet_session='+value+'; Path=/api/admin; HttpOnly; SameSite=Strict; Max-Age='+age+(req.socket.encrypted || env.NODE_ENV==='production' || env.ADMIN_HOST || env.ADMIN_SECURE_COOKIE==='1' ? '; Secure' : ''))
    if (method === 'POST' && path === '/api/admin/login') {
      
      if (!env.ADMIN_PASSWORD) return respond(503,{error:'请在服务端设置 ADMIN_PASSWORD'})
      const ip = req.socket.remoteAddress || 'local'
      const current = attempts.get(ip) || {end:now+15*60000,n:0}
      if (current.n >= 8) return respond(429,{error:'尝试次数过多，请在 15 分钟后再试'})
      const raw = await readBody(req)
      if (typeof raw.password !== 'string' || raw.password.length > 1024 || !timingSafeEqual(Buffer.from(digest(raw.password)),Buffer.from(digest(env.ADMIN_PASSWORD)))) {
        current.n++; attempts.set(ip,current)
        return respond(401,{error:'管理密码不正确'})
      }
      attempts.delete(ip)
      if (session) sessions.delete(session)
      const value = randomBytes(32).toString('hex')
      sessions.set(digest(value),now+8*3600000)
      cookie(value,8*3600)
      return respond(200,{ok:true})
    }
    if (!session || !sessions.has(session)) return respond(401,{error:'请先登录管理后台'})
    if (method === 'GET' && path === '/api/admin/agents') {
      const agents = marketplaceAgents.map(({slug,name}) => ({
        slug,name,
        configured:Object.values(agentSettings(slug)).every(Boolean)
      }))
      return respond(200,{agents})
    }
    if (path.startsWith('/api/admin/agents/')) {
      const execute=path.endsWith('/run')
      const slug = path.slice('/api/admin/agents/'.length,execute?-4:undefined)
      if (!marketplaceAgents.some(agent => agent.slug === slug)) return respond(404,{error:'未找到智能体'})
      if(execute){
        if(method!=='POST') return respond(405,{error:'请求方法不支持'})
        const data=await readBody(req)
        const config=agentSettings(slug)
        requireValue(data.version===revision(config),'智能体配置已更新，请刷新后重新开始')
        return respond(200,await runAgent(slug,config,data,slug==='poster-designer'?rules().vehicles:[]))
      }
      if (method === 'GET') return respond(200,agentPublic(agentSettings(slug)))
      if (method === 'POST') {
        const raw = await readBody(req)
        const previous = agentSettings(slug)
        if (raw.version !== revision(previous)) return respond(409,{error:'配置已更新，请重新打开智能体'})
        return respond(200,saveAgent(slug,raw,previous))
      }
      return respond(405,{error:'请求方法不支持'})
    }
    if (method === 'GET') {
      if (path === '/api/admin/session') return respond(200,{ok:true})
      if (path === '/api/admin/stats') {
        const range=new URL(req.url,'http://localhost').searchParams.get('range') || 'today'
        return respond(200,dashboardStats(range))
      }
      if (path === '/api/admin/catalog') { const data = catalog(); return respond(200,{...data,version:revision(data)}) }
      if (path === '/api/admin/advisor') return respond(200,advisorPublic())
      if (path === '/api/admin/wedding-poster') return respond(200,posterPublic())
      if (path === '/api/admin/wechat-notifications') return respond(200,wechatPublic())
      if (path === '/api/admin/plans') return respond(200,plans(new URL(req.url,'http://localhost')))
      if (path.startsWith('/api/admin/plans/')) {
        const row = detail(path.slice('/api/admin/plans/'.length))
        return row ? respond(200,row) : respond(404,{error:'未找到方案'})
      }
    }
    if (method === 'POST') {
      if (path === '/api/admin/logout') { sessions.delete(session); cookie('',0); return respond(200,{ok:true}) }
      if (path === '/api/admin/photo') return respond(201,await upload(req))
      const data = await readBody(req)
      if(path==='/api/admin/model-network/test')return respond(200,await probe('network',checkNetwork))
      if (path === '/api/admin/wechat-notifications'){
        const previous=wechatSettings()
        if(data.version!==revision(previous)) return respond(409,{error:'微信提醒设置已更新，请重新打开设置'})
        saveWechatSettings(data,previous)
        if(!env.CLOUD_STORAGE)void notifications.flush().catch(()=>console.error('微信提醒队列暂不可用'))
        return respond(200,wechatPublic())
      }
      if (path === '/api/admin/wechat-notifications/test' || path === '/api/admin/wechat-notifications/retry'){
        const id=path.endsWith('/test')?notifications.test():notifications.retry(string(data.id,36,'通知编号'))
        if(!env.CLOUD_STORAGE)void notifications.flush().catch(()=>console.error('微信提醒队列暂不可用'))
        return respond(202,{id})
      }
      if (path === '/api/admin/wedding-poster/test') {
        const previous=posterSettings()
        if(data.version!==revision(previous)) return respond(409,{error:'海报配置已更新，请重新打开海报设置'})
        const apiBase=posterBase(data.apiBase), model=string(data.model,150,'图像模型')
        const key=connectionKey(data,previous.key,previous.apiBase,apiBase)
        requireValue(key,'测试前请填写 API 密钥')
        if(data.generate===true){
          const prompt=string(data.prompt??previous.prompt,24000,'海报提示词')
          return respond(200,await probe('poster-generation',()=>testPosterGeneration({apiBase,model,key,prompt},data.template)))
        }
        return respond(200,await probe('poster-connection',()=>checkModelList(apiBase,key,model)))
      }
      if (path === '/api/admin/advisor/test') {
        const previous=settings()
        if(data.version!==revision(previous)) return respond(409,{error:'顾问配置已更新，请重新打开诊断顾问设置'})
        const model=string(data.model,150,'模型名称')
        requireValue(!isImageOnlyModel(model),imageModelForAdvisorMessage)
        const address=advisorEndpoint(data.endpoint)
        const key=connectionKey(data,previous.key ?? env.ADVISOR_API_KEY,previous.endpoint || endpoint,address)
        requireValue(key,'测试前请填写 API 密钥')
        if(data.preview===true){
          const prompt=string(data.prompt??previous.prompt,8000,'系统提示词')
          const envForPreview={...advisorEnv(),ADVISOR_API_URL:address,ADVISOR_MODEL:model,ADVISOR_API_KEY:key,ADVISOR_SYSTEM_PROMPT:prompt}
          return respond(200,await probe('advisor-preview',async()=>{
            const reply=await advise(rules(),[{stage:'date',text:'你好，你是谁？'}],null,envForPreview)
            return reply.online?{ok:true,message:'已使用当前提示词回复试聊消息。',preview:reply.text}:
              {ok:false,message:'试聊未取得可用的在线回复。请测试连接或检查模型的 JSON 输出。'}
          }))
        }
        return respond(200,await probe('advisor',()=>testAdvisorConnection(address,key,model)))
      }
      if (path === '/api/admin/operations-brief') {
        const model=advisorEnv()
        if(!canGenerateBrief(model)) return respond(503,{error:'请在诊断顾问设置中启用并配置模型'})
        if(briefInFlight || now-briefRequestedAt<10000) return respond(429,{error:'简报刚刚生成，请稍后再试'})
        const stats=dashboardStats(data.range,model)
        if(!stats.brief.vehicles.length && !stats.generated && !stats.leads && !stats.pending){
          return respond(200,{analysis:null,message:'本期数据积累后即可生成 AI 分析。'})
        }
        briefRequestedAt=now
        briefInFlight=true
        try{
          const analysis=await analyzeBrief(stats.brief,{start:stats.startDay,end:stats.endDay},model)
          return respond(200,{analysis,brief:stats.brief,startDay:stats.startDay,endDay:stats.endDay,
            ...(analysis?{}:{message:'模型暂未返回可用建议，当前显示规则简报。'})})
        }finally{briefInFlight=false}
      }
      if (path === '/api/admin/wedding-poster') {
        const previous=posterSettings()
        if(data.version!==revision(previous)) return respond(409,{error:'海报配置已更新，请重新打开海报设置'})
        savePosterSettings(data,previous)
        return respond(200,posterPublic())
      }
      if (path === '/api/admin/wedding-date' || path === '/api/admin/wedding-date-fees') {
        const current = catalog()
        if (data.version !== revision(current)) return respond(409,{error:'车型或婚期配置已更新，请重新打开车型与报价'})
        if (path === '/api/admin/wedding-date-fees') {
          const dateFees = checkDateFees(data)
          const value = {...current,dateFees}
          put('catalog',value)
          return respond(200,{dateFees,version:revision(value)})
        }
        requireValue(validDate(data.date), '请检查婚期日期')
        const tier = oneOf(data.tier,dateTiers,'婚期档位')
        const dates = {...current.dates}
        if (tier !== '普通') {
          requireValue(Object.hasOwn(dates,data.date) || Object.keys(dates).length < 3660, '可标记的婚期已达上限')
          dates[data.date] = {tier,approved:true}
        } else {
          delete dates[data.date]
        }
        const value = {...current,dates}
        put('catalog',value)
        return respond(200,{dates,version:revision(value)})
      }
      if (path === '/api/admin/catalog' || path === '/api/admin/advisor') {
        const isCatalog = path.endsWith('/catalog')
        if (data.version !== revision(isCatalog ? catalog() : settings())) return respond(409,{error:'其他管理员已更新资料，请重新载入后再改'})
        if (isCatalog) {
          const value = checkCatalog(data)
          put('catalog', value)
          return respond(200,{...value,version:revision(value)})
        }
        saveAdvisor(data)
        return respond(200,advisorPublic())
      }
      if (path.startsWith('/api/admin/plans/')) {
        const id = path.slice('/api/admin/plans/'.length), row = detail(id)
        if (!row) return respond(404,{error:'未找到方案'})
        const status = oneOf(data.follow_status,statuses,'跟进状态'), note = string(data.note,2000,'跟进备注',false)
        requireValue(row.lead_id || status === row.follow_status,'未留资方案不能标记已联系')
        if (data.previousNote !== row.note || data.previousStatus !== row.follow_status) return respond(409,{error:'跟进记录已更新，请重新打开方案'})
        db.prepare('UPDATE plans SET follow_status=?,note=? WHERE id=?').run(status,note,id)
        return respond(200,detail(id))
      }
    }
    return respond(404,{error:'接口不存在'})
  }
  return { handle, rules, advisorEnv, posterSettings, photo, notifications }
}
