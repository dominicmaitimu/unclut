const mapWidth = 1200
const mapHeight = 720
const childGridStepX = 200
const childGridStepY = 140
const groupGap = 100

export function mindMapTemplate({ mindClutters, focusedId, camera }) {
  const positions = rootPositions(mindClutters)
  const roots = mindClutters.map((mindClutter, index) => ({ mindClutter, position: positions.get(mindClutter.id), index }))
  const children = roots.flatMap(({ mindClutter, position }) => childLayout(mindClutter, position))
  const viewBox = `${camera.x} ${camera.y} ${mapWidth / camera.zoom} ${mapHeight / camera.zoom}`

  return `<section class="mindmap-shell" aria-label="Visuele kaart van clutters">
    <svg id="mindmap-svg" class="mindmap-canvas" viewBox="${viewBox}" role="application" aria-label="Sleep om te verplaatsen. Gebruik de knoppen om te zoomen.">
      <defs>
        <filter id="node-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="9" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <pattern id="mindmap-grid" width="32" height="32" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" class="map-grid-dot" /></pattern>
      </defs>
      <rect class="map-background" x="-1000" y="-1000" width="3200" height="2720" fill="url(#mindmap-grid)" />
      <g class="map-connections">
        ${roots.flatMap(({ mindClutter, position }) => childEdges(mindClutter, position)).join('')}
      </g>
      <g class="map-relations">
        ${relationEdges(mindClutters, positions)}
      </g>
      <g class="map-nodes">
        ${children.map(childNodeTemplate).join('')}
        ${roots.map((root) => rootNodeTemplate({ ...root, isFocused: root.mindClutter.id === focusedId })).join('')}
      </g>
    </svg>
    <div class="map-tools" aria-label="Mindmapbediening">
      <button type="button" data-command="zoom-in" aria-label="Inzoomen">+</button>
      <button type="button" data-command="zoom-out" aria-label="Uitzoomen">−</button>
      <button type="button" data-command="reset-map">Alles tonen</button>
      <button type="button" data-command="grid-layout">Ordenen</button>
    </div>
    ${focusedId ? '' : '<p class="map-prompt">Klik op een clutter voor details of op een ontwikkeling om die te bewerken.</p>'}
  </section>`
}

export function mapNodePosition(mindClutters, id) {
  return rootPositions(mindClutters).get(id)
}

export function mapBounds(mindClutters) {
  const positions = rootPositions(mindClutters)
  const points = mindClutters.flatMap((mindClutter) => {
    const position = positions.get(mindClutter.id)
    return [
      rootBounds(mindClutter, position),
      ...childLayout(mindClutter, position).map((child) => ({
        minX: child.x - child.width / 2 - 32,
        maxX: child.x + (child.items.length ? child.listWidth : child.width / 2) + 32,
        minY: child.y - child.height / 2 - 32,
        maxY: child.y + child.listContentBottom + 32,
      })),
    ]
  })
  if (!points.length) return { minX: 0, minY: 0, maxX: mapWidth, maxY: mapHeight }
  return {
    minX: Math.min(...points.map((point) => point.minX)),
    minY: Math.min(...points.map((point) => point.minY)),
    maxX: Math.max(...points.map((point) => point.maxX)),
    maxY: Math.max(...points.map((point) => point.maxY)),
  }
}

export function rootDimensions(mindClutter) {
  const radius = 63 + Math.min(mindClutter.weight || 3, 5) * 4
  const title = fitTitle(mindClutter.title, 16, 3)
  const height = Math.max(radius * 1.45, title.lines.length * 19 + 60)
  const width = Math.max(radius * 2.35, title.maxLineLength * 9 + 48)
  return { width, height, titleLines: title.lines }
}

function rootBounds(mindClutter, position) {
  const { width, height } = rootDimensions(mindClutter)
  return {
    minX: position.x - width / 2 - 9,
    maxX: position.x + width / 2 + 9,
    minY: position.y - height / 2 - 9,
    maxY: position.y + height / 2 + 9,
  }
}

