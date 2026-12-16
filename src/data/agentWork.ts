import {ref} from 'vue'
import {api} from './wedding'

export type Card={title:string;body:string;tag?:string}
export type Work={slug:string;online:boolean;version:string}
export function useWork(props:Work){
  const busy=ref(false),error=ref('')
  async function request<T>(data:object){
    if(busy.value) return
    busy.value=true
    error.value=''
    try{
      if(!props.online) throw new Error('请先配置 API')
      return await api<T>('admin/agents/'+props.slug+'/run',{...data,version:props.version})
    }catch(e){error.value=(e as Error).message}
    finally{busy.value=false}
  }
  async function generate(action:string,info:unknown,preview:()=>Card[],photos:string[]=[],confirmed=false){
    error.value=''
    if(!props.online) return preview()
    return (await request<{cards:Card[]}>({action,context:JSON.stringify(info),photos,confirmed}))?.cards
  }
  return {busy,error,request,generate}
}
