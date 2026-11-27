import { apiRequest } from '../services/api.js'

export class MindClutterRepository {
  async listBoards() {
    try {
      const { boards } = await apiRequest('/api/boards.php')
      await writeBoardsCache(boards)
      return boards
    } catch (error) {
      if (error.status && error.status < 500) throw error
      const cached = await readBoardsCache()
      if (cached) return cached
      throw error
    }
  }

  async createBoard(name) {
    const { board } = await apiRequest('/api/boards.php', {
      method: 'POST',
      body: JSON.stringify({ name }),
    })
    const boards = await readBoardsCache() || []
    await writeBoardsCache([board, ...boards.filter((item) => item.id !== board.id)])
    return board
  }

  async list({ boardId, includeArchived = false } = {}) {
    await flushPending()
    try {
      const query = new URLSearchParams()
      if (boardId) query.set('boardId', boardId)
      if (!includeArchived) query.set('includeArchived', '0')
      const { mindClutters } = await apiRequest(`/api/mind-clutters.php${query.size ? `?${query}` : ''}`)
      const rows = mindClutters.map(fromRow)
      const cached = await readCache() || []
      const boards = await readBoardsCache()
      const legacyBoardId = cachedDefaultBoardId(boards)
      const otherBoardRows = cached
        .map((item) => ({ ...item, boardId: item.boardId || legacyBoardId }))
        .filter((item) => item.boardId !== boardId && !rows.some((row) => row.id === item.id))
      await writeCache([...rows, ...otherBoardRows])
      return rows
    } catch (error) {
      if (error.status && error.status < 500) throw error
      const cached = await readCache()
      if (cached) {
        const boards = await readBoardsCache()
        const legacyBoardId = cachedDefaultBoardId(boards)
        const rows = cached.map((mindClutter) => ({
          ...mindClutter,
          boardId: mindClutter.boardId || legacyBoardId,
        }))
        return rows.filter((mindClutter) => (!boardId || mindClutter.boardId === boardId) && (includeArchived || !mindClutter.archived))
      }
      throw error
    }
  }

  async save(mindClutter) {
    const boardId = mindClutter.boardId || cachedDefaultBoardId(await readBoardsCache())
    const withBoard = { ...mindClutter, boardId }
    try {
      const { mindClutter: row } = await apiRequest('/api/mind-clutters.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'save', mindClutter: toRow(withBoard) }),
      })
      const saved = fromRow(row)
      await updateCache(saved)
      return saved
    } catch (error) {
      if (error.status && error.status < 500) throw error
      await enqueue({ type: 'save', updatedAt: withBoard.updatedAt, mindClutter: withBoard })
      await updateCache(withBoard)
      return withBoard
    }
  }

  async delete(id) {
    try {
      await apiRequest('/api/mind-clutters.php', {
        method: 'POST',
        body: JSON.stringify({ action: 'delete', id }),
      })
      await removeFromCache(id)
    } catch (error) {
      if (error.status && error.status < 500) throw error
      await enqueue({ type: 'delete', id, updatedAt: new Date().toISOString() })
      await removeFromCache(id)
    }
  }
}

const cacheKey = 'unclut-data-private'
const queueKey = 'unclut-pending-private'
const boardsCacheKey = 'unclut-boards-private'
const defaultBoardId = '347e085a-304a-4055-ab8f-38f17d26754e'

function cachedDefaultBoardId(boards) {
  return boards?.find((board) => board.id === defaultBoardId)?.id || boards?.[0]?.id
}

async function readCache() {
  try { return await decrypt(localStorage.getItem(cacheKey)) } catch { localStorage.removeItem(cacheKey); return null }
}

async function writeCache(mindClutters) {
  try { localStorage.setItem(cacheKey, await encrypt(mindClutters)) } catch { /* Offline cache is optional when Web Crypto is unavailable. */ }
}

async function readBoardsCache() {
  try { return await decrypt(localStorage.getItem(boardsCacheKey)) } catch { localStorage.removeItem(boardsCacheKey); return null }
}

