/**
 * 测试运行器的模块注册钩子（`--experimental-strip-types --import ./scripts/test-alias-register.mjs`）。
 *
 * 除了注册 `@/` 别名钩子，这里还给测试进程隔离运行期数据目录：没有显式指定
 * `MYMAIC_DATA_DIR` 时，指到一个新建的临时目录。
 *
 * 为什么在运行器里做，而不是靠「记得传环境变量」这条纪律：仓库根的 `data/` 是被
 * git 跟踪的（14 个 json），而 JSON store 默认写 `process.cwd()/data`。跑一次
 * `npm run test:unit` 就会把测试数据写进版本库目录，测试之间还会互相看到对方的
 * 写入。K-15 那个 console.error 护栏挡不住这条：它只在 NODE_ENV=production 触发，
 * 而测试不是 production。
 *
 * 每个测试进程都会重新执行本文件（node --test 的子进程继承 execArgv），所以每个
 * 进程拿到自己的临时目录，互不干扰。
 */
import { mkdtempSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.MYMAIC_DATA_DIR) {
  process.env.MYMAIC_DATA_DIR = mkdtempSync(join(tmpdir(), 'mymaic-test-'));
}

register('./test-alias-hooks.mjs', import.meta.url);
