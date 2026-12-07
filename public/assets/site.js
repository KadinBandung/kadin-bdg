import { setupNavigation } from './navigation.js?v=2'

window.va = window.va || function (...args) {
  (window.vaq = window.vaq || []).push(args)
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const root = document.documentElement

const adminListHeader = document.querySelector('.site-header--admin-list')
if (adminListHeader) {
  const filters = adminListHeader.querySelector('.admin-list-filters')
  const search = filters.elements.q
  const status = filters.elements.status
  const results = document.querySelector('.admin-list-content')
  const error = adminListHeader.querySelector('.admin-search-error')
  let timer
  let request

  async function updateResults() {
    const attempt = new AbortController()
    request = attempt
    const url = new URL(filters.action)
    if (search.value.trim()) url.searchParams.set('q', search.value.trim())
    if (status.value) url.searchParams.set('status', status.value)
    results.setAttribute('aria-busy', 'true')
    error.hidden = true
    try {
      const response = await fetch(url, { headers: { 'X-Kadin-List': 'results' }, signal: attempt.signal })
      if (response.redirected) {
        location.assign(url)
        return
      }
      if (!response.ok) throw new Error('Search results unavailable')
      const template = document.createElement('template')
      template.innerHTML = await response.text()
      if (attempt.signal.aborted) return
      const next = template.content.querySelector('.admin-list-content')
      if (!next) throw new Error('Search results unavailable')
      results.replaceChildren(...next.childNodes)
      history.replaceState(history.state, '', url)
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch {
      if (!attempt.signal.aborted) error.hidden = false
    } finally {
      if (request === attempt) results.removeAttribute('aria-busy')
    }
  }

  function queueResults(delay = 0) {
    clearTimeout(timer)
    request?.abort()
    if (delay) timer = setTimeout(updateResults, delay)
    else updateResults()
  }

  search.addEventListener('input', (event) => {
    if (!event.isComposing) queueResults(search.value.trim() ? 180 : 0)
  })
  status.addEventListener('change', () => queueResults())
  filters.addEventListener('submit', (event) => {
    event.preventDefault()
    queueResults()
  })
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      root.style.setProperty('--admin-scroll-inset', `${adminListHeader.offsetHeight + 8}px`)
    }).observe(adminListHeader)
  }
}

function syncMotionMode() {
  if (reducedMotion.matches) root.classList.remove('js-ready')
  else root.classList.add('js-ready')
}
syncMotionMode()

const roughMarks = document.querySelectorAll('[data-rough]')
if (roughMarks.length) {
  let notation
  const marksObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      marksObserver.unobserve(target)
      notation ??= Promise.all([import('/rough-notation.js'), document.fonts.ready])
      notation.then(([{ annotate }]) => {
        const type = target.dataset.rough
        const inHero = target.closest('.hero') !== null
        annotate(target, {
          type,
          color: getComputedStyle(target).getPropertyValue('--rough-ink').trim(),
          strokeWidth: inHero ? 2 : 1.45,
          padding: type === 'underline' ? 0 : 4,
          brackets: ['left'],
          iterations: 1,
          animate: inHero && !reducedMotion.matches,
          animationDuration: 1250,
        }).show()
        target.nextElementSibling?.setAttribute('aria-hidden', 'true')
      }).catch(() => {})
    }
  }, { threshold: 0.25 })
  roughMarks.forEach((mark) => marksObserver.observe(mark))
}

for (const toggle of document.querySelectorAll('.password-toggle')) {
  const input = document.getElementById(toggle.getAttribute('aria-controls'))
  toggle.addEventListener('click', () => {
    const show = input.type === 'password'
    input.type = show ? 'text' : 'password'
    toggle.setAttribute('aria-pressed', String(show))
  })
  toggle.hidden = false
}