async function writeBoardsCache(boards) {
  try { localStorage.setItem(boardsCacheKey, await encrypt(boards)) } catch { /* Offline board cache is optional when Web Crypto is unavailable. */ }
}

async function updateCache(mindClutter) {
  const cached = await readCache() || []
  await writeCache([mindClutter, ...cached.filter((item) => item.id !== mindClutter.id)])
}

async function removeFromCache(id) {
  await writeCache((await readCache() || []).filter((item) => item.id !== id))
}

async function enqueue(operation) {
  const pending = await readQueue()
  await writeQueue([...pending.filter((item) => item.id !== operation.mindClutter?.id && item.id !== operation.id), operation])
}

async function flushPending() {
  const pending = await readQueue()
  if (!pending.length) return
  try {
    for (const operation of pending) {
      const id = operation.mindClutter?.id || operation.id
      const { mindClutter: remote } = await apiRequest(`/api/mind-clutters.php?id=${encodeURIComponent(id)}`)
      if (remote && operation.updatedAt && Date.parse(remote.updated_at) > Date.parse(operation.updatedAt)) continue
      await apiRequest('/api/mind-clutters.php', {
        method: 'POST',
        body: JSON.stringify(operation.type === 'delete'
          ? { action: 'delete', id: operation.id }
          : { action: 'save', mindClutter: toRow({
            ...operation.mindClutter,
            boardId: operation.mindClutter.boardId || cachedDefaultBoardId(await readBoardsCache()),
          }) }),
      })
    }
  } catch {
    return
  }
  localStorage.removeItem(queueKey)
}

const cryptoDb = new Promise((resolve, reject) => {
  const request = indexedDB.open('unclut-secure-storage', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('keys')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})

async function encryptionKey() {
  const database = await cryptoDb
  const existing = await idbRequest(database.transaction('keys', 'readonly').objectStore('keys').get('device'))
  if (existing) return existing
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  await idbRequest(database.transaction('keys', 'readwrite').objectStore('keys').put(key, 'device'))
  return key
}

async function encrypt(value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encoded = new TextEncoder().encode(JSON.stringify(value))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await encryptionKey(), encoded)
  return `${toBase64(iv)}.${toBase64(new Uint8Array(encrypted))}`
}

async function decrypt(value) {
  if (!value) return null
  const [ivText, encryptedText] = value.split('.')
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(ivText) }, await encryptionKey(), fromBase64(encryptedText))
  return JSON.parse(new TextDecoder().decode(decrypted))
}

async function readQueue() {
  try { return await decrypt(localStorage.getItem(queueKey)) || [] } catch { localStorage.removeItem(queueKey); return [] }
}

async function writeQueue(pending) {
  localStorage.setItem(queueKey, await encrypt(pending))
}

function idbRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function toBase64(bytes) {
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
}

function fromBase64(value) {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

function toRow(mindClutter) {
  return {
    id: mindClutter.id,
    board_id: mindClutter.boardId,
    title: mindClutter.title,
    content: mindClutter.content,
    original_content: mindClutter.originalContent,
    created_at: mindClutter.createdAt,
    updated_at: mindClutter.updatedAt,
    weight: mindClutter.weight,
    status: mindClutter.status,
    status_before_archive: mindClutter.statusBeforeArchive,
    category_id: mindClutter.categoryId,
    archived: mindClutter.archived,
    actions: mindClutter.actions || [],
    links: mindClutter.links || [],
    notes: mindClutter.notes || [],
    map_position: mindClutter.mapPosition || null,
  }
}

function fromRow(row) {
  return {
    id: row.id,
    boardId: row.board_id,
    title: row.title,
    content: row.content,
    originalContent: row.original_content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    weight: row.weight,
    status: row.status,
    statusBeforeArchive: row.status_before_archive || null,
    categoryId: row.category_id,
    archived: row.archived,
    actions: row.actions || [],
    links: row.links || [],
    notes: row.notes || [],
    mapPosition: row.map_position || undefined,
  }
}
