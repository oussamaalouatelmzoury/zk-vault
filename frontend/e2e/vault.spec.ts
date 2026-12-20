import { createHmac } from 'node:crypto'
import { readFile } from 'node:fs/promises'

import { expect, test, type Page } from '@playwright/test'

const PASSWORD = 'correct horse battery staple'
const NEW_PASSWORD = 'another long master password'
const BACKUP_PASSWORD = 'backup password for the test'
const TOTP_SECRET = 'JBSWY3DPEHPK3PXP'

const uniqueEmail = () =>
  `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`

/** Independent RFC 6238 implementation, so the app is checked against something it did not compute. */
function totp(secret: string, time: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  const bits = [...secret].map((c) => alphabet.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30_000)))
  const mac = createHmac('sha1', key).update(counter).digest()
  const offset = mac[mac.length - 1]! & 0x0f
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

async function register(page: Page): Promise<string> {
  const email = uniqueEmail()
  await page.goto('/#/register')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Master password', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Confirm master password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Create vault' }).click()
  await expect(page).toHaveURL(/#\/vault/)
  return email
}

async function unlock(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Master password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Unlock' }).click()
}

interface NewItem {
  title: string
  username?: string
  password?: string // generated when missing
  totp?: string
}

async function addItem(page: Page, item: NewItem) {
  await page.getByRole('button', { name: 'New item' }).click()
  const form = page.locator('form.item-form')
  await form.getByLabel('Title').fill(item.title)
  if (item.username) await form.getByLabel('Username').fill(item.username)
  if (item.password) await form.getByLabel('Password', { exact: true }).fill(item.password)
  else await form.getByRole('button', { name: 'Generate' }).click()
  if (item.totp) await form.getByLabel('2FA secret (optional)').fill(item.totp)
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(page.locator('li', { hasText: item.title })).toBeVisible()
}

const itemRow = (page: Page, title: string) => page.locator('li', { hasText: title })

test('registration enforces a minimum length and opens an empty vault', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveURL(/#\/login/)

  await page.goto('/#/register')
  await page.getByLabel('Email').fill(uniqueEmail())
  await page.getByLabel('Master password', { exact: true }).fill('short')
  await page.getByLabel('Confirm master password').fill('short')
  await page.getByRole('button', { name: 'Create vault' }).click()
  await expect(page.getByRole('alert')).toHaveText('Use at least 12 characters.')

  await register(page)
  await expect(page.getByText('Your vault is empty')).toBeVisible()
})

test('create, search, edit and delete items', async ({ page }) => {
  await register(page)

  await page.getByRole('button', { name: 'New item' }).click()
  const form = page.locator('form.item-form')
  await form.getByRole('button', { name: 'Generate' }).click()
  await expect(form.getByLabel('Password', { exact: true })).toHaveValue(/^.{20}$/)
  await form.getByRole('button', { name: 'Cancel' }).click()

  await addItem(page, { title: 'Bank', username: 'oussama' })
  await addItem(page, { title: 'GitHub', username: 'octocat', password: 'pw-github' })
  const rows = page.locator('main ul > li')
  await expect(rows).toHaveCount(2)

  await page.getByRole('searchbox', { name: 'Search' }).fill('git')
  await expect(rows).toHaveCount(1)
  await page.getByRole('searchbox', { name: 'Search' }).fill('')

  await itemRow(page, 'GitHub').getByRole('button', { name: 'Edit' }).click()
  await page.locator('form.item-form').getByLabel('Title').fill('GitHub (work)')
  await page.locator('form.item-form').getByRole('button', { name: 'Save' }).click()
  await expect(itemRow(page, 'GitHub (work)')).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await itemRow(page, 'Bank').getByRole('button', { name: 'Delete' }).click()
  await expect(rows).toHaveCount(1)
})

test('rejects an invalid 2FA secret and shows the same TOTP code as an authenticator', async ({
  page,
}) => {
  await register(page)

  await page.getByRole('button', { name: 'New item' }).click()
  const form = page.locator('form.item-form')
  await form.getByLabel('Title').fill('Broken')
  await form.getByLabel('Password', { exact: true }).fill('x')
  await form.getByLabel('2FA secret (optional)').fill('hola!')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(form.getByRole('alert')).toContainText('2FA')
  await form.getByRole('button', { name: 'Cancel' }).click()

  await addItem(page, { title: 'GitHub', password: 'pw', totp: TOTP_SECRET })
  const code = itemRow(page, 'GitHub').locator('.code')
  await expect(code).toHaveText(/^\d{3} \d{3}$/)

  const shown = (await code.innerText()).replace(/\s/g, '')
  const now = Date.now()
  expect([totp(TOTP_SECRET, now - 30_000), totp(TOTP_SECRET, now)]).toContain(shown)
})

