import { describe, it, expect } from 'vitest'
import { sanitizeHtml } from '../../../app/utils/sanitizeHtml'

describe('utils/sanitizeHtml', () => {
  it('keeps ordinary rich text as it is', () => {
    const html = '<p>Hello <b>bold</b>, <i>italic</i> and <u>under</u></p><ul><li>one</li><li>two</li></ul>'
    expect(sanitizeHtml(html)).toBe(html)
  })

  it('removes event handler attributes', () => {
    expect(sanitizeHtml('<img src="https://x.test/a.png" onerror="alert(1)"><b onclick="alert(1)">b</b>'))
      .toBe('<img src="https://x.test/a.png"><b>b</b>')
  })

  it('drops scripts, styles, frames and forms with everything inside them', () => {
    const html =
      'a<script>alert(1)</script><style>.os-root{display:none}</style>' +
      '<iframe src="about:blank"></iframe><form><input value="pw"><button>go</button></form>b'
    expect(sanitizeHtml(html)).toBe('ab')
    // On its own: happy-dom's parser loses any text after an svg script.
    expect(sanitizeHtml('<svg><script>alert(1)</script></svg>')).toBe('')
  })

  it('unwraps unknown tags but keeps their text', () => {
    expect(sanitizeHtml('<article><section>kept <custom-el>text</custom-el></section></article>'))
      .toBe('kept text')
  })

  it('drops comments', () => {
    expect(sanitizeHtml('<!--StartFragment--><b>x</b><!--EndFragment-->')).toBe('<b>x</b>')
  })

  it('keeps web and mail links and drops script links', () => {
    expect(sanitizeHtml('<a href="https://example.com" target="_blank">web</a>'))
      .toBe('<a href="https://example.com">web</a>')
    expect(sanitizeHtml('<a href="mailto:a@b.test">mail</a>')).toBe('<a href="mailto:a@b.test">mail</a>')
    expect(sanitizeHtml('<a href="javascript:alert(1)">bad</a>')).toBe('<a>bad</a>')
    expect(sanitizeHtml('<a href=" JaVaScRiPt:alert(1)">bad</a>')).toBe('<a>bad</a>')
    expect(sanitizeHtml('<a href="data:text/html,<script>alert(1)</script>">bad</a>')).toBe('<a>bad</a>')
  })

  it('keeps images only with a web or data:image source', () => {
    expect(sanitizeHtml('<img src="data:image/png;base64,AAAA" alt="pic">'))
      .toBe('<img src="data:image/png;base64,AAAA" alt="pic">')
    expect(sanitizeHtml('<img src="javascript:alert(1)">x')).toBe('x')
    expect(sanitizeHtml('<img>x')).toBe('x')
  })

  it('keeps text styles and drops layout, positioning and urls', () => {
    const out = sanitizeHtml(
      '<span style="color: red; font-weight: bold; position: fixed; inset: 0; z-index: 9999; ' +
        'background-image: url(https://x.test/t.png)">t</span>',
    )
    expect(out).toContain('color: red')
    expect(out).toContain('font-weight: bold')
    expect(out).not.toMatch(/position|inset|z-index|url/)
  })

  it('removes the style attribute when nothing in it is kept', () => {
    expect(sanitizeHtml('<span style="position: fixed">t</span>')).toBe('<span>t</span>')
  })

  it('keeps the attributes TextEdit\'s own formatting writes', () => {
    expect(sanitizeHtml('<font face="Georgia, serif" size="5" color="#333">f</font>'))
      .toBe('<font face="Georgia, serif" size="5" color="#333">f</font>')
    expect(sanitizeHtml('<div align="center" dir="rtl">c</div>')).toBe('<div align="center" dir="rtl">c</div>')
  })

  it('escapes text, so markup written as text stays text', () => {
    expect(sanitizeHtml('<p>a &lt;b&gt; c</p>')).toBe('<p>a &lt;b&gt; c</p>')
  })

  it('returns an empty string for empty input', () => {
    expect(sanitizeHtml('')).toBe('')
  })
})
