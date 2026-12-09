export const crmOrigin = 'https://crm.shayyangarments.com'
export const storeOrigin = 'https://shayyangarments.com'

export function isCrmHost(hostname) {
  return hostname === 'crm.shayyangarments.com'
}

export function getLegacyCrmRedirect(location, enabled) {
  if (!enabled || !['shayyangarments.com', 'www.shayyangarments.com'].includes(location.hostname)) return null
  return location.hash === '#admin' ? `${crmOrigin}/#admin` : null
}
