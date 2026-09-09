# 同步 mymaic 最新代码到 Windows E:\Test\mymaic

## 1. 下载 tar 包
从沙箱下载 `/data/mymaic/mymaic-latest.tar.gz`（约 95M，8297 个文件，不含 node_modules / .next / .git / .cache-backup / 大模型权重 / 音频）到 Windows 任意位置，例如：

```
E:\Test\mymaic-latest.tar.gz
```

## 2. 解压到目标目录
打开 Windows cmd 或 PowerShell：

```cmd
:: 若 E:\Test\mymaic 已存在，先备份或清空
ren E:\Test\mymaic mymaic.bak 2>nul
mkdir E:\Test\mymaic

:: Windows 10/11 自带 tar
tar -xzf E:\Test\mymaic-latest.tar.gz -C E:\Test\mymaic --strip-components=1
```

或 PowerShell：

```powershell
Expand-Archive -Path E:\Test\mymaic-latest.tar.gz -DestinationPath E:\Test\mymaic
# 注：Expand-Archive 对 .tar.gz 需要先解压成 .tar，或直接用 tar.exe
tar -xzf E:\Test\mymaic-latest.tar.gz -C E:\Test\mymaic --strip-components=1
```

## 3. 装依赖 + 启动

```cmd
cd /d E:\Test\mymaic
copy .env.production .env
npm install
npm run build
pm2 start ecosystem.config.js
```

## 不包含的内容（需用户自行补充）

- `node_modules/`：通过 `npm install` 拉取
- `.next/`：通过 `npm run build` 生成
- `.git/`：通过 `git init && git remote add origin <url> && git fetch` 从 GitHub 拉取
- `chrome-headless-shell.zip` / `src/components/MOSS-TTS-Nano/models/*.data` / `src/components/remotion-composition/public/*.wav`：从沙箱或备份拷贝

## 验证
- 关键文件：
  - `src/components/classroom-shell.tsx` 应包含 `seedChatLines = useMemo` 在 chatLines useState 之前
  - `src/app/classroom/[id]/error.tsx` 应存在
  - `src/app/api/classroom-error/route.ts` 应存在
  - `debug-classroom-redirect-fail.md` 应存在