const memberCheckDialog = document.getElementById('member-check-dialog')
if (memberCheckDialog?.showModal) {
  const openCheck = document.querySelector('[data-member-check]')
  const form = memberCheckDialog.querySelector('.member-check-form')
  const alert = form.querySelector('[role="alert"]')
  const submit = form.querySelector('[type="submit"]')
  let request

  openCheck.addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    memberCheckDialog.showModal()
    form.elements.email.focus()
  })
  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const attempt = new AbortController()
    request = attempt
    alert.hidden = true
    submit.disabled = true
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: new URLSearchParams(new FormData(form)),
        signal: attempt.signal,
      })
      if (response.status === 204) {
        location.assign('/akun')
        return
      }
      alert.textContent = response.status === 401 ? (await response.json()).error : form.dataset.checkUnavailable
    } catch {
      if (attempt.signal.aborted) return
      alert.textContent = form.dataset.checkUnavailable
    } finally {
      if (request === attempt) submit.disabled = false
    }
    if (!attempt.signal.aborted) alert.hidden = false
  })
  memberCheckDialog.addEventListener('close', () => {
    if (memberCheckDialog.open) return
    request?.abort()
    form.reset()
    form.querySelector('.password-toggle[aria-pressed="true"]')?.click()
    submit.disabled = false
    alert.hidden = true
  })
}

const coverUpload = document.querySelector('input[data-cover-limit]')
if (coverUpload) {
  const uploadError = document.getElementById('post-upload-error')
  coverUpload.addEventListener('change', () => {
    const tooLarge = coverUpload.files[0]?.size > Number(coverUpload.dataset.coverLimit)
    const message = tooLarge ? coverUpload.dataset.coverSizeError : ''
    coverUpload.setCustomValidity(message)
    uploadError.textContent = message
  })
}

const countedFields = document.querySelectorAll('[data-character-count]')
if (countedFields.length) {
  const number = new Intl.NumberFormat(root.lang)
  for (const field of countedFields) {
    const counter = document.getElementById(field.dataset.characterCount)
    const updateCount = () => {
      const size = field.value.length
      const overLimit = size > field.maxLength
      counter.textContent = `${number.format(size)} / ${number.format(field.maxLength)}`
      counter.toggleAttribute('data-over-limit', overLimit)
      field.setCustomValidity(overLimit ? field.form.dataset.lengthError : '')
    }
    field.addEventListener('input', updateCount)
    updateCount()
  }
}

let lenisInstance = null
setupNavigation((top) => {
  if (lenisInstance) lenisInstance.scrollTo(top, { immediate: true, force: true })
  else window.scrollTo({ top, behavior: 'instant' })
})
if (document.body.classList.contains('home-page') && !reducedMotion.matches) {
  import('/lenis.js')
    .then(({ default: Lenis }) => {
      if (reducedMotion.matches) return
      lenisInstance = new Lenis({ autoRaf: true, anchors: true, lerp: 0.15, wheelMultiplier: 0.92, stopInertiaOnNavigate: true })
      lenisInstance.on('scroll', ({ scroll }) => scheduleScrollSync(scroll))
    })
    .catch(() => {})
}

const scrollScenes = [...document.querySelectorAll('[data-scroll-scene]')]
const scrollProgressBar = document.querySelector('.scroll-progress-bar')
let sceneMetrics = []
let maxScroll = 1
let lastProgress = -1
let rafPending = false
let latestScrollY = window.scrollY
let syncDock

