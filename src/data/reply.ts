import type { Agent } from './agents'

const alternate:Record<string,RegExp>={
  'sales-advisor':/回复|跟进|微信/,
  'poster-designer':/合照|照片|请柬|邀请函/,
  copywriter:/出镜|对比/,
  'daily-publisher':/踩点|路线/,
  'video-director':/一个人|手机|花艺|机位/,
  'topic-generator':/素材|接亲/
}

export function makeReply(agent:Agent,prompt:string){
  const exact=agent.tasks.indexOf(prompt.trim())
  if(exact>=0) return agent.replies[exact]
  return agent.replies[alternate[agent.slug]?.test(prompt)?1:0]
}
