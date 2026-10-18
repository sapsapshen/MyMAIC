/**
 * 授予 / 撤销 / 查看 `admin` 角色。
 *
 * 「自进化（PenguinHarness）+ 运行日志」只对 admin 角色开放（见
 * `src/lib/companion/visibility.ts` 与 `api/companion/log`）。角色本身来自
 * 001 迁移里的 `app_roles` 种子，但没有任何账号被默认授予。线上需要显式授权：
 *
 *   node --env-file=.env.local scripts/grant-admin.mjs list
 *   node --env-file=.env.local scripts/grant-admin.mjs grant sapsap@qq.com
 *   node --env-file=.env.local scripts/grant-admin.mjs revoke sapsap@qq.com
 *
 * 授权后无需重启进程：`getRequestSession()` 每次请求都从库里重算 roles，
 * 前端下一次 presence（≤20s）或重连 SSE 就能拿到 `admin: true`。
 *
 * 注意：`admin` 目前只影响展示层可见性；真正的权限位是 `app_permissions`
 * 里的 `admin.manage`（role_admin 已关联）。
 */

import { Client } from 'pg';

const ADMIN_ROLE_ID = 'role_admin';

function usage() {
  console.error('usage: node --env-file=.env.local scripts/grant-admin.mjs <list|grant|revoke> [email]');
  process.exit(2);
}

async function listRoles(client, email) {
  const { rows } = await client.query(
    `
      SELECT u.email,
             COALESCE(ARRAY_AGG(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
      FROM app_users u
      LEFT JOIN user_roles ur ON ur.user_id = u.id
      LEFT JOIN app_roles r ON r.id = ur.role_id
      WHERE u.email = LOWER($1)
      GROUP BY u.id, u.email
    `,
    [email],
  );
  return rows[0] ?? null;
}

async function main() {
  const [action, email] = process.argv.slice(2);
  if (!action) usage();

  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL 缺失：请用 --env-file 指向 .env.local');
    process.exit(1);
  }

  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    if (action === 'list') {
      const { rows } = await client.query(
        `
          SELECT u.email,
                 COALESCE(ARRAY_AGG(r.code ORDER BY r.code) FILTER (WHERE r.code IS NOT NULL), '{}') AS roles
          FROM app_users u
          LEFT JOIN user_roles ur ON ur.user_id = u.id
          LEFT JOIN app_roles r ON r.id = ur.role_id
          GROUP BY u.id, u.email
          ORDER BY u.email
        `,
      );
      for (const row of rows) {
        const mark = row.roles.includes('admin') ? '*' : ' ';
        console.log(`${mark} ${row.email} :: ${row.roles.join(',') || '(none)'}`);
      }
      console.log(`\n${rows.length} 个账号，标 * 的是 admin`);
      return;
    }

    if (action !== 'grant' && action !== 'revoke') usage();
    if (!email) usage();

    const before = await listRoles(client, email);
    if (!before) {
      console.error(`账号不存在：${email}`);
      process.exit(1);
    }

    if (action === 'grant') {
      await client.query(
        `
          INSERT INTO user_roles(user_id, role_id)
          SELECT u.id, $2 FROM app_users u WHERE u.email = LOWER($1)
          ON CONFLICT (user_id, role_id) DO NOTHING
        `,
        [email, ADMIN_ROLE_ID],
      );
    } else {
      await client.query(
        `
          DELETE FROM user_roles ur
          USING app_users u
          WHERE ur.user_id = u.id
            AND u.email = LOWER($1)
            AND ur.role_id = $2
        `,
        [email, ADMIN_ROLE_ID],
      );
    }

    const after = await listRoles(client, email);
    console.log(`${action} ${email}`);
    console.log(`  before: ${before.roles.join(',') || '(none)'}`);
    console.log(`  after : ${after.roles.join(',') || '(none)'}`);
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