function measureLayout() {
  const vh = window.innerHeight || 1
  maxScroll = Math.max(1, document.documentElement.scrollHeight - vh)
  sceneMetrics = scrollScenes.map((el) => {
    const rect = el.getBoundingClientRect()
    return {
      el,
      kind: el.dataset.scrollScene,
      top: rect.top + window.scrollY,
      height: rect.height || vh,
      lastP: -1,
    }
  })
  applyScrollSync(window.scrollY)
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function applyScrollSync(scrollY) {
  const vh = window.innerHeight || 1
  const docP = clamp01(scrollY / maxScroll)
  if (Math.abs(docP - lastProgress) > 0.0005) {
    lastProgress = docP
    scrollProgressBar?.style.setProperty('--scroll-progress', docP.toFixed(4))
  }

  if (!reducedMotion.matches) {
    for (const item of sceneMetrics) {
      let p
      if (item.kind === 'hero') {
        p = clamp01((scrollY - item.top) / Math.max(1, item.height * 0.85))
      } else {
        const start = item.top - vh
        const span = vh + item.height
        p = clamp01((scrollY - start) / Math.max(1, span))
      }
      if (Math.abs(p - item.lastP) > 0.0008) {
        item.lastP = p
        item.el.style.setProperty('--p', p.toFixed(4))
      }
    }
  }
  syncDock?.(scrollY, vh)
}

function scheduleScrollSync(scrollY) {
  latestScrollY = scrollY
  if (rafPending) return
  rafPending = true
  requestAnimationFrame(() => {
    rafPending = false
    applyScrollSync(latestScrollY)
  })
}

window.addEventListener(
  'scroll',
  () => {
    if (!lenisInstance) scheduleScrollSync(window.scrollY)
  },
  { passive: true },
)

window.addEventListener('resize', measureLayout, { passive: true })
if ('ResizeObserver' in window) {
  const mainEl = document.querySelector('main')
  if (mainEl) new ResizeObserver(measureLayout).observe(mainEl)
}
reducedMotion.addEventListener('change', (event) => {
  syncMotionMode()
  if (event.matches) {
    if (lenisInstance) {
      lenisInstance.destroy()
      lenisInstance = null
    }
    for (const item of sceneMetrics) item.el.style.removeProperty('--p')
  } else {
    measureLayout()
  }
})

const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      entry.target.classList.add('revealed')
      revealObserver.unobserve(entry.target)
    }
  },
  { threshold: 0.14, rootMargin: '0px 0px -4% 0px' },
)
document.querySelectorAll('[data-reveal]').forEach((el) => revealObserver.observe(el))

const triptych = document.querySelector('.graha--triptych')
if (triptych && !reducedMotion.matches && window.matchMedia('(pointer: fine)').matches) {
  let clientX = 0
  let clientY = 0
  let pointerFrame = null
  triptych.addEventListener('pointermove', (event) => {
    clientX = event.clientX
    clientY = event.clientY
    if (pointerFrame !== null) return
    pointerFrame = requestAnimationFrame(() => {
      pointerFrame = null
      const rect = triptych.getBoundingClientRect()
      const px = ((clientX - rect.left) / rect.width - 0.5) * 2
      const py = ((clientY - rect.top) / rect.height - 0.5) * 2
      triptych.style.setProperty('--px', px.toFixed(3))
      triptych.style.setProperty('--py', py.toFixed(3))
    })
  })
  triptych.addEventListener('pointerleave', () => {
    if (pointerFrame !== null) cancelAnimationFrame(pointerFrame)
    pointerFrame = null
    triptych.style.setProperty('--px', '0')
    triptych.style.setProperty('--py', '0')
  })
}

const dockWrap = document.querySelector('[data-floating-dock]')
const siteFooter = document.querySelector('[data-site-footer]')
if (dockWrap && siteFooter) {
  const footerObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        dockWrap.classList.toggle('is-hidden-near-footer', entry.isIntersecting)
      }
    },
    { threshold: 0.05 },
  )
  footerObserver.observe(siteFooter)
}

