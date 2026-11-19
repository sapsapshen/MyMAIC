# MyMAIC 运行期检查清单

> 每天开工第一件事跑完这三条，结果贴到当日工作记录里。任一条不符合即视为事故，先止损再改代码。
> **日期一律用 UTC**（`date -u +%F`）：账本按 UTC 日期切文件，用本地 +08 日期会在每天 00:00–08:00 指向一个空窗口。

## 0. 日常校验命令（参数化，不要写死日期）

```bash
cd /data/mymaic/.runtime
node ../scripts/companion-verify-log.mjs --since "$(date -u +%F)"
```

- **清单随窗口走**：`--since <UTC 日期>` 会自动加载 `data/companion/known-breaks-<UTC 日期>.json`。
  - 当天没有清单 = 当天没有任何声明豁免，走严格校验，**不因为“没有清单”判失败**。
  - 回看历史窗口时自动加载该窗口自己的清单。**要回看 2026-11-17，就显式带那天的清单**：
    ```bash
    node ../scripts/companion-verify-log.mjs --since 2026-11-17 \
         --known-breaks data/companion/known-breaks-2026-11-17.json
    ```
- **窗口内 0 条事件 = 不算通过**（非 0 退出）。确实要跑空日（例如提前预检明天）时显式加 `--allow-empty`。
- ⚠️ **`08:00–08:10 +08` 跑日常检查可能命中空窗口，`exit=1` 属预期**：UTC 日刚切换，当天账本还只有个位数事件，极端情况下就是 0 条。**这不是账本坏了**，等几分钟再跑即可（或加 `--allow-empty` 并人工确认）。没写明预期的红色警报，第二天就会被当成真相。
- 判据：`exit=0`；加载清单时 `unobserved=0`；不加载清单时 `broken links: 0`
- ✅ **日界不再误报断链**：`--since` 窗口的第一条事件会拿窗口前那个文件的末条 `hash` 来比。2026-11-18 起会多打一行
  `chain start : linked to 2026-11-17.jsonl seq 108895 (prevHash verified, not a broken link)`，
  这才是每天第一条的正确形态。如果链真的断了，这一行不会出现，那条仍会进 `broken links`。
- 清单是**窗口绑定**的：拿 11-17 的清单去跑 11-18 的窗口，6 条全部 `skipped` 并 `exit=1` —— 这是正确行为（观察不到的声明条目不许通过），不是账本坏了。
- 想直接看历史原始断点，跑**不带 `--since` 的全量模式**：应显示 `*` 3 条断链 + `usr_0707` 1 条 + 两个跨日 seq 缺口，`exit=1`，属预期。

## 0b. 每周一固定回看 2026-11-17（不能“哪天想回看再说”）

```bash
cd /data/mymaic/.runtime
node ../scripts/companion-verify-log.mjs --since 2026-11-17 \
     --known-breaks data/companion/known-breaks-2026-11-17.json
```

- 判据：`declared=6 matched=6 unobserved=0 skipped-learner-not-checked=0`、`exit=0`
- 为什么固定：`--since` 一旦滚过 11-17，日常检查就再也不会看这一天；不排进节奏等于永久失察。

## 1. companion 账本镜像不再报 duplicate key

```bash
cd /home/shenmian/.pm2/logs
{ grep -h 'ledger db mirror failed' mymaic-error.log 2>/dev/null; \
  for f in mymaic-error__*.log.gz; do zcat "$f" 2>/dev/null; done; } \
  | grep -c 'ledger db mirror failed'
```

- 2026-11-17 收工基线：**2114**
- 判据：**合计仍为 2114**（不增长）。增长 = 又有事件在错误 seq 上撞 `(learner_id, seq)` 唯一约束。
- ⚠️ **pm2 每天 00:00 轮转日志**：`mymaic-error.log` 改名成 `mymaic-error__<当天>_00-00-00.log.gz`，**文件名是当天、内容属于前一天**。
  - 只 grep 裸 `mymaic-error.log`，每天 00:00 之后必然读到 **0**——那是轮转造成的假绿灯，不是问题消失。
  - 必须把裸日志 + 所有 `*.log.gz` 一起数，得到的合计才是 2114。
