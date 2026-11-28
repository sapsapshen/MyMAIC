/**
 * E2E: a student really joins a class with the teacher's six-character code.
 *
 * It drives the real UI, not the API directly:
 *   - signs the student in through /auth,
 *   - opens /classes and checks there is exactly one navigation bar,
 *   - rejects a five-character code (the button stays disabled),
 *   - rejects an unknown six-character code with the localized message,
 *   - types the teacher's code and clicks 加入,
 *   - asserts the success message, the class appearing under 我加入的班级,
 *   - asserts the teacher's member count went up by one,
 *   - reloads and asserts the membership persisted.
 *
 * Usage (accounts must exist; the teacher account must own a class):
 *   node tests/e2e/class-join.e2e.mjs \
 *     --base-url http://120.53.222.178 \
 *     --teacher-email demo.reader@alphalio.cn --teacher-password '...' \
 *     --student-email demo.student@alphalio.cn --student-password '...'
 *
 *   Omit --code to create a disposable class through the teacher API and use
 *   its generated code. Pass --code to join an existing class instead.
 *
 * Exit code 0 = every check passed. Failures print "saw / expected".
 */
import { chromium, request } from 'playwright';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const BASE_URL = argOf('base-url', process.env.MYMAIC_E2E_BASE_URL ?? 'http://127.0.0.1:8881');
const TEACHER_EMAIL = argOf('teacher-email', '');
const TEACHER_PASSWORD = argOf('teacher-password', '');
const STUDENT_EMAIL = argOf('student-email', '');
const STUDENT_PASSWORD = argOf('student-password', '');
const EXISTING_CODE = argOf('code', '');
const OUT_DIR = path.resolve(argOf('out', 'test-results/class-join'));

const joinedCopy = /已加入班级|Joined the class|Te has unido a la clase/;
const notFoundCopy = /没有找到这个加入码|No class uses that code|Ninguna clase usa ese codigo/;
const joinLabel = /加入班级|Join a class|Unirse a una clase/;
const joinButton = /^加入$|^Join$|^Unirse$/;
const enrolledHeading = /我加入的班级|Classes I joined|Clases a las que asisto/;

let failures = 0;
function check(name, ok, detail = '') {
  if (ok) {
    console.log(`  PASS ${name}`);
  } else {
    failures += 1;
    console.log(`  FAIL ${name}${detail ? ` -- saw ${detail}` : ''}`);
  }
}

function requireCredentials() {
  const missing = [
    ['teacher-email', TEACHER_EMAIL],
    ['teacher-password', TEACHER_PASSWORD],
    ['student-email', STUDENT_EMAIL],
    ['student-password', STUDENT_PASSWORD],
  ].filter(([, value]) => !value).map(([name]) => name);
  if (missing.length) {
    console.error(`Missing required args: ${missing.join(', ')}`);
    process.exit(2);
  }
}

async function signIn(api, email, password) {
  const response = await api.post('/api/auth/login', { data: { email, password } });
  if (!response.ok()) throw new Error(`login failed for ${email}: ${response.status()}`);
}

async function classesOf(api) {
  const response = await api.get('/api/classes');
  if (!response.ok()) throw new Error(`GET /api/classes -> ${response.status()}`);
  return response.json();
}

async function main() {
  requireCredentials();
  await mkdir(OUT_DIR, { recursive: true });

  const teacherApi = await request.newContext({ baseURL: BASE_URL });
  const studentApi = await request.newContext({ baseURL: BASE_URL });
  await signIn(teacherApi, TEACHER_EMAIL, TEACHER_PASSWORD);
  await signIn(studentApi, STUDENT_EMAIL, STUDENT_PASSWORD);

  let code = EXISTING_CODE;
  let target;
  if (!code) {
    const name = `E2E 班级 ${new Date().toISOString().slice(0, 16)}`;
    const created = await teacherApi.post('/api/classes', { data: { name } });
    if (!created.ok()) throw new Error(`create class -> ${created.status()}`);
    const payload = await created.json();
    code = payload.class.joinCode;
    target = { id: payload.class.id, name };
    console.log(`Created disposable class ${name} (${code})`);
  }
  check('join code is six characters', /^[A-Z0-9]{6}$/.test(code), code);

  const before = await classesOf(teacherApi);
  const beforeClass = target
    ? before.teaching.find((item) => item.id === target.id)
    : before.teaching.find((item) => item.joinCode === code);
  if (!beforeClass) throw new Error(`teacher does not own a class with code ${code}`);
  const beforeCount = beforeClass.memberCount;
  target = { id: beforeClass.id, name: beforeClass.name };
  console.log(`Target class ${target.name} (${code}), members before = ${beforeCount}`);

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${BASE_URL}/auth?redirect=%2Fclasses`, { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').first().fill(STUDENT_EMAIL);
  await page.locator('input[type="password"]').first().fill(STUDENT_PASSWORD);
  await Promise.all([
    page.waitForURL('**/classes', { timeout: 30000 }),
    page.locator('button[type="submit"]').first().click(),
  ]);
  await page.waitForSelector('input[aria-label]', { timeout: 20000 });

  check('exactly one navigation bar', (await page.locator('.plat-nav').count()) === 1,
    `${await page.locator('.plat-nav').count()} nav bars`);

  const codeInput = page.getByLabel(joinLabel).first();
  const submit = page.getByRole('button', { name: joinButton }).last();

  await codeInput.fill('ABC');
  check('five-character code keeps the button disabled', await submit.isDisabled());

  await codeInput.fill('ZZZZZZ');
  check('six characters enable the button', await submit.isEnabled());
  await submit.click();
  await page.waitForTimeout(1200);
  check('unknown code shows the not-found message',
    notFoundCopy.test(await page.locator('body').innerText()),
    (await page.locator('body').innerText()).slice(0, 120));

  await codeInput.fill(code);
  check('valid code enables the button', await submit.isEnabled());
  await submit.click();
  await page.waitForTimeout(1800);
  const afterJoinText = await page.locator('body').innerText();
  check('success message shown', joinedCopy.test(afterJoinText));
  const enrolled = page.locator('section').filter({ hasText: enrolledHeading });
  check('class appears under "classes I joined"', (await enrolled.innerText()).includes(target.name),
    (await enrolled.innerText()).slice(0, 160));
  await page.screenshot({ path: path.join(OUT_DIR, 'joined.png'), fullPage: true });

  const after = await classesOf(teacherApi);
  const afterClass = after.teaching.find((item) => item.id === target.id);
  check('teacher member count increased by one', Boolean(afterClass) && afterClass.memberCount === beforeCount + 1,
    `${beforeCount} -> ${afterClass?.memberCount}`);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);
  check('membership persists after reload',
    (await page.locator('section').filter({ hasText: enrolledHeading }).innerText()).includes(target.name));
  check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 2).join(' | '));

  await browser.close();
  await teacherApi.dispose();
  await studentApi.dispose();

  console.log(failures === 0 ? '\nPASS class join end to end' : `\nFAIL ${failures} check(s)`);
  console.log(`Screenshot: ${path.join(OUT_DIR, 'joined.png')}`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error('FAIL', error.message);
  process.exit(1);
});
