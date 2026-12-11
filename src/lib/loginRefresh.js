const marker = '_loginRefresh'
let refreshing = false

export function refreshAfterLogin() {
  if (refreshing) return
  const url = new URL(window.location.href)
  if (url.searchParams.has(marker)) return
  refreshing = true
  url.searchParams.set(marker, crypto.randomUUID())
  window.location.replace(url.href)
}

export function clearLoginRefreshMarker() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has(marker)) return
  url.searchParams.delete(marker)
  window.history.replaceState(window.history.state, '', url.href)
}