export function gridPositions(mindClutters) {
  if (!mindClutters.length) return new Map()

  const columns = Math.ceil(Math.sqrt(mindClutters.length))
  const rows = Math.ceil(mindClutters.length / columns)
  const groups = mindClutters.map((mindClutter) => groupBounds(mindClutter))
  const columnWidths = Array.from({ length: columns }, (_, column) =>
    Math.max(...groups.filter((_, index) => index % columns === column).map((bounds) => bounds.width)))
  const rowHeights = Array.from({ length: rows }, (_, row) =>
    Math.max(...groups.slice(row * columns, (row + 1) * columns).map((bounds) => bounds.height)))
  const totalWidth = columnWidths.reduce((sum, width) => sum + width, 0) + groupGap * (columns - 1)
  const totalHeight = rowHeights.reduce((sum, height) => sum + height, 0) + groupGap * (rows - 1)
  const columnOffsets = columnWidths.map((_, column) =>
    columnWidths.slice(0, column).reduce((sum, width) => sum + width + groupGap, 0))
  const rowOffsets = rowHeights.map((_, row) =>
    rowHeights.slice(0, row).reduce((sum, height) => sum + height + groupGap, 0))

  return new Map(mindClutters.map((mindClutter, index) => {
    const column = index % columns
    const row = Math.floor(index / columns)
    const bounds = groups[index]
    const cellX = 600 - totalWidth / 2 + columnOffsets[column]
    const cellY = 360 - totalHeight / 2 + rowOffsets[row]
    return [mindClutter.id, {
      x: cellX + (columnWidths[column] - bounds.width) / 2 - bounds.minX,
      y: cellY + (rowHeights[row] - bounds.height) / 2 - bounds.minY,
    }]
  }))
}

function groupBounds(mindClutter) {
  const root = rootDimensions(mindClutter)
  const rootHalfWidth = root.width / 2 + 9
  const rootHalfHeight = root.height / 2 + 9
  const children = childLayout(mindClutter, { x: 0, y: 0 })
  const minX = Math.min(-rootHalfWidth, ...children.map((child) => child.x - child.width / 2 - 32))
  const maxX = Math.max(rootHalfWidth, ...children.map((child) => child.x + (child.items.length ? child.listWidth : child.width / 2) + 32))
  const minY = Math.min(-rootHalfHeight, ...children.map((child) => child.y - child.height / 2 - 32))
  const maxY = Math.max(rootHalfHeight, ...children.map((child) => child.y + child.listContentBottom + 32))
  return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
}

function rootPositions(mindClutters) {
  const positions = new Map()
  mindClutters.forEach((mindClutter, index) => {
    const angle = (Math.PI * 2 * index) / Math.max(mindClutters.length, 1) - Math.PI / 2
    positions.set(mindClutter.id, mindClutter.mapPosition || { x: 600 + Math.cos(angle) * 270, y: 350 + Math.sin(angle) * 190 })
  })
  return positions
}

export function childLayout(mindClutter, position) {
  const children = [
    ...(mindClutter.actions || []).map((action) => ({ id: action.id, actionId: action.id, text: action.text, state: action.state, kind: action.state === 'possible' ? 'mogelijke stap' : 'ontwikkeling', items: action.items || [] })),
    ...(mindClutter.notes || []).map((note, index) => ({ id: note.id || `note-${index}`, text: typeof note === 'string' ? note : note.text || note.content || '', kind: 'notitie' })),
    ...(mindClutter.links || []).filter((link) => typeof link !== 'object' || !link.targetId).map((link, index) => ({ id: link.id || `link-${index}`, text: typeof link === 'string' ? link : link.label || link.title || link.url || '', kind: 'relatie' })),
  ].filter((child) => child.text)
  const preparedChildren = children.map((child) => {
    const title = fitTitle(child.text, 12, 3)
    const items = (child.items || []).filter((item) => item.text).map((item) => ({
      ...item,
      lines: wrapText(item.text, 32),
    }))
    const height = Math.max(76, title.lines.length * 16 + 28)
    const width = Math.max(130, title.maxLineLength * 7 + 32)
    const listStart = height / 2 + 24
    const listContentBottom = items.reduce((bottom, item) => bottom + Math.max(24, item.lines.length * 16 + 8), listStart)
    return { ...child, titleLines: title.lines, items, width, height, listStart, listContentBottom }
  })
  const deepestAction = Math.max(0, ...preparedChildren.map((child) => child.items.length))
  const stepX = Math.max(childGridStepX, ...preparedChildren.map((child) => child.width + 70)) + (deepestAction ? 220 : 0)
  const rootHalfHeight = rootDimensions(mindClutter).height / 2 + 9
  const stepY = deepestAction
    ? Math.max(childGridStepY, ...preparedChildren.map((child) => child.listContentBottom + rootHalfHeight + 24))
    : Math.max(childGridStepY, ...preparedChildren.map((child) => rootHalfHeight + child.height / 2 + 24))
  const positions = childPositions(children.length)
  return preparedChildren.map((child, index) => {
    const { items } = child
    const { width } = child
    const listRowHeights = items.map((item) => Math.max(24, item.lines.length * 16 + 8))
    const listItemOffsets = []
    let listBottom = child.listStart
    for (const rowHeight of listRowHeights) {
      listItemOffsets.push(listBottom)
      listBottom += rowHeight
    }
    return {
      ...child,
      items,
      width,
      height: child.height,
      listStart: child.listStart,
      listBottom: items.length ? listItemOffsets.at(-1) + 8 : child.height / 2,
      listContentBottom: items.length ? child.listContentBottom : child.height / 2,
      listItemOffsets,
      listWidth: items.length ? 280 : width / 2,
      id: `${mindClutter.id}:${child.id}`,
      parentId: mindClutter.id,
      x: position.x + positions[index].x * stepX,
      y: position.y + positions[index].y * stepY,
    }
  })
}

