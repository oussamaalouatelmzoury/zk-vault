import { expect, test, type Locator } from '@playwright/test'

const DOCS = '../docs'
const PASSWORD = 'correct horse battery staple'
const EMAIL = `demo-${Date.now() % 100_000}@example.com`

const typeInto = (field: Locator, text: string, delay = 35) =>
  field.pressSequentially(text, { delay })

test('record the README demo', async ({ page }) => {
  // Register
  await page.goto('/#/register')
  await typeInto(page.getByLabel('Email'), EMAIL)
  await typeInto(page.getByLabel('Master password', { exact: true }), PASSWORD, 20)
  await typeInto(page.getByLabel('Confirm master password'), PASSWORD, 20)
  await page.getByRole('button', { name: 'Create vault' }).click()
  await expect(page).toHaveURL(/#\/vault/)
  await page.waitForTimeout(600)

  // First item: generated password and a 2FA secret
  const form = page.locator('form.item-form')
  await page.getByRole('button', { name: 'New item' }).click()
  await typeInto(form.getByLabel('Title'), 'GitHub', 60)
  await typeInto(form.getByLabel('Username'), 'octocat', 50)
  await form.getByRole('button', { name: 'Generate' }).click()
  await page.waitForTimeout(500)
  await typeInto(form.getByLabel('URL'), 'https://github.com', 25)
  await form.getByLabel('2FA secret (optional)').fill('JBSWY3DPEHPK3PXP')
  await page.waitForTimeout(500)
  await form.getByRole('button', { name: 'Save' }).click()
  await page.waitForTimeout(700)

  // Two more items, quickly
  const more = [
    ['Bank', 'oussama', 'https://bank.example'],
    ['Email', 'me@example.com', 'https://mail.example'],
  ]
  for (const [title, username, url] of more) {
    await page.getByRole('button', { name: 'New item' }).click()
    await form.getByLabel('Title').fill(title!)
    await form.getByLabel('Username').fill(username!)
    await form.getByRole('button', { name: 'Generate' }).click()
    await form.getByLabel('URL').fill(url!)
    await form.getByRole('button', { name: 'Save' }).click()
  }
  await expect(page.locator('main ul > li')).toHaveCount(3)
  await page.waitForTimeout(1200) // let the TOTP countdown tick on screen

  // Search
  const search = page.getByRole('searchbox', { name: 'Search' })
  await typeInto(search, 'git', 150)
  await page.waitForTimeout(800)
  await search.fill('')
  await page.waitForTimeout(400)

  // Copy a password: the clipboard clears itself after 30 s
  await page
    .locator('li', { hasText: 'GitHub' })
    .getByRole('button', { name: 'Copy password' })
    .click()
  await page.waitForTimeout(1500)

  // Lock and unlock: items are decrypted again in the browser
  await page.getByRole('button', { name: 'Lock' }).click()
  await expect(page).toHaveURL(/#\/login/)
  await page.getByLabel('Email').fill(EMAIL)
  await typeInto(page.getByLabel('Master password', { exact: true }), PASSWORD, 20)
  await page.getByRole('button', { name: 'Unlock' }).click()
  await expect(page.locator('main ul > li')).toHaveCount(3)
  await page.waitForTimeout(1500)

  // Screenshots for the README and LinkedIn (light and dark)
  await page.screenshot({ path: `${DOCS}/vault-light.png` })
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.screenshot({ path: `${DOCS}/vault-dark.png` })

  await page.close()
  await page.video()!.saveAs(`${DOCS}/demo.webm`)
})
