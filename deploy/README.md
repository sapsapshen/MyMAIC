# MyMAIC 生产部署手册（2026-11-14 审计整改）

本目录配合根目录的 `nginx-mymaic.conf`、`nginx-mymaic-map.conf` 使用。
目标是把「公网 IP:8881 明文直出」收敛为「正式域名 + HTTPS + 仅回环端口」，
并让支付回调、Cookie、CORS 与安全头落在同一个 origin 上。

## 0. 上线前必须确认的事实

| 项 | 目标值 | 检查方式 |
| --- | --- | --- |
| 正式域名 | `https://ai.alphalio.cn` | `dig +short ai.alphalio.cn` 指向本机 |
| 应用监听 | `127.0.0.1:8881` | `ss -lntp \| grep 8881` |
| 公网端口 | 仅 80/443 | 云安全组 + `ufw status` |
| 证书 | Let's Encrypt，覆盖 `ai.alphalio.cn` | `openssl s_client -connect ai.alphalio.cn:443 -servername ai.alphalio.cn` |
| APP_URL | `https://ai.alphalio.cn` | `.env.production` |
| 支付回调 | 三家都指向同一域名 | 支付宝/微信/PayPal 商户后台 |

> 8881、8899、3002 都是应用端口，不应出现在公网安全组里。
> 如果同一台机器还要跑学习空间（8899），也要按同样方式收到反向代理后面。

## 1. 应用只监听回环地址

PM2（推荐，仓库已改好）：

```bash
pm2 delete mymaic 2>/dev/null || true
pm2 start ecosystem.config.js
pm2 save
```

`ecosystem.config.js` 现在用 `npm start -- -H 127.0.0.1` 启动，Next 只绑定回环。
如果用 Docker，`docker-compose.yml` 已把端口映射改成 `127.0.0.1:3002:3002`。

验证：

```bash
curl -I http://127.0.0.1:8881/          # 200
curl -I http://<公网IP>:8881/           # 应连接失败（安全组/防火墙拦截）
```

## 2. 证书与 nginx

```bash
# 首次签发（HTTP-01）
sudo mkdir -p /var/www/certbot
sudo certbot certonly --webroot -w /var/www/certbot -d ai.alphalio.cn \
  --email support@alphalio.cn --agree-tos --no-eff-email

# 部署配置：map 必须先于 server 文件被 include（文件名 00- 前缀）
sudo cp nginx-mymaic-map.conf /etc/nginx/conf.d/00-mymaic-map.conf
sudo cp nginx-mymaic.conf     /etc/nginx/conf.d/mymaic.conf
sudo nginx -t && sudo systemctl reload nginx
```

> 线上是 nginx/1.18.0（Ubuntu 20.04 主线，2020 年版本）。它仍能跑本配置，
> 但已经停止安全维护，建议在维护窗口升级到发行版当前主线或 nginx.org 稳定版。
> 升级前后都用 `nginx -t` 和下面的验收命令验证。

自动续期：

```bash
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run
```

## 3. 环境变量

复制 `.env.production.example` 为 `.env.production`，至少确认：

```dotenv
APP_URL=https://ai.alphalio.cn
NEXT_PUBLIC_SUPPORT_EMAIL=support@alphalio.cn
CORS_ALLOWED_ORIGINS=https://ai.alphalio.cn
```

`APP_URL` 同时决定：会话 Cookie 的 `Secure` 标志、支付宝/微信回调地址、
CORS 白名单、robots/sitemap 的绝对地址。**它必须是 https origin，不能带路径。**

同时检查 `SESSION_SECRET`：如果它还是示例值（例如包含 `change-in-production`），
上线前必须换成随机长字符串，否则会话签名可被预测。更换会使现有登录态失效，
安排在低峰期执行。

`.env*` 已在 `.gitignore` 与 `.dockerignore` 中排除，密钥不会进入镜像。

## 4. 安全头与缓存

- `next.config.ts` 统一下发 CSP、X-Frame-Options、nosniff、Referrer-Policy、
  Permissions-Policy、COOP、HSTS，并关闭 `X-Powered-By`。
- `src/proxy.ts` 对 HTML 文档返回 `private, no-cache, no-store`，覆盖 Next
  静态页默认的 `s-maxage=31536000`；静态资源仍走各自的长期缓存。
- `/api/health` 已改为白名单输出，只返回能力布尔值，不再暴露本机命令路径、
  模型目录或用户名。
- `/favicon.ico` 改为相对 `Location: /icon.png`，不会再跳到 localhost。

## 5. 支付验收清单

在开放真实收款前，逐项打勾：

- [ ] 支付宝：`ALIPAY_APP_ID`、`ALIPAY_PRIVATE_KEY`、`ALIPAY_NOTIFY_URL`
      指向 `https://ai.alphalio.cn/api/billing/providers/alipay/webhook`
- [ ] 微信：`WECHAT_PAY_APP_ID`、`WECHAT_PAY_MERCHANT_ID`、
      `WECHAT_PAY_MERCHANT_SERIAL`、`WECHAT_PAY_PRIVATE_KEY`、
      `WECHAT_PAY_API_V3_KEY`，回调域名同上
- [ ] PayPal：`PAYPAL_CLIENT_ID`、`PAYPAL_CLIENT_SECRET`、`PAYPAL_ENV=live`
- [ ] 用小额真实订单各跑一单：扫码/跳转 → 回调 → 权益自动开通 → 数电票申请
- [ ] 退款与失败回调走一遍，确认订单状态和权益不会误开
- [ ] 回调请求在 nginx 日志里可见，且返回 2xx

## 6. 上线后验收

```bash
curl -sI https://ai.alphalio.cn/ | grep -Ei 'strict-transport|content-security|x-frame|x-powered-by|cache-control'
# 期望：有 HSTS/CSP/X-Frame-Options，无 X-Powered-By，
#      HTML 的 Cache-Control 为 private, no-cache, no-store...

curl -s https://ai.alphalio.cn/api/health | head -c 500
# 期望：只有 status/capabilities 的 enabled 布尔值，没有 /home/... 或命令路径

curl -sI https://ai.alphalio.cn/favicon.ico | grep -i '^location'
# 期望：location: /icon.png（相对地址）

curl -sI http://ai.alphalio.cn/ | head -1
# 期望：301 https://ai.alphalio.cn/

curl -s https://ai.alphalio.cn/robots.txt
curl -s https://ai.alphalio.cn/sitemap.xml | head
```

## 7. 仍未由代码解决、必须由运营完成的事

- 域名 DNS、证书签发与 nginx 升级（本仓库只提供配置模板）。
- 支付商户号、回调白名单与真实小额验收。
- 生产 ASR：配置 `OPENAI_API_KEY`/`ASR_OPENAI_API_KEY`（或兼容 Whisper 的
  `ASR_OPENAI_BASE_URL`），否则课堂页会明确提示「服务器语音识别未配置」。
- 对公邮箱 `support@alphalio.cn` 需要真实可收信；个人 QQ 邮箱已从法务文案
  与采购入口移除。
- 年付、自动续费与到期提醒属于产品迭代，本次未改计费模型。
