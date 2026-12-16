import type { FleetGroup } from './planVisuals'

const width = 1080, height = 1440
const cover = '/assets/images/fleet-line.webp'
const sans = '"Microsoft YaHei", "PingFang SC", sans-serif'
const serif = '"Songti SC", SimSun, serif'
const gold = '#f1ce9f', white = '#fff8ee'

function loadImage(src?:string){
  return new Promise<HTMLImageElement|undefined>(resolve=>{
    if (!src) { resolve(undefined); return }
    const image = new Image()
    image.onload=()=>resolve(image)
    image.onerror=()=>resolve(undefined)
    image.src=src
  })
}
function photo(ctx:CanvasRenderingContext2D, image:HTMLImageElement|undefined, x:number,y:number,w:number,h:number){
  ctx.fillStyle='#302428'
  ctx.fillRect(x,y,w,h)
  if(!image) return
  const scale=Math.max(w/image.naturalWidth,h/image.naturalHeight)
  const sw=w/scale, sh=h/scale
  ctx.drawImage(image,(image.naturalWidth-sw)/2,(image.naturalHeight-sh)/2,sw,sh,x,y,w,h)
}
function label(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color:string,maxWidth:number,headline=false){
  ctx.font=`${headline?'600':'400'} ${size}px ${headline?serif:sans}`
  ctx.fillStyle=color
  let text=value
  if(ctx.measureText(text).width>maxWidth){
    while(text.length>1 && ctx.measureText(text+'…').width>maxWidth) text=text.slice(0,-1)
    text+='…'
  }
  ctx.fillText(text,x,y)
}

export async function createPlanPoster(groups:FleetGroup[], date:string, count:number, preview:boolean){
  const cards=groups.slice(0,2)
  const [hero,...images]=await Promise.all([
    loadImage(cards[0]?.photo?.image || cover),
    ...cards.map(group=>loadImage(group.photo?.image))
  ])
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  const ctx=canvas.getContext('2d')
  if(!ctx) throw new Error('当前浏览器无法生成海报')
  ctx.fillStyle='#161215'
  ctx.fillRect(0,0,width,height)
  photo(ctx,hero,0,0,width,940)
  const shade=ctx.createLinearGradient(0,0,0,930)
  shade.addColorStop(0,'rgba(20,13,17,.86)')
  shade.addColorStop(.29,'rgba(20,13,17,.52)')
  shade.addColorStop(.57,'rgba(20,13,17,.04)')
  shade.addColorStop(.79,'rgba(22,18,21,.48)')
  shade.addColorStop(1,'#161215')
  ctx.fillStyle=shade
  ctx.fillRect(0,0,width,940)
  ctx.strokeStyle='#f1ce9f94'
  ctx.lineWidth=1.5
  ctx.strokeRect(27,27,width-54,height-54)
  ctx.fillStyle=gold;ctx.fillRect(67,79,40,3)
  label(ctx,'喜元素婚庆车队',127,91,28,gold,830)
  label(ctx,'婚车搭配效果',64,210,86,white,930,true)
  label(ctx,date+'   /   '+count+' 辆婚车',68,272,31,white,940)
  label(ctx,preview?'试配效果预览':'方案效果预览',68,837,28,gold,900)
  const gap=26, margin=68
  const tileWidth=(width-2*margin-gap*(cards.length-1))/Math.max(1,cards.length)
  cards.forEach((group,i)=>{
    const x=margin+i*(tileWidth+gap), y=869
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(x,y,tileWidth,238,13)
    ctx.clip()
    photo(ctx,images[i],x,y,tileWidth,238)
    if(!images[i]) {
      const tint=ctx.createLinearGradient(x,y,x+tileWidth,y+238)
      tint.addColorStop(0,'#5b373e');tint.addColorStop(1,'#282125')
      ctx.fillStyle=tint;ctx.fillRect(x,y,tileWidth,238)
      label(ctx,'车型照片待补',x+25,y+132,26,gold,tileWidth-50)
    }
    ctx.restore()
    label(ctx,group.role+'  ×  '+group.quantity,x,1150,27,gold,tileWidth)
    label(ctx,group.name,x,1200,39,white,tileWidth,true)
    if(images[i] && group.photo) label(ctx,group.photo.caption,x,1245,23,'#cfbcb2',tileWidth)
  })
  ctx.strokeStyle='#f1ce9f55';ctx.beginPath();ctx.moveTo(68,1304);ctx.lineTo(1012,1304);ctx.stroke()
  label(ctx,'搭配示意 · 以车队核实的车型、车色及档期为准',68,1361,25,'#d9c6b5',950)
  return new Promise<Blob>((resolve,reject)=>{
    canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('海报生成失败')),'image/png')
  })
}
