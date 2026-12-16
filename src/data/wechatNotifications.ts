export const notificationLabels = {
  queued:'待发送',
  sending:'正在发送或等待重试',
  accepted:'WPush 已受理',
  delivered:'平台确认已投递',
  failed:'发送失败',
  unknown:'送达结果待核实'
} as const

export interface WechatNotification {
  id:string
  leadId:string|null
  planId:string|null
  kind:'lead'|'test'
  status:keyof typeof notificationLabels
  messageId:string|null
  sentAt:number|null
  updatedAt:number
  error:string
}

export interface WechatNotificationSettings {
  enabled:boolean
  hasKey:boolean
  adminUrl:string
  version:string
  recent:WechatNotification[]
}
