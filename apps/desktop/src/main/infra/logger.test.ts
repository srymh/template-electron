import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { rotateLog } from './logger'

let dir: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logger-'))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('rotateLog', () => {
  it('上限を超えていれば 1 世代だけ残して作り直す', () => {
    // Arrange
    const file = path.join(dir, 'log.txt')
    fs.writeFileSync(`${file}.1`, 'older')
    fs.writeFileSync(file, 'x'.repeat(11))

    // Act
    rotateLog(file, 10)

    // Assert
    expect(fs.existsSync(file)).toBe(false)
    expect(fs.readFileSync(`${file}.1`, 'utf8')).toBe('x'.repeat(11))
  })

  it('上限以内なら、そのまま残す', () => {
    // Arrange
    const file = path.join(dir, 'log.txt')
    fs.writeFileSync(file, 'x'.repeat(10))

    // Act
    rotateLog(file, 10)

    // Assert
    expect(fs.readFileSync(file, 'utf8')).toBe('x'.repeat(10))
  })

  it('まだ無ければ何もしない', () => {
    // Arrange
    const file = path.join(dir, 'log.txt')

    // Act
    const act = () => rotateLog(file, 10)

    // Assert
    expect(act).not.toThrow()
  })
})
