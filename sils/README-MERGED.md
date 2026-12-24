# SILS 源码已并入 MyMAIC

- 运行时：纯 Next.js 单进程。教材页面位于 `src/app/learn/`，API 位于 `src/app/api/sils/`（TypeScript 实现，PostgreSQL 存储，共用 MyMAIC 账号）。
- 静态资源与原 `assets/` 对应目录：`public/sils-assets/`。
- 本目录保留原 SILS 内容源（`content/source-html`、练习 JSON）、构建脚本（`scripts/`）与原 Python 参考实现（`app.py`），原 Python 服务已不在生产运行。
- 修改教材源或资源后，可运行 `node scripts/import-sils-assets.mjs sils` 重新导入页面与静态资源（注意该脚本以源目录含 assets/ 为前提，维护时以 `public/sils-assets/` 为准）。