function childPositions(count) {
  const positions = []
  for (let ring = 1; positions.length < count; ring += 1) {
    const slots = []
    for (let x = -ring; x <= ring; x += 1) slots.push({ x, y: -ring })
    for (let y = -ring + 1; y <= ring; y += 1) slots.push({ x: ring, y })
    for (let x = ring - 1; x >= -ring; x -= 1) slots.push({ x, y: ring })
    for (let y = ring - 1; y > -ring; y -= 1) slots.push({ x: -ring, y })
    slots.sort((first, second) => {
      const firstAngle = (Math.atan2(first.y, first.x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)
      const secondAngle = (Math.atan2(second.y, second.x) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2)
      return firstAngle - secondAngle
    })
    if (ring % 2 === 0) slots.push(slots.shift())

    const remaining = count - positions.length
    const take = Math.min(remaining, slots.length)
    for (let index = 0; index < take; index += 1) {
      positions.push(slots[Math.floor(index * slots.length / take)])
    }
  }
  return positions
}

function childEdges(mindClutter, position) {
  const children = childLayout(mindClutter, position)
  const byId = new Map(children.map((child) => [child.id, child]))
  return children.map((child) => {
    const parent = byId.get(child.parentId)
    const root = rootDimensions(mindClutter)
    return `<path class="map-branch" data-child-id="${escapeXml(child.id)}" d="${childConnectionPath(parent || position, child, mindClutter.weight, children, root.height, root.width)}" />`
  }).join('')
}

function relationEdges(mindClutters, positions) {
  const byId = new Map(mindClutters.map((mindClutter) => [mindClutter.id, mindClutter]))
  const children = mindClutters.flatMap((mindClutter) => childLayout(mindClutter, positions.get(mindClutter.id)))
  const relations = []
  const renderedClutterRelations = new Set()
  for (const mindClutter of mindClutters) {
    for (const link of mindClutter.links || []) {
      if (link?.kind === 'development') {
        const source = children.find((child) => child.parentId === link.sourceOwnerId && child.actionId === link.sourceId)
        const target = link.targetType === 'development'
          ? children.find((child) => child.parentId === link.targetOwnerId && child.actionId === link.targetId)
          : link.targetType === 'clutter' ? positions.get(link.targetId) : null
        if (!source || !target) continue
        const relationType = link.targetType === 'development' ? 'developments' : 'mixed'
        relations.push({
          key: `development:${link.id}`,
          id: link.id,
          type: relationType,
          start: source,
          end: target,
        })
        continue
      }
      const targetId = typeof link === 'object' ? link.targetId : null
      const target = byId.get(targetId)
      if (!target) continue
      const pair = [mindClutter.id, targetId].sort()
      const key = `clutters:${pair.join(':')}`
      if (renderedClutterRelations.has(key)) continue
      renderedClutterRelations.add(key)
      relations.push({
        key,
        id: `${mindClutter.id}:${targetId}`,
        type: 'clutters',
        start: positions.get(pair[0]),
        end: positions.get(pair[1]),
      })
    }
  }
  const paletteSize = 10
  const colorIndexes = new Map(
    relations.map((relation) => relation.key).sort().map((key, index) => [key, (index % paletteSize) + 1]),
  )
  return relations.map((relation) => {
    const colorClass = `map-relation-color-${colorIndexes.get(relation.key)}`
    const relationClass = `map-relation map-relation--${relation.type} ${colorClass}`
    const relationId = escapeXml(relation.id)
    if (relation.type === 'mixed') {
      const [firstPath, secondPath] = parallelConnectionPaths(relation.start, relation.end, 3)
      return `<g class="${relationClass}" data-relation-id="${relationId}"><path d="${firstPath}" /><path d="${secondPath}" /></g>`
    }
    return `<path class="${relationClass}" data-relation-id="${relationId}" d="${connectionPathData(relation.start, relation.end)}" />`
  }).join('')
}

function parallelConnectionPaths(start, end, offset) {
  const deltaX = end.x - start.x
  const deltaY = end.y - start.y
  const length = Math.hypot(deltaX, deltaY) || 1
  const normal = { x: -deltaY / length, y: deltaX / length }
  const middleX = (start.x + end.x) / 2
  return [-offset, offset].map((distance) => {
    const shift = { x: normal.x * distance, y: normal.y * distance }
    return `M ${start.x + shift.x} ${start.y + shift.y} C ${middleX + shift.x} ${start.y + shift.y}, ${middleX + shift.x} ${end.y + shift.y}, ${end.x + shift.x} ${end.y + shift.y}`
  })
}

export function childConnectionPath(position, child, weight = 3, siblings = [], rootHeight, rootWidth) {
  const radius = 63 + Math.min(weight || 3, 5) * 4
  const radiusX = (rootWidth || radius * 2.35) / 2
  const radiusY = (rootHeight || radius * 1.45) / 2
  const deltaX = child.x - position.x
  const deltaY = child.y - position.y
  const scale = 1 / Math.sqrt((deltaX / radiusX) ** 2 + (deltaY / radiusY) ** 2)
  const start = { x: position.x + deltaX * scale, y: position.y + deltaY * scale }
  const end = child.items.length && deltaY < 0
    ? childListBranchAvoidancePoint(position, child)
    : child
  const blockers = siblings.filter((sibling) => sibling.id !== child.id).map(childBounds)
  const directPath = connectionPathData(start, end)
  if (!pathIntersectsBounds(directPath, blockers)) return directPath

  const route = routeAroundSiblings(start, end, nearbyBlockers(directPath, blockers))
  return `M ${route.map((point) => `${point.x} ${point.y}`).join(' L ')}`
}

function childListBranchAvoidancePoint(parent, child) {
  const radiusX = child.width / 2
  const radiusY = child.height / 2
  const angle = Math.atan2((parent.y - child.y) / radiusY, (parent.x - child.x) / radiusX) + Math.PI / 9
  return {
    x: child.x + radiusX * Math.cos(angle),
    y: child.y + radiusY * Math.sin(angle),
  }
}

function childBounds(child) {
  return {
    left: child.x - child.width / 2 - 8,
    right: child.x + (child.items.length ? child.listWidth : child.width / 2) + 8,
    top: child.y - child.height / 2 - 8,
    bottom: child.y + child.listContentBottom + 8,
  }
}

function routeAroundSiblings(start, end, blockers) {
  const clearance = 16
  const points = [start, end]
  for (const bounds of blockers) {
    const corners = [
      { x: bounds.left - clearance, y: bounds.top - clearance },
      { x: bounds.right + clearance, y: bounds.top - clearance },
      { x: bounds.right + clearance, y: bounds.bottom + clearance },
      { x: bounds.left - clearance, y: bounds.bottom + clearance },
    ]
    points.push(...corners.filter((point) => !blockers.some((bound) => containsPoint(bound, point))))
  }

  const distances = points.map((_, index) => index === 0 ? 0 : Infinity)
  const previous = points.map(() => -1)
  const visited = points.map(() => false)
  for (let iteration = 0; iteration < points.length; iteration += 1) {
    let current = -1
    for (let index = 0; index < points.length; index += 1) {
      if (!visited[index] && (current === -1 || distances[index] < distances[current])) current = index
    }
    if (current === -1 || distances[current] === Infinity) break
    if (current === 1) break
    visited[current] = true

    for (let next = 0; next < points.length; next += 1) {
      if (visited[next] || next === current) continue
      if (blockers.some((bounds) => segmentIntersectsBounds(points[current], points[next], bounds))) continue
      const distance = distances[current] + Math.hypot(points[next].x - points[current].x, points[next].y - points[current].y)
      if (distance < distances[next]) {
        distances[next] = distance
        previous[next] = current
      }
    }
  }

  if (distances[1] === Infinity) throw new Error('Unable to route mindmap connection around sibling nodes')
  const route = []
  for (let index = 1; index !== -1; index = previous[index]) route.unshift(points[index])
  return route
}

function nearbyBlockers(path, blockers) {
  const coordinates = path.match(/^M ([\d.e+-]+) ([\d.e+-]+) C ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+)$/).slice(1).map(Number)
  const points = [0, 2, 4, 6].map((index) => ({ x: coordinates[index], y: coordinates[index + 1] }))
  const margin = 200
  const bounds = {
    left: Math.min(...points.map((point) => point.x)) - margin,
    right: Math.max(...points.map((point) => point.x)) + margin,
    top: Math.min(...points.map((point) => point.y)) - margin,
    bottom: Math.max(...points.map((point) => point.y)) + margin,
  }
  return blockers.filter((blocker) =>
    blocker.right >= bounds.left && blocker.left <= bounds.right &&
    blocker.bottom >= bounds.top && blocker.top <= bounds.bottom)
}

