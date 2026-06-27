# Debug Session: video-84pct-failed
- **Status**: [RESOLVED]
- **Issue**: 视频生成任务 `ppt-1781366376213-v4fgym-ppt-video` 跑到 84% / concat 阶段失败，错误信息提示 `REMOTION_CHROME_PATH` 指向的 chrome 不存在。

## 5 Hypotheses
| ID | Hypothesis | Verdict |
|----|------------|---------|
| A | 13 个 slide 的 WAV 没生成完 | Rejected (13 个 WAV 全部生成，119M) |
| B | 84% 失败因为 Remotion/Chromium 跑不动 | Rejected (Remotion 根本没启动) |
| C | **REMOTION_CHROME_PATH 路径不存在** | **Confirmed (root cause)** |
| D | 系统没有 chrome / chromium 兜底 | Confirmed (`/usr/bin/chromium-browser` 是 snap stub，不可用) |
| E | chrome zip 没下载 / setup-chrome-149.sh 没跑 | Confirmed (附属：旧副本被清理，zip 没保留) |

## 证据
### state.json 错误信息原文
```text
"error":"REMOTION_CHROME_PATH is set to '/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-149.0.7790.0/chrome-headless-shell-linux64/chrome-headless-shell' but the file does not exist. Please check the path or remove the environment variable to let Remotion download Chrome automatically."
```

### 路径探测
- `/home/shenmian/.cache/hyperframes/` 父目录存在（38B，只剩占位），`chrome/` 子目录**不存在**
- `/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-149.0.7790.0/chrome-headless-shell-linux64/chrome-headless-shell`：`No such file or directory`

### 现有可用 chrome
- `/data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell` — **209M Chromium 149.0.7790.0**（Remotion 自带）
  - `chromium --headless --no-sandbox --version` → `Chromium 149.0.7790.0` ✅
- `/data/mymaic/.playwright-browsers/chromium_headless_shell-1208/chrome-headless-shell-linux64/chrome-headless-shell` — 备用

### 配置源
- `.env.production` 已是新路径：
  - `REMOTION_CHROME_PATH=/data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell`
- `ecosystem.config.js` 当时仍是旧路径：
  - `REMOTION_CHROME_PATH=/home/shenmian/.cache/hyperframes/chrome/chrome-headless-shell/linux-149.0.7790.0/chrome-headless-shell-linux64/chrome-headless-shell`
- `PUPPETEER_SKIP_DOWNLOAD=true`

## 根因
1. 早先 `setup-chrome-149.sh` 把 chrome 装在 `/home/shenmian/.cache/hyperframes/...` 路径下
2. 后来某次清理（手动 rm / 磁盘满自动清）把 `/home/shenmian/.cache/hyperframes/chrome/` 子树删了
3. `.env.production` 后来已被改成新路径，但 PM2 启动配置 `ecosystem.config.js` 仍然把旧 `REMOTION_CHROME_PATH` 注入进程
4. 视频任务跑到 84% / concat 阶段时，Remotion 读取到进程中的旧 ENV 路径 → 找不到 → 抛错 → 任务 failed

## 修复（最小）
- 把 `ecosystem.config.js` 的 `REMOTION_CHROME_PATH` 改为 Remotion 自带 chrome 路径：
  ```
  REMOTION_CHROME_PATH=/data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell
  ```
- 执行 `pm2 restart ecosystem.config.js --only mymaic --update-env`，让 PM2 用新环境变量重启进程

## 验证
- `pm2 env 14 | grep REMOTION_CHROME_PATH` 实际显示：
  ```
  REMOTION_CHROME_PATH: /data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell
  ```
- 新任务 `ppt-1781367821056-xw5fo9-ppt-video` 成功越过 `84% / concat` 并完成：
  - `00:23:52` 轮询返回 `progress=84`, `stage=concat`, `stageMessage=[Remotion 2%: Bundling Remotion composition]`
  - `00:24:02` 轮询返回 `status=completed`, `progress=100`, `outputUrl=/api/video-generation/output/ppt-1781367821056-xw5fo9-ppt-video`
- PM2 日志确认新进程实际使用了新 chrome 路径：
  ```
  [Remotion] REMOTION_CHROME_PATH: /data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell
  [Remotion] Chrome path exists and will be used: /data/mymaic/node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64/chrome-headless-shell
  ```

## 长期防回归（可选）
- 把 `/data/mymaic/scripts/setup-chrome-149.sh` 升级成 "在 `.env.production` 中找不到有效 chrome 时，自动回退到 `node_modules/.remotion` 内自带 chrome" → 改 `.env` → `pm2 restart`
- 或者用 `ecosystem.config.js` 的 `env.REMOTION_CHROME_PATH` 替代 `.env.production`，更可追踪