if (dockWrap) {
  const desktopDock = dockWrap.querySelector('.floating-dock')
  const linksBox = dockWrap.querySelector('.dock-links')
  const pill = dockWrap.querySelector('.dock-pill')
  const desktopItems = [...desktopDock.querySelectorAll('a')]
  let currentLink = linksBox.querySelector('[aria-current]')

  const positionPill = (animate = false) => {
    const width = currentLink?.getBoundingClientRect().width ?? 0
    linksBox.toggleAttribute('data-pill-ready', width > 0)
    if (!width) return
    const x = currentLink.getBoundingClientRect().left - linksBox.getBoundingClientRect().left
    pill.style.transitionDuration = animate ? '' : '0ms'
    pill.style.width = `${width}px`
    pill.style.transform = `translateX(${x}px)`
  }

  const measureLabels = () => {
    for (const label of desktopDock.querySelectorAll('.dock-label')) {
      if (label.scrollWidth) label.style.setProperty('--dock-label-width', `${label.scrollWidth + 1}px`)
    }
    positionPill()
  }
  measureLabels()
  document.fonts?.ready.then(measureLabels)
  if ('ResizeObserver' in window) new ResizeObserver(() => positionPill()).observe(linksBox)

  const mobileBar = dockWrap.querySelector('.mobile-dock-bar')
  const mobileDock = dockWrap.querySelector('.mobile-dock')
  if (mobileDock) {
    mobileDock.querySelector('nav').addEventListener('click', (event) => {
      if (event.target.closest('a')) mobileDock.open = false
    })
    document.addEventListener('pointerdown', (event) => {
      if (mobileDock.open && !mobileDock.contains(event.target)) mobileDock.open = false
    })
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && mobileDock.open) mobileDock.open = false
    })
  }

  if (location.pathname === '/') {
    const sectionLinks = [...dockWrap.querySelectorAll('nav a')]
    let currentHref = '/'
    syncDock = (scrollY, viewportHeight) => {
      const scene = sceneMetrics.findLast(({ el, top }) => el.id && top <= scrollY + viewportHeight * 0.35)
      const id = scene?.el.id
      const href = !id ? '/' : id === 'berita' ? '/berita' : `#${id}`
      const changed = href !== currentHref

      if (changed) {
        currentHref = href
        for (const link of sectionLinks) {
          if (link.getAttribute('href') === href) {
            link.setAttribute('aria-current', id ? 'location' : 'page')
          } else {
            link.removeAttribute('aria-current')
          }
        }
        currentLink = linksBox.querySelector('[aria-current]')
      }

      const hero = sceneMetrics[0]
      const compact = Boolean(hero && scrollY + 1 >= hero.top + hero.height)
      if (compact !== dockWrap.classList.contains('is-compact')) {
        const focused = document.activeElement
        const focusedHref = focused?.getAttribute('href')
        dockWrap.classList.toggle('is-compact', compact)
        mobileDock.open = false

        if (compact && mobileBar.contains(focused)) {
          const next = desktopItems.find((link) => link.getAttribute('href') === focusedHref) ?? currentLink
          next?.focus({ preventScroll: true })
        } else if (!compact && desktopDock.contains(focused) && mobileBar.offsetWidth) {
          const next = mobileBar.querySelector(focusedHref === '/daftar' ? '.dock-register' : 'summary')
          next?.focus({ preventScroll: true })
        }
        positionPill()
      } else if (changed) {
        positionPill(true)
      }
    }
  }
}
measureLayout()

const langDropdown = document.querySelector('[data-lang-dropdown]')
if (langDropdown) {
  langDropdown.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      if (location.pathname !== '/' || !location.hash) return
      const target = new URL(link.href)
      target.searchParams.set('next', `/${location.hash}`)
      link.href = target.href
    })
  })
  document.addEventListener('pointerdown', (event) => {
    if (langDropdown.open && !langDropdown.contains(event.target)) langDropdown.open = false
  })
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && langDropdown.open) langDropdown.open = false
  })
}