function pathIntersectsBounds(path, bounds) {
  if (!bounds.length) return false
  const [, startX, startY, firstX, firstY, secondX, secondY, endX, endY] =
    path.match(/^M ([\d.e+-]+) ([\d.e+-]+) C ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+)$/).map(Number)

  for (let step = 1; step < 100; step += 1) {
    const t = step / 100
    const inverse = 1 - t
    const x = inverse ** 3 * startX + 3 * inverse ** 2 * t * firstX + 3 * inverse * t ** 2 * secondX + t ** 3 * endX
    const y = inverse ** 3 * startY + 3 * inverse ** 2 * t * firstY + 3 * inverse * t ** 2 * secondY + t ** 3 * endY
    if (bounds.some((bound) => x > bound.left && x < bound.right && y > bound.top && y < bound.bottom)) return true
  }
  return false
}

function containsPoint(bounds, point) {
  return point.x >= bounds.left && point.x <= bounds.right && point.y >= bounds.top && point.y <= bounds.bottom
}

function segmentIntersectsBounds(start, end, bounds) {
  let minimum = 0
  let maximum = 1
  for (const axis of ['x', 'y']) {
    const delta = end[axis] - start[axis]
    const lower = axis === 'x' ? bounds.left : bounds.top
    const upper = axis === 'x' ? bounds.right : bounds.bottom
    if (delta === 0) {
      if (start[axis] <= lower || start[axis] >= upper) return false
      continue
    }
    const first = (lower - start[axis]) / delta
    const second = (upper - start[axis]) / delta
    minimum = Math.max(minimum, Math.min(first, second))
    maximum = Math.min(maximum, Math.max(first, second))
    if (minimum >= maximum) return false
  }
  return maximum > 0 && minimum < 1
}

