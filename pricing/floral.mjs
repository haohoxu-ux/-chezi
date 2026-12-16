export const floralLooks = [
  {
    id:'red-gold',name:'中式红金',vehicle:'红旗',
    detail:'红橙 V 形花团配金色皇冠，搭配朱红车门缎带。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e6d2',香槟金:'#d2ad66',朱砂红:'#a8232a',橙金色:'#cf6c34'},
    flowers:'红玫瑰、香槟玫瑰、橙色玫瑰、金色叶材',
    accents:'车头用窄红缎带收束 V 形花团，车门用小花结呼应。'
  },
  {
    id:'french-pink',name:'柔粉法式',vehicle:'劳斯莱斯',
    detail:'粉紫和奶油白花材叠成花团，车门以浅粉花束点缀。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e2cc',香槟金:'#d2ad66',粉紫色:'#a793b2',玫瑰粉:'#d5a1af'},
    flowers:'玫瑰、洋桔梗、绣球、霜菊、尤加利叶',
    accents:'车头花团集中在引擎盖上方，侧面用浅粉蝴蝶结与垂带呼应。'
  },
  {
    id:'red-roses',name:'经典红玫瑰',vehicle:'奔驰 E 级',
    detail:'两束红玫瑰沿车头铺开，配红缎带和少量暖白花材。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e2d2',香槟金:'#d2ad66',柔粉色:'#ca6775',深玫红:'#a91d35'},
    flowers:'红玫瑰、粉玫瑰、香槟玫瑰、洋桔梗、尤加利叶',
    accents:'车头左右两束花之间留出空隙，车门和后视镜用红色花结点缀。'
  },
  {
    id:'rose-crown',name:'玫粉皇冠',vehicle:'迈巴赫',
    detail:'玫粉和酒红花材层叠，车顶以金色皇冠点亮。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e6d2',香槟金:'#cfaf72',玫瑰粉:'#c8808d',酒红色:'#813d49'},
    flowers:'红玫瑰、粉玫瑰、洋桔梗、绣球、尤加利叶',
    accents:'宽幅花团横铺车头，车门与后视镜用小花束和红缎带呼应。'
  },
  {
    id:'g-class-roses',name:'硬派红玫瑰',vehicle:'奔驰 G 级',
    detail:'深红玫瑰沿宽车头横向铺开，车门以红花和细缎带呼应。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e6d2',香槟金:'#d2ad66',柔粉色:'#e1a8b4',深玫红:'#9d1a30'},
    flowers:'红玫瑰、卡罗拉玫瑰、喷泉玫瑰、尤加利叶',
    accents:'低矮的横向花团与方正车头呼应，红色垂带点缀侧面。'
  },
  {
    id:'range-rover-ribbons',name:'红粉缎带',vehicle:'路虎揽胜',
    detail:'红玫瑰与浅粉花材混搭，以长红缎带延伸车身线条。',
    palette:{曜石黑:'#231f1b',象牙白:'#f0e6d2',香槟金:'#d2ad66',柔粉色:'#d2939e',深玫红:'#a61938'},
    flowers:'红玫瑰、粉玫瑰、绣球、喷泉玫瑰、尤加利叶',
    accents:'车头两侧用红缎带收边，后视镜和车门各用红花结点缀。'
  }
]

export function findFloralLook(id){
  return floralLooks.find(look=>look.id===id)
}