const adminMenuToggle = document.querySelector('.admin-menu-toggle')
if (adminMenuToggle) {
  const adminDrawer = document.getElementById(adminMenuToggle.getAttribute('aria-controls'))
  adminMenuToggle.addEventListener('click', () => {
    if (langDropdown) langDropdown.open = false
    adminDrawer.showModal()
  })
  adminDrawer.addEventListener('click', (event) => {
    if (event.target === adminDrawer && event.clientX > adminDrawer.getBoundingClientRect().right) adminDrawer.close()
  })
}

const applicationDialog = document.getElementById('application-dialog')
if (applicationDialog) {
  const content = applicationDialog.querySelector('[data-application-content]')
  const loading = content.firstElementChild
  let request
  document.querySelector('.admin-list-content').addEventListener('click', async (event) => {
    const link = event.target.closest('[data-application-detail]')
    if (!link || !applicationDialog.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    request?.abort()
    request = new AbortController()
    const { signal } = request
    content.replaceChildren(loading.cloneNode(true))
    applicationDialog.showModal()
    try {
      const url = new URL(link.href)
      url.searchParams.set('dialog', '1')
      const response = await fetch(url, { signal })
      if (!response.ok || response.redirected) throw new Error('Application detail unavailable')
      const html = await response.text()
      if (!signal.aborted) content.innerHTML = html
    } catch {
      if (!signal.aborted) location.assign(link.href)
    }
  })
  applicationDialog.addEventListener('close', () => {
    if (applicationDialog.open) return
    request?.abort()
    content.replaceChildren()
  })
}

let supportsDisplayTransition
function canTransitionDisplay() {
  if (supportsDisplayTransition !== undefined) return supportsDisplayTransition
  if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
    return false
  }
  const probe = document.createElement('div')
  probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;'
  document.body.appendChild(probe)
  getComputedStyle(probe).display
  probe.style.display = 'none'
  supportsDisplayTransition = getComputedStyle(probe).display === 'block'
  probe.remove()
  return supportsDisplayTransition
}

function supportsTopLayerExit() {
  return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay()
}

async function closeTopLayer(element) {
  if (!supportsTopLayerExit() && !reducedMotion.matches) {
    element.setAttribute('data-closing', '')
    const animations = element.getAnimations({ subtree: true })
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((a) => a.finished)),
        new Promise((r) => setTimeout(r, 800)),
      ])
    }
    if (!element.hasAttribute('data-closing')) return
    element.removeAttribute('data-closing')
  }
  element.close()
}

const media = document.querySelector('#media-dialog')
if (media) {
  const slot = media.querySelector('.media-slot')
  const source = media.querySelector('.media-source')
  const sourceLabel = source.querySelector('[data-media-source-label]')
  const mediaTitle = media.querySelector('#media-title')
  const closeForm = media.querySelector('.dialog-heading form')

  document.querySelectorAll('[data-media]').forEach((link) =>
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      const { media: url, provider, mediaTitle: title } = link.dataset
      const frame = document.createElement('iframe')
      frame.src = url
      frame.title = title
      frame.allow = 'encrypted-media; picture-in-picture; fullscreen'
      frame.referrerPolicy = 'strict-origin-when-cross-origin'
      frame.allowFullscreen = true
      media.dataset.provider = provider
      mediaTitle.textContent = title
      source.href = link.href
      sourceLabel.textContent = `${document.documentElement.lang === 'en' ? 'Open on' : 'Buka di'} ${provider}`
      slot.replaceChildren(frame)
      media.showModal()
    }),
  )
  closeForm?.addEventListener('submit', (event) => {
    event.preventDefault()
    closeTopLayer(media)
  })
  media.addEventListener('cancel', (event) => {
    event.preventDefault()
    closeTopLayer(media)
  })
  media.addEventListener('close', () => slot.replaceChildren())
}

