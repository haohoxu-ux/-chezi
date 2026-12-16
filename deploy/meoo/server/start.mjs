import { createServer } from 'node:http'
import { existsSync } from 'node:fs'
import sirv from 'sirv'
import { createApi } from './api.mjs'
import { createLeads } from './leads.mjs'
import { projection, remote, durableHandler } from './cloud.mjs'
import {setupModelNetwork} from './model-network.mjs'

if(!existsSync('dist/index.html')) throw new Error('请先运行 npm run build')
const port=Number(process.argv[2]||process.env.PORT||9000)
const cloud=port===9000 && process.env.MEOO_LOCAL_CHECK!=='1'
if(cloud)setupModelNetwork(process.env)
const store=createLeads(':memory:',null)
const api=createApi({store,env:{NODE_ENV:'production',PRICING_MODE:'live',CLOUD_STORAGE:cloud,ADMIN_PASSWORD:process.env.ADMIN_PASSWORD,PUBLIC_ORIGIN:process.env.PUBLIC_ORIGIN}})
const staticFiles=sirv('dist',{single:true})
const cache=cloud?projection(store.db,remote(process.env)):null
if(cache)store.db.cloudPhoto=cache.photo
const handle=cache?durableHandler(api,cache):api.middleware
const server=createServer((req,res)=>{
  if(!cloud && port===3015 && req.url==='/api/leads'){
    res.writeHead(503,{'content-type':'application/json; charset=utf-8'})
    return res.end(JSON.stringify({error:'编辑器预览不接收留资，请使用已发布网站。'}))
  }
  if(req.url.startsWith('/api/'))return handle(req,res)
  staticFiles(req,res)
})
server.listen(port,process.argv[3]||'0.0.0.0',()=>console.log('婚车服务已启动',server.address()))
