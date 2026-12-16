# 秒悟服务器版

根目录默认使用本地 SQLite。这里保存秒悟服务器版的差异文件，前端、图片、车型配置、提示词和其余后端代码共用根目录版本。

1. 使用 Node.js 24.14 或更新的 24.x，在仓库根目录运行 `node deploy/meoo/prepare.mjs`。输出目录是 `.private/meoo-package`，请只使用该目录部署。脚本只在本地组装文件，不会连接或覆盖原站点。
2. 使用自己的秒悟项目和全新云数据库，首次初始化时执行本目录的 `cloud.sql`。该文件仅包含表结构、权限和事务函数。不要在已有业务库重复执行。
3. 在服务器环境配置 `ADMIN_PASSWORD`、`SUPABASE_URL` 和 `SUPABASE_SERVICE_ROLE_KEY`。反向代理改写 Host 时，将 `PUBLIC_ORIGIN` 配置为该站的完整 HTTPS 来源，不带尾斜杠。请勿将密钥或密码写入源码、前端或提交到 Git。
4. 按包内 `mise.toml` 以 server 模式构建和启动。9000 端口默认连接 PostgreSQL，3015 为临时预览。仅在本机检查时可使用 `MEOO_LOCAL_CHECK=1`，该模式只写内存，重启会丢失修改。
5. 发布后检查 `/api/catalog`、`/fleet`、`/admin`，在后台配置自己的模型和通知服务。服务器必须能访问所选供应商。切换到新数据库不会迁移旧客资、登录会话或第三方凭据。