document.querySelectorAll('[data-video-player]').forEach((player) => {
  const trigger = player.querySelector('[data-play-inline]')
  const embedSrc = player.dataset.embedSrc
  const embedTitle = player.dataset.embedTitle || 'Video Profil KADIN'
  if (!trigger || !embedSrc) return
  trigger.addEventListener('click', () => {
    if (player.querySelector('iframe')) return
    const frame = document.createElement('iframe')
    const joiner = embedSrc.includes('?') ? '&' : '?'
    frame.src = `${embedSrc}${joiner}autoplay=1&rel=0`
    frame.title = embedTitle
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allowFullscreen = true
    player.appendChild(frame)
    trigger.hidden = true
    frame.focus({ preventScroll: true })
  })
})

if (!reducedMotion.matches && window.matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('[data-bento-card]').forEach((card) => {
    let cardRaf = false
    card.addEventListener('pointermove', (event) => {
      if (cardRaf) return
      cardRaf = true
      requestAnimationFrame(() => {
        cardRaf = false
        const rect = card.getBoundingClientRect()
        const x = `${(((event.clientX - rect.left) / Math.max(1, rect.width)) * 100).toFixed(1)}%`
        const y = `${(((event.clientY - rect.top) / Math.max(1, rect.height)) * 100).toFixed(1)}%`
        card.style.setProperty('--mx', x)
        card.style.setProperty('--my', y)
      })
    })
  })

  const orbitStage = document.querySelector('[data-orbit-stage]')
  const globe = orbitStage?.querySelector('.about-globe')
  if (orbitStage && globe) {
    let ox = 0
    let oy = 0
    let orbitRaf = false
    orbitStage.addEventListener('pointermove', (event) => {
      const rect = orbitStage.getBoundingClientRect()
      ox = ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2
      oy = ((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2
      if (orbitRaf) return
      orbitRaf = true
      requestAnimationFrame(() => {
        orbitRaf = false
        globe.style.setProperty('--ox', ox.toFixed(3))
        globe.style.setProperty('--oy', oy.toFixed(3))
      })
    })
    orbitStage.addEventListener('pointerleave', () => {
      globe.style.setProperty('--ox', '0')
      globe.style.setProperty('--oy', '0')
    })
  }
}

document.querySelectorAll('[data-article-cover]').forEach((cover) => {
  const hide = () => { cover.hidden = true }
  cover.addEventListener('error', hide, { once: true })
  if (cover.complete && !cover.naturalWidth) hide()
})

document.querySelectorAll('[data-news]').forEach((news) => {
  const buttons = [...news.querySelectorAll('[data-choose-story]')]
  const stories = [...news.querySelectorAll('[data-story]')]
  let activeIndex = 0

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const nextIndex = Number(button.dataset.chooseStory)
      if (nextIndex === activeIndex) return
      const direction = nextIndex > activeIndex ? 'next' : 'prev'
      activeIndex = nextIndex

      for (const item of buttons) item.setAttribute('aria-pressed', String(item === button))
      for (const story of stories) {
        const match = Number(story.dataset.story) === nextIndex
        if (match) {
          story.dataset.slide = direction
          story.hidden = false
        } else {
          story.hidden = true
          delete story.dataset.slide
        }
      }
    })
  }
})

const tactlinkStep = document.querySelector('.registration-tactlink')
const tactlinkPlayer = tactlinkStep?.querySelector('iframe')
let tactlinkVideo = tactlinkStep?.querySelector('[data-tactlink-video]')

function playTactlinkGuide() {
  tactlinkPlayer.src = tactlinkVideo.dataset.tactlinkVideo
  tactlinkPlayer.title = tactlinkVideo.textContent.trim()
  tactlinkPlayer.hidden = false
  tactlinkVideo.setAttribute('aria-current', 'true')
}