test('the server only ever receives ciphertext', async ({ page }) => {
  const bodies: string[] = []
  page.on('request', (request) => {
    if (request.url().startsWith('http://localhost:8000/')) bodies.push(request.postData() ?? '')
  })

  await register(page)
  await addItem(page, {
    title: 'Secret bank',
    username: 'me@bank.example',
    password: 'hunter2-very-secret',
    totp: TOTP_SECRET,
  })

  const sent = bodies.join('\n')
  expect(sent).toContain('ciphertext')
  for (const plaintext of [
    PASSWORD,
    'Secret bank',
    'me@bank.example',
    'hunter2-very-secret',
    TOTP_SECRET,
  ]) {
    expect(sent).not.toContain(plaintext)
  }
})

test('locking, wrong password and reloading', async ({ page }) => {
  const email = await register(page)
  await addItem(page, { title: 'Bank', password: 'pw-bank' })

  await page.getByRole('button', { name: 'Lock' }).click()
  await expect(page).toHaveURL(/#\/login/)

  await unlock(page, email, 'definitely the wrong password')
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password')

  await unlock(page, email)
  await expect(itemRow(page, 'Bank')).toBeVisible()

  await page.reload() // keys live only in memory
  await expect(page).toHaveURL(/#\/login/)
})

test('clears the clipboard and auto-locks after inactivity', async ({ page }) => {
  await page.clock.install()
  await register(page)
  await addItem(page, { title: 'Bank', password: 'copy-me-please' })

  await itemRow(page, 'Bank').getByRole('button', { name: 'Copy password' }).click()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('copy-me-please')

  await page.clock.fastForward('00:31')
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('')

  await page.clock.fastForward('05:00')
  await expect(page).toHaveURL(/#\/login/)
})

test('changing the master password keeps every item', async ({ page }) => {
  const email = await register(page)
  await addItem(page, { title: 'Bank', password: 'pw-bank' })

  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Current password').fill('definitely the wrong password')
  await page.getByLabel('New password', { exact: true }).fill(NEW_PASSWORD)
  await page.getByLabel('Confirm new password').fill(NEW_PASSWORD)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('alert')).toHaveText('Password is incorrect')

  await page.getByLabel('Current password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByRole('status')).toContainText('Password changed')

  await page.getByRole('link', { name: /Back to vault/ }).click()
  await page.getByRole('button', { name: 'Lock' }).click()

  await unlock(page, email, PASSWORD)
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password')

  await unlock(page, email, NEW_PASSWORD)
  await expect(itemRow(page, 'Bank')).toBeVisible()
})

test('deleting the account', async ({ page }) => {
  const email = await register(page)
  await page.getByRole('link', { name: 'Settings' }).click()

  const zone = page.locator('.danger-zone')
  const button = zone.getByRole('button', { name: 'Delete my account' })
  await expect(button).toBeDisabled()

  await zone.getByLabel('Master password').fill('definitely the wrong password')
  await zone.getByLabel(/I understand/).check()
  await button.click()
  await expect(zone.getByRole('alert')).toHaveText('Password is incorrect')

  await zone.getByLabel('Master password').fill(PASSWORD)
  await button.click()
  await expect(page).toHaveURL(/#\/register/)

  await page.goto('/#/login')
  await unlock(page, email)
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password')
})

test('export an encrypted backup and import it into another account', async ({
  page,
}, testInfo) => {
  await register(page)
  await addItem(page, { title: 'Bank', username: 'me', password: 'pw-bank-secret' })
  await addItem(page, { title: 'GitHub', password: 'pw-github-secret', totp: TOTP_SECRET })

  // Export
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Backup password', { exact: true }).fill(BACKUP_PASSWORD)
  await page.getByLabel('Confirm backup password').fill(BACKUP_PASSWORD)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download encrypted backup' }).click(),
  ])
  const file = testInfo.outputPath('backup.json')
  await download.saveAs(file)

  const contents = await readFile(file, 'utf8')
  expect(contents).toContain('zk-vault-backup')
  for (const plaintext of ['Bank', 'pw-bank-secret', 'pw-github-secret', TOTP_SECRET]) {
    expect(contents).not.toContain(plaintext)
  }

  // A brand new account imports the file
  await page.getByRole('link', { name: /Back to vault/ }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/#\/login/) // wait for logout to finish
  await register(page)
  await page.getByRole('link', { name: 'Settings' }).click()
  await page.getByLabel('Backup or CSV file').setInputFiles(file)
  await page.getByLabel('Password of the backup').fill(BACKUP_PASSWORD)
  await page.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(page.getByText('Imported 2 items.')).toBeVisible()

  await page.getByRole('link', { name: /Back to vault/ }).click()
  await expect(page.locator('main ul > li')).toHaveCount(2)
  await expect(itemRow(page, 'GitHub').locator('.code')).toHaveText(/^\d{3} \d{3}$/)
})