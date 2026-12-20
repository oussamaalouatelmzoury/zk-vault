// @vitest-environment node
import { describe, expect, it } from 'vitest'

import type { VaultItem } from '@/crypto'

import { BackupError, createBackup, csvToItems, openBackup, parseCsv } from '..'

const ITERATIONS = 100_000 // the minimum openBackup accepts; keeps the tests fast
const ITEMS: VaultItem[] = [
  { title: 'Bank', username: 'me', password: 'pw-bank-1' },
  {
    title: 'GitHub',
    username: 'octocat',
    password: 'pw-github-2',
    url: 'https://github.com',
    totp: 'JBSWY3DPEHPK3PXP',
  },
]

describe('encrypted backup', () => {
  it('round-trips every item', async () => {
    const text = await createBackup(ITEMS, 'backup password', ITERATIONS)
    expect(await openBackup(text, 'backup password')).toEqual(ITEMS)
  })

  it('contains no plaintext', async () => {
    const text = await createBackup(ITEMS, 'backup password', ITERATIONS)
    for (const secret of ['Bank', 'pw-bank-1', 'octocat', 'JBSWY3DPEHPK3PXP']) {
      expect(text).not.toContain(secret)
    }
  })

  it('rejects a wrong password', async () => {
    const text = await createBackup(ITEMS, 'backup password', ITERATIONS)
    await expect(openBackup(text, 'wrong password')).rejects.toThrow(BackupError)
  })

  it('rejects a modified file', async () => {
    const file = JSON.parse(await createBackup(ITEMS, 'backup password', ITERATIONS))
    file.ciphertext = (file.ciphertext.startsWith('A') ? 'B' : 'A') + file.ciphertext.slice(1)
    await expect(openBackup(JSON.stringify(file), 'backup password')).rejects.toThrow(
      'Wrong password, or the file has been modified.',
    )
  })

  it('rejects files that are not backups, or ask for absurd parameters', async () => {
    await expect(openBackup('not json', 'x')).rejects.toThrow('not a zk-vault backup')
    await expect(openBackup('{"format":"other"}', 'x')).rejects.toThrow('not a zk-vault backup')

    const file = JSON.parse(await createBackup(ITEMS, 'backup password', ITERATIONS))
    file.kdf.iterations = 1_000_000_000
    await expect(openBackup(JSON.stringify(file), 'backup password')).rejects.toThrow(
      'Unsupported backup parameters.',
    )
  })
})

describe('parseCsv', () => {
  it('handles quotes, commas, line breaks, CRLF and a BOM', () => {
    const text = '\uFEFFa,b,c\r\n"x, y","say ""hi""","line 1\nline 2"\r\n'
    expect(parseCsv(text)).toEqual([
      ['a', 'b', 'c'],
      ['x, y', 'say "hi"', 'line 1\nline 2'],
    ])
  })
})

describe('csvToItems', () => {
  it('reads a Chrome export', () => {
    const csv = 'name,url,username,password,note\nGitHub,https://github.com/login,octocat,p@ss,work\n'
    expect(csvToItems(csv)).toEqual([
      {
        title: 'GitHub',
        username: 'octocat',
        password: 'p@ss',
        url: 'https://github.com/login',
        notes: 'work',
      },
    ])
  })

  it('reads a Bitwarden export with TOTP and skips secure notes', () => {
    const csv = [
      'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
      ',,login,Bank,,,0,https://bank.example,me,secret,JBSWY3DPEHPK3PXP',
      ',,note,Wifi,the code is 1234,,0,,,,',
    ].join('\n')
    expect(csvToItems(csv)).toEqual([
      {
        title: 'Bank',
        username: 'me',
        password: 'secret',
        url: 'https://bank.example',
        totp: 'JBSWY3DPEHPK3PXP',
      },
    ])
  })

  it('uses the host as title when there is no name column (Firefox)', () => {
    const csv = '"url","username","password","httpRealm"\n"https://mail.example","me","pw",""\n'
    expect(csvToItems(csv)[0]?.title).toBe('mail.example')
  })

  it('drops invalid TOTP values and rejects files without passwords', () => {
    expect(csvToItems('name,password,totp\nX,pw,not-a-secret!\n')[0]?.totp).toBeUndefined()
    expect(() => csvToItems('name,notes\nX,y\n')).toThrow(BackupError)
  })
})