- 2026-11-18 09:14 实测：合计 **2114**，最后一条在 `2026-11-17T17:44:29`，此后 15 小时 30 分无新增。

## 2. 账本校验：已知断点全部命中，无未观测条目

见第 0 节。判据：加载当日清单时 `unobserved=0`、每个 learner `broken links: 0`、`exit=0`。

## 3. 账本末条 seq 与库 `max(seq)` 一致

```bash
tail -1 /data/mymaic/.runtime/data/companion/ledger/Kg/$(date -u +%F).jsonl
dsn=$(grep -m1 '^DATABASE_URL=' /data/mymaic/.env.production | cut -d= -f2-)
psql "$dsn" -Atc "select max(seq) from companion_events where learner_id='*'"
```

- 判据：两个数字相等（差值 ≤ 若干秒内的正常追赶；持续不一致 = 镜像又写不进去）

## 4. 数据目录不在构建产物里

```bash
find /data/mymaic/.next/standalone -type d -name data -not -path '*/node_modules/*'
cd /data/mymaic && grep -rn "process.cwd(), 'data'" --include=*.ts src/
```

- 判据：第一条**无输出**；第二条只允许命中 `src/lib/server/runtime-paths.ts` 里的回退默认值
- build 一律走 `bash deploy-build.sh`（build 前快照 `.next/standalone/data`，build 后搬回）

## 4b. 渲染产物不进主库

- `src/components/hyperframes/packages/producer/tests/**` 里的 `output/*.mp4` 是渲染产物，最大一个
  `dogs-captions/output/output.mp4` **54.54 MB**，已超过 GitHub 建议的 50MB（推送时会告警）。
- 2026-11-17 这批已在 `main`（提交 `9ddd32f` 补回），**本轮不删**，不动历史；但它们不该成为每次提交都跟着走的负担。
- 后续规矩：新的渲染产物（`*.mp4` / `*.webm` / `*.wav` 等输出）一律进 `.gitignore`；确需留档就走 LFS 或单独存放，不再提交进主库。

## 5. build 之后

```bash
cd /data/mymaic/.runtime && node ../scripts/companion-verify-log.mjs --since "$(date -u +%F)"
grep -c 'ledger db mirror failed' /home/shenmian/.pm2/logs/mymaic-error.log
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8881/
```

- 判据：校验 `exit=0`；报错计数不增长；`health=200`

## 6. Edge TTS 运行时（PPT 视频旁白）

```bash
/home/shenmian/.local/bin/edge-tts --version
/home/shenmian/.local/bin/edge-tts --voice zh-CN-XiaoxiaoNeural \
  --text "运行时检查" --write-media /tmp/mymaic-tts-check.mp3
ls -l /tmp/mymaic-tts-check.mp3
```

- 判据：版本 **≥ 7.3.0**，且 mp3 非 0 字节。
- 2026-11-19 事故：Microsoft 轮换 `Sec-MS-GEC` 令牌后，旧版 `edge-tts`（≤7.2.8）每次合成都在 WSS 握手处返回
  `403 Invalid response status`，PPT 视频流水线在“合成页面旁白”第一步就整体失败。
  修复：`python3 -m pip install --user -U "edge-tts>=7.3.1"`（实际使用 venv：
  `/data/miniconda3/envs/podcast_py310/bin/python3.10 -m pip install --user -U edge-tts`）。
- 现在 `src/lib/server/edge-tts.ts` 会探测 `edge-tts --version`，并在 403 时把“版本过旧 + 升级命令”写进错误信息，
  不再只留一段 Python traceback；同时 403 不触发网络错误重试。

