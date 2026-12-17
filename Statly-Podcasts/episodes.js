// Runs only in the top frame of Libsyn Stats. Only aggregate values leave this tab.
;(() => {
  // The same whole number and calendar-day rules as the manual importer.
  function downloadCount(s) {
    const v = String(s).trim()
    if (!/^(?:\d+|\d{1,3}(?:[, .\u00a0\u202f]\d{3})+)$/.test(v))
      throw Error('Zadejte celý nezáporný počet stažení IAB.')
    const n = Number(v.replace(/\D/g, ''))
    if (!Number.isSafeInteger(n)) throw Error('Příliš vysoký počet stažení.')
    return n
  }
  const months = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
  function libsynDate(s) {
    const text = String(s)
      .trim()
      .toLowerCase()
      .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+/, '')
    const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/)
    const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    const eu = text.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/)
    const name = text.match(/^([a-z]+)\s+(\d{1,2})(?:th|st|nd|rd)?,?\s+(\d{4})$/)
    const rev = text.match(/^(\d{1,2})\s+([a-z]+),?\s+(\d{4})$/)
    const parts = iso
      ? iso.slice(1)
      : us
        ? [us[3], us[1], us[2]]
        : eu
          ? [eu[3], eu[2], eu[1]]
          : name
            ? [name[3], months.indexOf(name[1].slice(0, 3)) + 1, name[2]]
            : rev
              ? [rev[3], months.indexOf(rev[2].slice(0, 3)) + 1, rev[1]]
              : null
    if (!parts) return null
    const d = parts.map((x) => String(x).padStart(2, '0')).join('-')
    if (
      !Number.isFinite(Date.parse(d)) ||
      new Date(d).toISOString().slice(0, 10) !== d ||
      d < '2000-01-01' ||
      d > new Date().toLocaleDateString('sv-SE')
    )
      return null
    return d
  }
  const visible = (el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden'
  const clean = (str) =>
    str
      .normalize('NFC')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const text = (el) => clean(el.innerText || '')
  // Inline cells and badges can be joined together in innerText. Preserve their boundaries.
  function spaced(root) {
    const parts = []
    const walk = (node) => {
      if (node.nodeType === 3) {
        parts.push(node.textContent)
        return
      }
      if (
        node.nodeType !== 1 ||
        (!visible(node) && getComputedStyle(node).display !== 'contents') ||
        /^(SCRIPT|STYLE|NOSCRIPT)$/.test(node.tagName)
      )
        return
      if (node.tagName === 'IMG') parts.push(node.alt || '')
      for (const child of node.childNodes) walk(child)
    }
    walk(root)
    return clean(parts.join(' '))
  }
  const header = /Title\s*Date\s*First\s*7\s*First\s*30\s*First\s*90\s*Total\b/i
  const heading = /^Episode\s*Totals(?:\s*[·-]?\s*IAB)?$/i
  const pager = /\bPrevious\s*(\d+)?\s*of\s*(\d+)\s*Next\b/i
  function scopedTable(root) {
    // The heading can be outside the bordered card. Keep the pager and rows
    // together, excluding adjacent graphs, daily totals and their controls.
    let section = root
    while (section) {
      const inner = [...section.children].find((el) => {
        if (!visible(el)) return false
        const label = spaced(el)
        return header.test(label) && pager.test(label)
      })
      if (!inner) break
      section = inner
    }
    const label = spaced(section)
    const found = header.exec(label)
    return { root: section, body: label.slice(found.index + found[0].length).trim() }
  }
  const datePattern =
    /(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{1,2}\/\d{4}/gi
  let scrolled = false,
    attempts = 0
  function findSection() {
    const titles = Array.from(
      document.querySelectorAll('h1,h2,h3,h4,h5,h6,div,p,span,strong,b,[role=heading],label'),
    ).filter((el) => el.textContent.length < 65 && heading.test(clean(el.textContent)) && visible(el))
    for (const title of titles) {
      if (!scrolled) {
        title.scrollIntoView({ block: 'start' })
        scrolled = true
      }
      let iab = false
      for (let root = title; root; root = root.parentElement) {
        const label = spaced(root)
        if (
          label.length < 65 &&
          heading.test(label) &&
          (/IAB$/i.test(label) ||
            [...root.querySelectorAll('[alt],[aria-label],[title]')].some(
              (el) =>
                visible(el) && ['alt', 'aria-label', 'title'].some((a) => /^IAB$/i.test(el.getAttribute(a))),
            ))
        )
          iab = true
        const found = header.exec(label)
        if (!found) continue
        const before = label.slice(0, found.index)
        if (!/Episode\s*Totals/i.test(before)) break
        const marker = before.split(/Episode\s*Totals/i).at(-1)
        if ((!iab && !/^\s*[·-]?\s*IAB\b/i.test(marker)) || /unique/i.test(marker)) break
        if (label.match(new RegExp(header, 'gi')).length !== 1) break
        if (
          !pager.test(label) &&
          root.parentElement &&
          pager.test(spaced(root.parentElement).split(header)[1] || '')
        )
          return scopedTable(root.parentElement)
        return scopedTable(root)
      }
    }
    if (!titles.length && attempts++ < 10) window.scrollBy(0, Math.max(500, window.innerHeight * 0.85))
    return { reason: titles.length ? 'iab' : 'missing' }
  }
  function readRows(root, body) {
    const rows = []
    function append(title, day, values) {
      const date = libsynDate(day)
      if (!date || !title || values.length !== 4) throw Error()
      for (const n of values.slice(0, 3)) if (!/^(?:N\/A|[–—-])$/i.test(n)) downloadCount(n)
      rows.push({ date, key: date + ' ' + title, downloads: downloadCount(values[3]) })
    }
    const lines = [...root.querySelectorAll('tr,[role=row],.rt-tr')].filter(
      (el) => visible(el) && text(el) && !header.test(spaced(el)),
    )
    if (lines.length) {
      for (const line of lines) {
        const cells = [...line.querySelectorAll('td,[role=cell],[role=gridcell],.rt-td')]
          .filter(visible)
          .map(text)
        if (cells.length !== 6) {
          rows.length = 0
          break
        }
        append(cells[0], cells[1], cells.slice(2))
      }
      if (rows.length) return rows
    }
    // Some Libsyn layouts are made of plain divs, with no row/cell roles.
    const list = body.split(/\bPrevious\b(?=\s*(?:\d+\s*)?of\s*\d+)/i)[0].trim()
    const dates = [...list.matchAll(datePattern)]
    let offset = 0
    for (const match of dates) {
      const title = list.slice(offset, match.index).trim()
      const metrics = list
        .slice(match.index + match[0].length)
        .match(/^\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)(?=\s|$)/)
      if (!metrics) throw Error()
      append(title, match[0], metrics.slice(1))
      offset = match.index + match[0].length + metrics[0].length
    }
    if (list.slice(offset).trim()) throw Error()
    return rows
  }
  function snapshot() {
    if (
      location.origin !== 'https://five.libsyn.com' ||
      !/^\/show\/stats\/?$/.test(location.pathname) ||
      document.querySelector('input[type=password]')
    )
      return { reason: 'signin' }
    const { root, body, reason } = findSection()
    if (!root) return { reason }
    if (root.querySelector('[aria-busy=true],.rt-loading.-active')) return { reason: 'timeout' }
    const inputs = [...root.querySelectorAll('input')].filter(visible)
    if (
      inputs.some(
        (el) =>
          /search/i.test(el.type + ' ' + el.placeholder + ' ' + el.getAttribute('aria-label')) &&
          el.value.trim(),
      )
    )
      return { reason: 'filter' }
    const footer = body.match(pager)
    if (footer && body.match(new RegExp(pager, 'gi')).length !== 1) return { reason: 'pagination' }
    const field = inputs.find(
      (el) => /^\d+$/.test(el.value.trim()) && !/search/i.test(el.placeholder + ' ' + el.type),
    )
    const page = footer ? Number(footer[1] || field?.value) : 1
    const pages = footer ? Number(footer[2]) : 1
    if (!Number.isSafeInteger(page) || page < 1 || page > pages || !Number.isSafeInteger(pages))
      return { reason: 'pagination' }
    if (!footer && /\bPrevious\b|\bNext\b/i.test(body.slice(-45))) return { reason: 'pagination' }
    const nextLabel = [
      ...root.querySelectorAll('button,a,[role=button],input[type=button],.next,.next-button,div,span'),
    ]
      .filter((el) => visible(el) && /^next$/i.test(text(el) || el.value || el.getAttribute('aria-label')))
      .at(-1)
    const next = nextLabel?.closest('button,a,[role=button]') || nextLabel
    let rows
    try {
      rows = readRows(root, body)
    } catch {
      return { reason: 'invalid' }
    }
    if (!rows.length) return { reason: 'missing' }
    return { page, pages, rows, next, footer }
  }
  let expected = 1,
    totalPages,
    lastDate = '',
    candidate = '',
    previous = '',
    result,
    request,
    size
  let count = 0,
    downloads = 0
  const seen = new Set()
  function step({ start, end }) {
    if (request && request !== start + end) return { failed: true, reason: 'range' }
    request = start + end
    if (result) return result
    const { page, pages, rows, next, footer, reason } = snapshot()
    if (reason) {
      candidate = ''
      return { reason }
    }
    const signature = JSON.stringify(rows)
    if (page !== expected || signature === previous || (totalPages && pages !== totalPages)) {
      candidate = ''
      return { reason: 'pagination' }
    }
    // Require two identical observations. A page number can change before the new rows arrive.
    const current = page + '/' + pages + signature
    if (candidate !== current) {
      candidate = current
      return { reason: 'pagination' }
    }
    totalPages = pages
    size ??= rows.length
    if ((page < pages && rows.length !== size) || rows.length > size) return { reason: 'pagination' }
    for (const row of rows) {
      if (lastDate && row.date > lastDate) return { failed: true, reason: 'order' }
      if (seen.has(row.key)) return { failed: true, reason: 'pagination' }
      seen.add(row.key)
      lastDate = row.date
      if (row.date >= start && row.date <= end) {
        count++
        downloads += row.downloads
      }
    }
    // Do not stop on equality: another release on the first day may be on the next page.
    if (lastDate < start || (page === pages && footer)) {
      result = { done: true, count, downloads }
      return result
    }
    if (!footer || !next || next.closest('[disabled],[aria-disabled=true],.disabled'))
      return { failed: true, reason: 'pagination' }
    expected++
    previous = signature
    candidate = ''
    next.click()
    return { next: true, reason: 'pagination' }
  }
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id || message?.type !== 'libsyn-step') return
    try {
      reply(step(message))
    } catch {
      reply({ failed: true, reason: 'invalid' })
    }
  })
})()
