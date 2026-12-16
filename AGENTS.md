# 秦安婚车 AI 项目协作说明



本项目包含 Vue 客户站、车队管理后台和 Node.js 服务端。后台 AI 超市提供六个智能体。运行方式和环境变量见 README.md。

## 技术栈

- 页面使用 Vue 3 单文件组件、Composition API 和 TypeScript 严格模式。Vue Router 4 管理路由，图标来自 `lucide-vue-next`。
- 样式使用原生 CSS。`src/main.ts` 加载 `src/style.css`，后者引入 `src/pages.css`。钥匙展示组件另有自身样式。
- 构建使用 Vite 6、`@vitejs/plugin-vue` 和 `vue-tsc`。依赖由 npm 和 `package-lock.json` 管理。开发服务器同时加载 API 并创建本地 SQLite 数据库。

## 本地运行

推荐使用 Node.js 22 或 24。在项目根目录打开终端，首次安装依赖并启动开发服务：

```sh
npm ci
npm run dev
```

保持终端运行，按终端显示的地址访问。默认首页为 `http://127.0.0.1:5173/`，AI 超市为 `/admin?tab=agents`。日常启动只需执行 `npm run dev`，按 Ctrl+C 停止服务。

要检查类型并预览生产版本，依次运行：

```sh
npm run build
npm run preview
```

`build` 先执行 `vue-tsc --noEmit`，通过后由 Vite 生成 `dist/`。`preview` 提供该目录的本地预览，地址以终端输出为准。

## 修改时注意

- **路由与导航**　路由定义在 `src/main.ts`，公共导航在 `src/App.vue`。首页 `Home.vue`、展厅 `Market.vue`、工作台 `Studio.vue` 都在 `src/views/`。调整首页区块 ID 时，同步检查导航链接和滚动高亮。
- **智能体**　同步检查 src/data/marketplace-agents.json、server/agent-prompts 和 server/agent-work.mjs。
- **交互**　修改对话时检查中文输入法、换行、发送和等待状态。
- **影像**　保留 public/assets 静态资源、server/catalog.json 车型引用及素材目录原图。
- **发布**　先运行 npm test 和 npm run build。使用 Node 服务提供页面和 API。秒悟版另见 deploy/meoo/README.md。请勿提交凭据、运行数据库或客户记录。
