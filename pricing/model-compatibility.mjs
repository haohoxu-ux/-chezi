export const imageModelForAdvisorMessage =
  '当前填写的是生图模型。请在「婚礼海报设置」使用 Image 2，诊断顾问请选择中转服务已开通、支持 JSON 输出的对话模型。'

export function isImageOnlyModel(model){
  if(typeof model!=='string') return false
  const name=model.trim().toLowerCase().split('/').at(-1).split(':',1)[0]
  return /^(?:gpt-image|chatgpt-image|dall-e)(?:-[a-z0-9][a-z0-9.-]*)?$/.test(name)
}

export function domestic302Endpoint(address){
  if(typeof address!=='string') return ''
  try{
    const url=new URL(address.trim())
    if(url.origin!=='https://api.302.ai' || url.username || url.password) return ''
    url.hostname='api.302ai.cn'
    return url.pathname==='/' && !url.search && !url.hash?url.origin:url.href
  }catch{return ''}
}
