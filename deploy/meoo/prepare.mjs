import { mkdirSync, cpSync, existsSync } from 'node:fs'
import { resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../', import.meta.url))
const output = resolve(root, '.private/meoo-package')
if (existsSync(output)) throw new Error('打包目录已存在。请先将原目录备份到其他位置。')
mkdirSync(output, { recursive: true })
const copy = (from, to) => cpSync(resolve(root, from), resolve(output, to), {
  recursive: true,
  filter: path => !(from === 'server' && basename(path) !== 'server' && existsSync(resolve(root, 'deploy/meoo/server', basename(path)))) && !/^(?:\.env(?:\..*)?|\.private|\.git|node_modules|supabase|verifier\.json|admin-password\.txt|.*\.sqlite.*|.*\.test\.mjs)$/.test(basename(path))
})
for (const file of ['src','server','public','pricing','index.html','tsconfig.json','vite.config.ts','package.json','package-lock.json','.gitignore']) copy(file,file)
for (const file of ['server','mise.toml','.dockerignore']) copy('deploy/meoo/'+file,file)
console.log('已生成秒悟服务端项目',output)