function rootNodeTemplate({ mindClutter, position, index, isFocused }) {
  const developmentCount = mindClutter.actions?.length || 0
  const { width, height, titleLines } = rootDimensions(mindClutter)
  return `<g class="map-root map-weight-${Math.min(5, Math.max(1, Number(mindClutter.weight) || 3))} phase-${mindClutter.status} ${isFocused ? 'is-focused' : ''}" data-command="focus-node" data-id="${mindClutter.id}" data-map-node-id="${mindClutter.id}" data-map-x="${position.x}" data-map-y="${position.y}" transform="translate(${position.x} ${position.y})" role="button" tabindex="0" aria-label="Focus op ${escapeXml(mindClutter.title)}">
    <rect class="root-halo" x="${-width / 2 - 9}" y="${-height / 2 - 9}" width="${width + 18}" height="${height + 18}" rx="${(height + 18) / 2}" />
    <rect class="root-node" x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" rx="${height / 2}" filter="url(#node-glow)" />
    <text class="root-label" text-anchor="middle" y="-12">${centeredSvgLines(titleLines, 19)}</text>
    <text class="root-meta" text-anchor="middle" y="${height / 2 - 17}">${statusLabel(mindClutter.status)}</text>
  </g>`
}

function childNodeTemplate(child) {
  const listStart = child.listStart
  const listEnd = child.listBottom
  const listConnector = child.items.length
    ? `<path class="child-list-branch" d="M 0 ${child.height / 2} V ${child.height / 2 + 12} Q 0 ${listStart} 14 ${listStart} H 44 M 44 ${listStart} V ${listEnd} ${child.items.map((item, index) => `M 44 ${child.listItemOffsets[index] + 8} H 48`).join(' ')}" />`
    : ''
  const itemLines = child.items.map((item, index) => {
    const y = child.listItemOffsets[index] + 8
    const lines = item.lines.map((line, lineIndex) => `<tspan x="68" dy="${lineIndex ? 16 : 0}">${escapeXml(line)}</tspan>`).join('')
    return `<text class="child-item-label" y="${y}" text-anchor="start"><tspan x="52">• </tspan>${lines}</text>`
  }).join('')
  const title = centeredSvgLines(child.titleLines, 16)
  return `<g class="map-child ${child.state === 'done' ? 'is-done' : ''} ${child.items.length ? 'has-items' : ''}" ${child.actionId ? `data-command="edit-development" data-action-id="${escapeXml(child.actionId)}"` : ''} data-child-id="${escapeXml(child.id)}" transform="translate(${child.x} ${child.y})" ${child.actionId ? 'role="button" tabindex="0" aria-label="Bewerk ontwikkeling: ${escapeXml(child.text)}"' : ''}><rect x="${-child.width / 2}" y="${-child.height / 2}" width="${child.width}" height="${child.height}" rx="${child.height / 2}"/><text class="child-title" text-anchor="middle" dominant-baseline="middle">${title}</text>${listConnector}${itemLines}</g>`
}

