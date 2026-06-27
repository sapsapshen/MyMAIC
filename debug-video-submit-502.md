# Debug Session: video-submit-502 (rev2)
- **Status**: [PENDING-USER]
- **Issue**: 视频生成 `POST /api/video-generation/submit` 持续返回 `502 VIDEO_LOCAL_SUBMIT_FAILED`，错误细节 `Failed to load chunk server/chunks/[root-of-the-server]__0k-h.c6._.js from module 443144`。

## 5 Hypotheses
| ID | Hypothesis | Verdict |
|----|------------|---------|
| A | 磁盘满触发 `savePersistedTaskState` 失败 | Partially confirmed (22:44 ENOSPC 是真问题，**但不是当前 502 持续原因**) |
| B | next-server 没起来 / 路由不对 | Rejected (`pm2 list` mymaic online, uptime 28m, 8881 LISTEN, /guide 200) |
| C | **Next.js 16 build 后没重启**，旧进程 lazy load 找不到新 build hash 的 chunk | **Confirmed (root cause)** |
| D | 反代 / 鉴权 / 限流 | Rejected |
| E | 业务 schema 校验 | Rejected (curl 带完整业务体照样 502) |

## 时间窗证据
| 时间 | 事件 |
|------|------|
| 22:44:52 | ENOSPC（已通过释放 1.9G 解决） |
| 22:44:52 | `[root-of-the-server]__0novb8b._.js` + `__01131_m._.js` 抛 ENOSPC |
| 23:28 | pm2 mymaic 启动 (pid 3359556) |
| 23:36:17 | `.next/BUILD_ID` 重新写入（即 npm run build 跑了一次） |
| 23:36:17 | `.next/server/chunks/` 全部文件 mtime 更新 |
| 23:36 之后 | 旧进程 3359556 内存里仍是 23:28 build 的 module 443144，引用已不存在的 chunk `__0k-h.c6._.js` |
| 23:41:37 | 第一波 502 VIDEO_LOCAL_SUBMIT_FAILED |
| 23:55:11 - 23:56:56 | 持续 502 |

## 根因
1. pm2 进程在 23:28 启动
2. 23:36 你（或我）跑了一次 `npm run build`，**重写了 `.next/server/chunks/` 里所有 chunk 的 hash**（`__0k-h.c6._.js` 这种新文件名）
3. **但 pm2 进程没重启** → 它内存里仍持有 23:28 build 的 module id 443144
4. 第一次 lazy load 触发时，node runtime 试图 `__webpack_require__(443144)` 拿到 chunk 路径 `server/chunks/__0k-h.c6._.js`
5. 23:36 build 后这个文件**不存在**了（被新 hash `0-90y2r / 0d3ir~m` 替代）
6. next 抛 `Error: Failed to load chunk ... from module 443144`
7. `submit/route.ts` catch 住，包成 502 `VIDEO_LOCAL_SUBMIT_FAILED`

## 修复
### 1. 立即修复
```bash
cd /data/mymaic
pm2 restart mymaic
sleep 4
curl -s -X POST -H 'Content-Type: application/json' \
  --data-raw '{"prompt":"x","ppt":{"title":"t","language":"zh-CN","slides":[{"title":"s","bullets":[],"narration":"h"}]}}' \
  http://127.0.0.1:8881/api/video-generation/submit | head -c 400
# 期望：HTTP 502 不再出现，detail 不再含 "Failed to load chunk"
```

### 2. 防回归
- 在 shell 加 helper：跑完 `npm run build` 之后，提示**必须** `pm2 restart mymaic`
- 或者用 `pm2 startOrReload ecosystem.config.js` 替代 `start`，自动 reload

## 验证
- 修复后 `pm2 logs mymaic --lines 50 --nostream` 应无 `Failed to load chunk` 字样
- 后续每次 `npm run build` 之后**必须**接 `pm2 restart mymaic`，否则 502 必现
