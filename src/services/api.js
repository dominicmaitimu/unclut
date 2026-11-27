export async function apiRequest(path, options = {}) {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')

  let response
  try {
    response = await fetch(path, { ...options, headers, credentials: 'same-origin' })
  } catch {
    throw new Error('Kan de lokale API niet bereiken. Controleer of de PHP-server en MySQL draaien.')
  }

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new Error(`De server gaf een ongeldig antwoord (HTTP ${response.status}).`)
  }

  if (!response.ok) {
    const error = new Error(payload.error || `Verzoek mislukt (HTTP ${response.status}).`)
    error.status = response.status
    throw error
  }
  return payload
}
