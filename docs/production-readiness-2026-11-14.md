# 生产级考核整改记录（2026-11-14 报告）

来源：`MyMAIC与超智学习空间-生产级考核报告-2026-11-14.html` 第三章与 5.1 节。
本文只记录 **MyMAIC 仓库内**做了什么、验收结果，以及必须由部署/运营侧完成的事项。
未改数据库结构，未改真实收款金额。

## 一、已修复（代码/配置）

| 报告项 | 级别 | 处理 | 落点 |
| --- | --- | --- | --- |
| 8881/80 无 TLS，产品只有明文入口 | P0 | 新增生产 nginx 模板：80→443、`ai.alphalio.cn` 证书、SSE/大文件单独策略；应用只监听回环 | `nginx-mymaic.conf`、`nginx-mymaic-map.conf`、`deploy/README.md`、`ecosystem.config.js`、`docker-compose.yml` |
| `ai.alphalio.cn` 证书在、站点 404 | P0 | nginx 配置显式声明 443 server 与证书路径，不再落到默认站点 | `nginx-mymaic.conf` |
| `/favicon.ico` 308 到 `localhost:8881` | P0 | 改为相对 `Location: /icon.png`，不再依赖 `request.url` 的内部主机名 | `src/app/favicon.ico/route.ts` |
| `/api/health` 泄露内部运行信息 | P1 | 改为白名单输出：只保留 provider 是否 enabled、GPU 是否可用；删除命令路径、Python 路径、模型目录、用户名、baseUrl | `src/app/api/health/route.ts` + `tests/integration/api-contracts.test.ts` |
| 核心语音能力在生产为 mock | P1 | 不伪装能力：匿名 health 只报 `serverTranscriptionConfigured`；课堂页在服务器 ASR 未配置时明确提示「语音输入使用浏览器识别，上传音频转写需配置 Whisper」 | `src/components/classroom-shell.tsx`、`src/app/api/health/route.ts` |
| HTML 被共享缓存一年 (`s-maxage=31536000`) | P1 | proxy 对所有 HTML 文档覆盖为 `private, no-cache, no-store`；静态资源保持原缓存策略 | `src/proxy.ts` |
| 缺失 CSP / X-Frame-Options / nosniff / Referrer-Policy / Permissions-Policy；暴露 `X-Powered-By` | P1 | 全站统一下发安全头，`poweredByHeader: false` | `next.config.ts` |
| CORS 写死 IP、方法面过宽 | P2 | 按 `APP_URL` + `CORS_ALLOWED_ORIGINS` 白名单回显 Origin；只允许 `GET/POST/DELETE/OPTIONS`；未知 Origin 预检 403 | `src/proxy.ts` + `tests/integration/production-hardening.test.ts` |
| 首屏/演示页空壳，公开数据无样例 | P1 | `/demo` 拆为服务端页面 + 客户端壳；课堂壳放入 Suspense，服务端 HTML 保留标题、说明、场景大纲；补充独立 metadata/canonical | `src/app/demo/page.tsx`、`demo-classroom.tsx`、`100-white-apple-renovation.css` |
| 匿名加载态显示「系统状态 加载中」 | P2 | 改为产品名 + 进行时提示，不再像故障 | `src/app/loading.tsx` |
| 无 robots.txt / sitemap.xml，SEO 弱 | P2 | 新增 `robots.ts`、`sitemap.ts`；为公开路由补独立 title/description/canonical；登录/后台页 noindex | `src/app/robots.ts`、`sitemap.ts`、各路由 `layout.tsx`、`src/app/layout.tsx` |
| 法务与采购联系人使用个人 QQ 邮箱 | P2 | 支持邮箱改为 `NEXT_PUBLIC_SUPPORT_EMAIL`（默认 `support@alphalio.cn`） | `src/lib/site.ts`、`src/lib/legal/copy.ts`、`src/app/pricing/page.tsx` |
| 部署上下文可能把 `.env.production` 打进镜像 | 补充 | 新增 `.dockerignore`；`.env.production.example` 入库，真实 env 继续忽略；Docker 构建用 build arg 注入 APP_URL，避免静态页烘焙 localhost | `.dockerignore`、`.gitignore`、`.env.production.example`、`Dockerfile`、`docker-compose.yml` |
| Companion `/presence` GET 405 且空体 | P3 | 显式返回带 `Allow: POST` 的 JSON 405；404 仍由 App Router 的整页壳层承担（Next 客户端路由限制，未改） | `src/app/api/companion/presence/route.ts`、`tests/integration/production-hardening.test.ts` |

## 二、验收结果（本地生产构建）

```text
npm run typecheck        通过
npm run build            通过（Next 16，/robots.txt /sitemap.xml /demo 均为静态）
health endpoint test     通过（4 项断言，含“不得泄露命令路径/用户名/baseUrl”）
production hardening     通过（HTML no-store、CORS 白名单、未知 Origin 403、favicon 相对跳转）
```

实际响应抽查：

```text
GET /guide (Accept: text/html)
  cache-control: private, no-cache, no-store, max-age=0, must-revalidate
  content-security-policy: ... frame-ancestors 'self'; object-src 'none'
  strict-transport-security: max-age=15552000
  无 x-powered-by

GET /api/health
  {"asr":{"selectedProvider":"mock","serverTranscriptionConfigured":false,...}}
  不再包含 edgeTtsCommand / pythonCommand / modelDir / 用户名

GET /favicon.ico
  308, location: /icon.png

OPTIONS /api/health (Origin: https://attacker.example)
  403
```

## 三、必须由部署/运营完成（代码无法替代）

1. **DNS + 证书**：`ai.alphalio.cn` 指向服务器；执行 `deploy/README.md` 的 certbot 步骤。
2. **关闭公网应用端口**：安全组与 ufw 只放行 80/443；8881/8899/3002 仅回环。
3. **支付商户配置与小额验收**：支付宝、微信、PayPal 的回调都指向
   `https://ai.alphalio.cn/api/billing/providers/*/webhook`，按 `deploy/README.md`
   第 5 节逐项打勾后再开放真实收款。
4. **生产 ASR**：配置 `OPENAI_API_KEY` 或兼容 Whisper 的 `ASR_OPENAI_BASE_URL`；
   否则产品会如实提示服务器识别未配置，而不是假装可用。
5. **支持邮箱可收信**：`support@alphalio.cn` 需要真实邮箱/邮件组。
6. **nginx 升级**：线上仍是 1.18.0（2020 年主线）。本配置兼容它，但该版本已停止
   安全维护，建议维护窗口升级。

## 四、本次未做（产品迭代，非工程缺陷）

- 年付方案（例如 10 个月价格）与自动续费、到期 7/3/1 天提醒：涉及计费模型、
  订单表 interval 枚举与协议文案，需产品确认后再动。
- 从客户端渲染全面迁移到服务端渲染：本次先补齐每个公开路由的 metadata、
  robots、sitemap 与 demo 的服务端内容；首页/练习页仍是客户端工作台，
  彻底 SSR 需要拆分大量交互状态，另行排期。
- 年级/机构席位包的在线下单：目前保留询价入口与对公流程。

## 五、回滚

本次改动不涉及数据库迁移。回滚只需还原对应提交并重新部署；nginx 回滚到
上一份 server 配置后 `nginx -t && systemctl reload nginx`。