function wrapText(text, maxLength) {
  const words = String(text).trim().split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const word of words) {
    if (word.length > maxLength) {
      if (line) lines.push(line)
      line = ''
      for (let offset = 0; offset < word.length; offset += maxLength) {
        const part = word.slice(offset, offset + maxLength)
        if (part.length === maxLength) lines.push(part)
        else line = part
      }
      continue
    }
    const candidate = line ? `${line} ${word}` : word
    if (line && candidate.length > maxLength) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

function fitTitle(text, initialLineLength, maxLines) {
  const title = String(text).trim()
  let maxLength = Math.max(initialLineLength, Math.ceil(title.length / maxLines))
  const words = title.split(/\s+/).filter(Boolean)
  let lines = wrapTitleWords(words, maxLength)
  while (lines.length > maxLines) {
    maxLength += 1
    lines = wrapTitleWords(words, maxLength)
  }
  return {
    lines,
    maxLineLength: Math.max(0, ...lines.map((line) => line.length)),
  }
}

function wrapTitleWords(words, maxLength) {
  const lines = []
  let line = ''
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word
    if (line && candidate.length > maxLength) {
      lines.push(line)
      line = word
    } else {
      line = candidate
    }
  }
  if (line) lines.push(line)
  return lines
}

function connectionPath(start, end, className) {
  return `<path class="${className}" d="${connectionPathData(start, end)}" />`
}

function connectionPathData(start, end) {
  const middleX = (start.x + end.x) / 2
  return `M ${start.x} ${start.y} C ${middleX} ${start.y}, ${middleX} ${end.y}, ${end.x} ${end.y}`
}

function statusLabel(status) {
  return { thought: 'gedachte', developing: 'in ontwikkeling', taking_shape: 'krijgt vorm', ready_to_act: 'krijgt richting' }[status] || 'gedachte'
}

function centeredSvgLines(lines, lineHeight) {
  const firstLineOffset = -((lines.length - 1) * lineHeight) / 2
  return lines.map((line, index) =>
    `<tspan x="0" dy="${index ? lineHeight : firstLineOffset}">${escapeXml(line)}</tspan>`).join('')
}

function escapeXml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character])
}