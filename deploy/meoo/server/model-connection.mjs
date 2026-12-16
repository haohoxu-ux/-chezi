import { isIP } from 'node:net'
import { networkRoute } from './model-network.mjs'
import { requireValue } from './pricing.mjs'

export function is302(url){
  return ['https://api.302.ai','https://api.302ai.cn'].includes(new URL(url).origin)
}

export function serviceUrl(value,label){
  const url=typeof value==='string' && value.length<=500 && URL.parse(value.trim())
  requireValue(url && url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash
    && url.hostname.includes('.') && !isIP(url.hostname) && !/\.(localhost|local)\.?$/i.test(url.hostname),
  '请输入 HTTPS '+label)
  return url
}

export function advisorEndpoint(value){
  const url=serviceUrl(value,'对话接口地址，例如 https://api.openai.com/v1/chat/completions')
  const path=url.pathname.replace(/\/+$/,'')
  url.pathname=!path?'/v1/chat/completions':path.endsWith('/v1')?path+'/chat/completions':path
  requireValue(url.pathname.endsWith('/chat/completions'),'对话接口地址请填到 /chat/completions，或填写 /v1 基础地址')
  return url.href
}

export function connectionKey(raw,stored,previousUrl,nextUrl){
  requireValue(raw.clearKey===undefined || typeof raw.clearKey==='boolean','请检查密钥设置')
  requireValue(raw.key===undefined || typeof raw.key==='string' && raw.key.length<=512,'请检查 API 密钥')
  const entered=raw.key?.trim()
  if(raw.clearKey) return ''
  if(entered || !stored) return entered || stored
  const previous=URL.parse(previousUrl), next=new URL(nextUrl)
  requireValue(previous?.origin===next.origin || previous && is302(previous) && is302(next),
    '更换服务商后，请填写新地址对应的 API 密钥，或清除已保存密钥')
  return stored
}

export class ModelServiceError extends Error {
  constructor(code,message){
    super(message)
    this.code=code
  }
}

export async function callModel(url,options={},http=fetch){
  let response
  try{
    response=await http(url,{...options,redirect:'manual'})
  }catch(error){
    const code=error.cause?.code || error.code || ''
    if(error.name==='TimeoutError' || /TIMEOUT|ETIMEDOUT/.test(code)){
      const host=new URL(url).hostname
      const connecting=code==='UND_ERR_CONNECT_TIMEOUT'||code==='ETIMEDOUT'
      const reason=connecting?'连接 '+host+' 超时，尚未验证密钥。请检查服务器网络出口或代理设置。':'等待 '+host+' 响应超时，请稍后再试。'
      throw new ModelServiceError('timeout',networkRoute(url)+' · '+reason)
    }
    if(code==='ENOTFOUND' || code==='EAI_AGAIN') throw new ModelServiceError('dns','无法解析 API 域名，请核对地址和服务器 DNS')
    if(/CERT|TLS|SELF_SIGNED|UNABLE_TO_VERIFY/.test(code)) throw new ModelServiceError('tls','HTTPS 证书验证失败，请检查服务商证书或本机代理')
    throw new ModelServiceError('network','无法连接 API，请检查地址、网络及代理设置')
  }
  if(response.ok) return response
  await response.body?.cancel().catch(()=>{})
  const status=response.status
  const message={
    400:'服务商拒绝了请求参数，请核对模型名称和接口格式',
    401:'API 密钥未通过验证，请核对密钥和服务商',
    402:'服务商拒绝扣费，请检查余额或额度',
    403:'当前密钥没有访问接口或模型的权限',
    404:'服务商未找到接口或模型，请检查 API 地址和模型名称',
    405:'该地址不接受当前请求方式，请检查服务商接口路径',
    422:'服务商不接受当前参数，请检查模型和接口兼容性',
    429:'服务商限流或额度不足，请检查用量和余额'
  }[status] || (status>=500?'服务商暂时异常，请稍后重试':
    status>=300 && status<400?'API 地址发生跳转，请填写服务商提供的最终地址':'服务商拒绝了请求，请检查账号权限和接口配置')
  throw new ModelServiceError(status,`${message}（HTTP ${status}）`)
}

export async function responseBytes(response,limit){
  const chunks=[]
  let length=0
  for await(const chunk of response.body??[]){
    length+=chunk.length
    if(length>limit) throw new ModelServiceError('format','服务商返回的数据超过大小限制')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function modelJson(response,limit=4*1024*1024){
  const bytes=await responseBytes(response,limit)
  try{return JSON.parse(bytes.toString())}
  catch{throw new ModelServiceError('format','服务商没有返回有效 JSON，请检查接口地址和兼容格式')}
}

export async function checkModelList(base,key,model,http){
  const response=await callModel(base+'/models',{headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(10000)},http)
  const result=await modelJson(response)
  if(!Array.isArray(result?.data)) throw new ModelServiceError('format','模型列表格式不兼容，可用试生成验证海报接口')
  if(!result.data.some(entry=>entry?.id===model)){
    return {ok:false,message:'API 已响应，但模型列表未显示「'+model+'」。请核对模型名和密钥权限，或用试生成确认。'}
  }
  return {ok:true,message:'API 已响应，模型列表包含「'+model+'」。可再试生成一张，验证实际出图。'}
}