if (tactlinkStep) {
  const upload = tactlinkStep.querySelector('[data-qr-limit]')
  const error = tactlinkStep.querySelector('[data-qr-error]')
  const preview = tactlinkStep.querySelector('[data-qr-preview]')
  for (const link of tactlinkStep.querySelectorAll('[data-tactlink-video]')) {
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault()
      if (link === tactlinkVideo) return
      tactlinkVideo.removeAttribute('aria-current')
      tactlinkVideo = link
      playTactlinkGuide()
    })
  }
  upload.addEventListener('change', () => {
    const file = upload.files[0]
    const message = file?.size > Number(upload.dataset.qrLimit) ? upload.dataset.qrSizeError : ''
    upload.setCustomValidity(message)
    error.textContent = message
    error.hidden = !message
    preview.hidden = true
    preview.removeAttribute('src')
    if (!file || message) return
    const reader = new FileReader()
    reader.addEventListener('load', () => {
      if (upload.files[0] !== file) return
      preview.src = reader.result
      preview.hidden = false
    })
    reader.readAsDataURL(file)
  })
}

document.querySelectorAll('[data-register]').forEach((form) => {
  const steps = [...form.querySelectorAll('[data-step]')]
  const positions = [...form.querySelectorAll('.form-progress li')]
  const previous = form.querySelector('[data-back]')
  const next = form.querySelector('[data-next]')
  const submit = form.querySelector('[type=submit]')
  const rail = form.querySelector('[data-form-rail]')
  const final = steps.length - 1
  let current = 0

  function selectStep(index, focus, animate) {
    const direction = index >= current ? 'next' : 'prev'
    current = index
    if (rail) rail.style.transform = `scaleX(${((index + 1) / Math.max(1, steps.length)).toFixed(3)})`
    steps.forEach((step, stepIndex) => {
      if (stepIndex === index) {
        if (animate) step.dataset.slide = direction
        else delete step.dataset.slide
        step.hidden = false
      } else {
        step.hidden = true
        delete step.dataset.slide
      }
    })
    if (tactlinkStep && form.contains(tactlinkStep)) {
      if (steps[index] === tactlinkStep && !tactlinkPlayer.hasAttribute('src')) playTactlinkGuide()
      if (tactlinkStep.hidden) tactlinkPlayer.removeAttribute('src')
    }
    positions.forEach((item, stepIndex) => {
      if (stepIndex === index) item.setAttribute('aria-current', 'step')
      else item.removeAttribute('aria-current')
    })
    previous.hidden = index === 0
    next.hidden = index === final
    submit.hidden = index !== final
    if (index === final) {
      for (const item of form.querySelectorAll('[data-value]')) {
        const control = form.elements.namedItem(item.dataset.value)
        if (control?.tagName === 'SELECT') {
          const selected = control.options[control.selectedIndex]
          item.textContent = selected?.value ? selected.textContent : ''
        } else {
          item.textContent = control?.value ?? ''
        }
      }
      form.querySelector('[data-summary]').hidden = false
    }
    if (focus) {
      const heading = steps[index].querySelector('legend')
      heading.tabIndex = -1
      heading.focus()
    }
  }

  function proceed() {
    const password = form.elements.namedItem('password')
    const confirmation = form.elements.namedItem('confirmPassword')
    if (confirmation)
      confirmation.setCustomValidity(
        password.value === confirmation.value
          ? ''
          : document.documentElement.lang === 'en'
            ? 'Please enter the same password.'
            : 'Ulangi password yang sama.',
      )
    for (const input of steps[current].querySelectorAll('input, select'))
      if (!input.reportValidity()) return
    selectStep(current + 1, true, true)
  }

  selectStep(0, false, false)
  next.addEventListener('click', proceed)
  previous.addEventListener('click', () => selectStep(current - 1, true, true))
  form.elements
    .namedItem('confirmPassword')
    ?.addEventListener('input', (event) => event.target.setCustomValidity(''))
  form
    .querySelectorAll('[data-change]')
    .forEach((button) =>
      button.addEventListener('click', () => selectStep(Number(button.dataset.change), true, true)),
    )
  form.addEventListener('submit', (event) => {
    if (current === final) return
    event.preventDefault()
    proceed()
  })
})
