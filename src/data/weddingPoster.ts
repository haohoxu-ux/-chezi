export const posterThemes={
  convoy:{label:'婚车纪念海报'},
  T001:{label:'中式红金邀请函'},
  T002:{label:'极简轻奢邀请函'},
  T003:{label:'新中式官宣海报'}
} as const
export type PosterTemplate=keyof typeof posterThemes
export type PosterMode='names'|'photos'

function encodeCanvas(canvas:HTMLCanvasElement, type:string, quality?:number){
  return new Promise<Blob>((resolve,reject)=>canvas.toBlob(
    blob=>blob?resolve(blob):reject(new Error('浏览器暂时无法处理这张图片')),type,quality
  ))
}
async function decode(blob:Blob){
  const url=URL.createObjectURL(blob)
  const image=new Image()
  image.src=url
  try{await image.decode();return image}
  catch{throw new Error('图片无法读取，请使用 JPG、PNG 或 WebP')}
  finally{URL.revokeObjectURL(url)}
}
function canvas2d(width:number,height:number){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx) throw new Error('当前浏览器无法生成海报')
  return {canvas,ctx}
}
export async function preparePortrait(file:File){
  const image=await decode(file)
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight))
  const width=Math.max(1,Math.round(image.naturalWidth*scale)), height=Math.max(1,Math.round(image.naturalHeight*scale))
  const {canvas,ctx}=canvas2d(width,height)
  ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height)
  ctx.drawImage(image,0,0,width,height)
  const jpg=await encodeCanvas(canvas,'image/jpeg',.88)
  if(jpg.size>2*1024*1024) throw new Error('照片压缩后仍超过 2 MB，请选择小一些的图片')
  return await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(String(reader.result))
    reader.onerror=()=>reject(new Error('读取照片失败'))
    reader.readAsDataURL(jpg)
  })
}
