import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { posterDefaults } from './posters.mjs'
import catalog from './catalog.json' with { type: 'json' }

const mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
const images = new URL('./vehicle-photos/', import.meta.url)
const prompt = name => readFileSync(new URL('./'+name+'-prompt.txt',import.meta.url),'utf8').trim()

export function checkInitialPhotos(save) {
  const hashes = new Set()
  for (const file of readdirSync(images)) {
    const match = /^([a-f0-9]{64})\.(jpg|png|webp)$/.exec(file)
    if (!match) continue
    const [, id, ext] = match
    const bytes = readFileSync(new URL(file,images))
    if (createHash('sha256').update(bytes).digest('hex') !== id) throw Error('车型原图校验失败 '+file)
    hashes.add(id)
    save?.(id,mime[ext],bytes)
  }
  for (const v of catalog.vehicles) {
    if (v.image.startsWith('/api/vehicle-photo/') && !hashes.has(v.image.split('/').pop())) {
      throw Error('缺少车型原图 '+v.name)
    }
  }
  return hashes.size
}

// 仅为空白本地库初始化一次。已有车型、报价或管理员设置优先。
export function initializeLocal(db, env) {
  const existing = db.prepare('SELECT 1 FROM admin_settings LIMIT 1')
  if (existing.get()) return
  db.exec('BEGIN IMMEDIATE')
  try {
    if (!existing.get()) {
      const photo = db.prepare('INSERT OR IGNORE INTO vehicle_photos (id,mime,image) VALUES (?,?,?)')
      checkInitialPhotos((...args) => photo.run(...args))
      const insert = db.prepare('INSERT INTO admin_settings (name,payload) VALUES (?,?)')
      insert.run('catalog', JSON.stringify(catalog))
      insert.run('advisor', JSON.stringify({
        enabled: Boolean(env.ADVISOR_API_KEY && env.ADVISOR_MODEL),
        model: env.ADVISOR_MODEL || 'gpt-4o-mini', prompt: prompt('advisor'), articles: []
      }))
      insert.run('wedding-poster', JSON.stringify({...posterDefaults, prompt: prompt('wedding-poster')}))
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
