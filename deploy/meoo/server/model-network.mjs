import {setGlobalProxyFromEnv} from 'node:http'
import {get} from 'node:https'

// This is the server process's proxy, never the administrator's browser proxy.
// Keep storage, platform APIs and WeChat delivery off the model proxy.
let mode='direct', bypass=[]
export function setupModelNetwork(env){
  const proxy=env.MODEL_HTTPS_PROXY || env.https_proxy || env.HTTPS_PROXY || env.http_proxy || env.HTTP_PROXY
  if(!proxy)return
  const address=URL.parse(proxy)
  if(!address || !['http:','https:'].includes(address.protocol) || address.pathname!=='/' || address.search || address.hash){
    mode='invalid'
    return
  }
  const excluded=['localhost','127.0.0.1','api.wpush.cn','pre-api.meoo.host',
    URL.parse(env.SUPABASE_URL||'')?.hostname, URL.parse(env.SUPABASE_PUBLIC_URL||'')?.hostname]
  bypass=[...excluded.filter(Boolean),...(env.no_proxy||env.NO_PROXY||'').split(/[,\s]+/).filter(Boolean)]
  try{
    setGlobalProxyFromEnv({HTTPS_PROXY:proxy,NO_PROXY:bypass.join(',')})
    mode=env.MODEL_HTTPS_PROXY?'dedicated':'environment'
  }catch{mode='invalid'}
}

export function networkRoute(url){
  if(mode==='invalid')return '服务器代理配置无效'
  const {hostname,port}=new URL(url)
  if(mode==='direct')return '服务器直连'
  if(bypass.some(x=>{
    const [host,p]=x.toLowerCase().split(':')
    if(p && p!==(port||'443'))return false
    return host==='*'||host===hostname||host.startsWith('.')&&hostname.endsWith(host)
      ||host.startsWith('*')&&hostname.endsWith(host.slice(1))
  }))return '服务器直连（免代理规则）'
  return mode==='dedicated'?'服务器专用代理':'服务器环境代理'
}

// Only the administrator can initiate this check. Never forward keys, prompts,
// cookies, customer data, or caller-selected URLs to diagnostic destinations.
export async function checkNetwork(){
  const tests=['https://api.openai.com/v1/models']
  const results=await Promise.all(tests.map(async url=>{
    const start=Date.now(), host=new URL(url).hostname, route=networkRoute(url)
    try{
      const r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(12000)})
      await r.body?.cancel().catch(()=>{})
      return {host,route,status:r.status,ms:Date.now()-start}
    }catch(e){
      const code=e.cause?.code||e.name
      return {host,route,error:/^[A-Za-z0-9_]{1,50}$/.test(code)?code:'network',ms:Date.now()-start}
    }
  }))
  if(mode==='direct'){
    const families=await Promise.all([4,6].map(family=>new Promise(resolve=>{
      const start=Date.now()
      const finish=result=>resolve({family,...result,ms:Date.now()-start})
      get(tests[0],{family,agent:false,signal:AbortSignal.timeout(6000)},r=>{
        finish({status:r.statusCode})
        r.destroy()
      }).once('error',e=>finish({error:e.code||'network'}))
    })))
    return {mode,results,families}
  }
  return {mode,results}
}
