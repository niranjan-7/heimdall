import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

const MIN_PX = 12
const SRC = join(__dirname, '..', 'src')

// Tailwind `text-[10px]`, CSS / SVG `font-size: 10px` and `font-size=%2210%22`.
const FONT_SIZE = /(?:text-\[|font-size(?::\s*|=(?:%22|")))(\d+(?:\.\d+)?)/g

const files = ['main', 'renderer'].flatMap((dir) =>
  readdirSync(join(SRC, dir), { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(tsx?|css|html)$/.test(f))
    .map((f) => join(dir, f))
)

describe('minimum font size', () => {
  it(`has no text below ${MIN_PX}px`, () => {
    const tooSmall = files.flatMap((file) =>
      readFileSync(join(SRC, file), 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          [...line.matchAll(FONT_SIZE)]
            .filter((m) => Number(m[1]) < MIN_PX)
            .map((m) => `${file}:${i + 1} ${m[0]}`)
        )
    )
    expect(files.length).toBeGreaterThan(0)
    expect(tooSmall).toEqual([])
  })
})
