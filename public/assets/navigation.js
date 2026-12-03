const departureKey = 'kadin-navigation'
const skeletonDelay = 350

function pageKey(url) {
  return url.pathname.replace(/\/+$/, '') + url.search
}

function skeletonLayout({ pathname: path, hash }) {
  if (path === '/') return hash === '#berita' ? 'news-section' : 'home'
  if (/^\/berita\/?$/i.test(path)) return 'news'
  if (/^\/berita\//i.test(path)) return 'article'
  if (/^\/(daftar|cek-pengajuan|akun|admin\/masuk)\/?$/i.test(path)) return 'form'
  return null
}

function readDeparture() {
  try {
    const value = sessionStorage.getItem(departureKey)
    sessionStorage.removeItem(departureKey)
    return JSON.parse(value)
  } catch {
    return null
  }
}

export function setupNavigation(scrollTo) {
  history.scrollRestoration = 'manual'
  const navigationType = performance.getEntriesByType('navigation')[0]?.type
  const current = new URL(location.href)
  const arrival = readDeparture()
  const referrer = document.referrer && new URL(document.referrer)
  const skeletonTemplate = document.querySelector('#page-skeleton')
  let destination = null
  let loadingTimer
  let skeleton

  if (navigationType === 'reload') {
    history.replaceState({ ...history.state, kadinScroll: 0 }, '', current.pathname + current.search)
    scrollTo(0)
  } else if (navigationType === 'back_forward') {
    restorePosition(history.state?.kadinScroll)
  } else if (navigationType === 'navigate' && arrival?.to === pageKey(current) &&
    referrer?.origin === current.origin && arrival.from === pageKey(referrer)) {
    history.replaceState({ ...history.state, kadinFrom: arrival.from }, '')
  }

  function savePosition() {
    history.replaceState({ ...history.state, kadinScroll: window.scrollY }, '')
  }

  function restorePosition(position) {
    if (Number.isFinite(position)) scrollTo(position)
  }

  function restoreAfterNavigation(position) {
    if (Number.isFinite(position)) requestAnimationFrame(() => restorePosition(position))
  }

  function clearSkeleton() {
    clearTimeout(loadingTimer)
    skeleton?.remove()
    skeleton = null
  }

  function queueSkeleton(target) {
    const layout = skeletonLayout(target)
    if (!layout || !skeletonTemplate) return
    loadingTimer = setTimeout(() => {
      skeleton = skeletonTemplate.content.firstElementChild.cloneNode(true)
      skeleton.dataset.layout = layout
      document.body.append(skeleton)
    }, skeletonDelay)
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const link = event.target.closest('a[href]')
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return
    const target = new URL(link.href)
    if (target.origin !== current.origin) return

    clearSkeleton()
    destination = null
    savePosition()
    if (pageKey(target) === pageKey(current) && target.hash) return

    if (link.hasAttribute('data-page-back') && history.state?.kadinFrom === pageKey(target) && history.length > 1) {
      event.preventDefault()
      queueSkeleton(target)
      history.back()
    } else {
      destination = target
      queueSkeleton(target)
    }
  })

  window.addEventListener('pagehide', () => {
    savePosition()
    clearSkeleton()
    if (!destination) return
    try {
      sessionStorage.setItem(departureKey, JSON.stringify({ from: pageKey(current), to: pageKey(destination) }))
    } catch {}
    destination = null
  })
  window.addEventListener('pageshow', (event) => {
    if (event.persisted || navigationType === 'back_forward') restoreAfterNavigation(history.state?.kadinScroll)
    else if (navigationType === 'reload' && location.hash === '') scrollTo(0)
  })
  window.addEventListener('popstate', (event) => restoreAfterNavigation(event.state?.kadinScroll))
  window.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return
    destination = null
    clearSkeleton()
  })

  const slowImages = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      slowImages.unobserve(target)
      if (target.complete) continue
      const timer = setTimeout(() => {
        if (!target.complete) target.setAttribute('data-skeleton-image', '')
      }, skeletonDelay)
      const finish = () => {
        clearTimeout(timer)
        target.removeAttribute('data-skeleton-image')
      }
      target.addEventListener('load', finish, { once: true })
      target.addEventListener('error', finish, { once: true })
    }
  })
  document.querySelectorAll('.triptych-bay img, [data-article-cover], .portal-fallback-photo').forEach((image) => slowImages.observe(image))
}
