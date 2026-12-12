import { describe, it, expect } from 'vitest'
import { FONT_SIZES, fontSizeChoices, markerFontSize, roundFontSize, stepFontSize } from '../../../app/utils/fontSizes'

describe('roundFontSize', () => {
  it('keeps one decimal, and none for a whole size', () => {
    expect(roundFontSize(14)).toBe(14)
    expect(roundFontSize(18.6667)).toBe(18.7)
    expect(roundFontSize(13.3333)).toBe(13.3)
  })
})

describe('fontSizeChoices', () => {
  it('is the listed sizes for a size on the list', () => {
    expect(fontSizeChoices(14)).toEqual(FONT_SIZES)
  })

  it('adds a size that is not listed, in order', () => {
    expect(fontSizeChoices(16)).toEqual([9, 10, 11, 12, 13, 14, 16, 18, 24, 36, 48, 64, 72])
    expect(fontSizeChoices(8)[0]).toBe(8)
    expect(fontSizeChoices(100).at(-1)).toBe(100)
  })

  it('ignores a size that is not a size', () => {
    expect(fontSizeChoices(Number.NaN)).toEqual(FONT_SIZES)
    expect(fontSizeChoices(0)).toEqual(FONT_SIZES)
  })
})

describe('stepFontSize', () => {
  it('moves to the next listed size', () => {
    expect(stepFontSize(14, 1)).toBe(18)
    expect(stepFontSize(14, -1)).toBe(13)
  })

  it('moves from an unlisted size to its listed neighbour', () => {
    expect(stepFontSize(16, 1)).toBe(18)
    expect(stepFontSize(16, -1)).toBe(14)
  })

  it('stops at the ends of the list', () => {
    expect(stepFontSize(72, 1)).toBe(72)
    expect(stepFontSize(9, -1)).toBe(9)
    expect(stepFontSize(100, 1)).toBe(100)
    expect(stepFontSize(100, -1)).toBe(72)
  })
})

describe('markerFontSize', () => {
  it('is the largest legacy size when no text has it', () => {
    expect(markerFontSize([14])).toBe('7')
    expect(markerFontSize([])).toBe('7')
  })

  it('avoids a size the text is already drawn at', () => {
    expect(markerFontSize([48])).toBe('6')
    expect(markerFontSize([48, 32, 14])).toBe('5')
    expect(markerFontSize([47.9])).toBe('6')
  })

  it('still answers when every legacy size is in use', () => {
    expect(markerFontSize([48, 32, 24, 18, 16, 13, 10])).toBe('7')
  })
})
