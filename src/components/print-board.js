export function printBoardTemplate(boardName, mindClutters) {
  const orderedClutters = [...mindClutters].sort((first, second) =>
    first.title.localeCompare(second.title, undefined, { numeric: true, sensitivity: 'base' }))
  const clutterOrder = new Map(orderedClutters.map((mindClutter, index) => [mindClutter.id, index]))
  const clutterById = new Map(orderedClutters.map((mindClutter) => [mindClutter.id, mindClutter]))
  const developmentById = new Map(orderedClutters.flatMap((mindClutter) =>
    (mindClutter.actions || []).map((action) => [action.id, { owner: mindClutter, action }])))

  return `<article class="print-board">
    <header class="print-board-header"><p>UnClut</p><h1>${escapeHtml(boardName)}</h1></header>
    <ol class="print-clutters">${orderedClutters.map((mindClutter) => {
      const clutterConnections = [...new Set(orderedClutters.flatMap((source) => (source.links || [])
        .map((link) => typeof link === 'object' ? link.targetId : null)
        .filter((targetId) => clutterById.has(targetId) && source.id !== targetId)
        .map((targetId) => [source.id, targetId].sort((first, second) => clutterOrder.get(first) - clutterOrder.get(second)))
        .filter(([firstId]) => firstId === mindClutter.id)
        .map(([, targetId]) => clutterById.get(targetId).title)))]
      const developments = (mindClutter.actions || []).map((action) => {
        const connections = developmentConnections(mindClutter, action, orderedClutters, clutterById, developmentById)
        const items = (action.items || []).filter((item) => item.text?.trim())
        return `<li class="print-development"><span class="print-development-title">${escapeHtml(action.text)}</span>${connections.length
          ? `<p class="print-connections"><strong>Verbonden:</strong> ${connections.map(escapeHtml).join('; ')}</p>`
          : ''}${items.length
          ? `<ul class="print-items">${items.map((item) => `<li><span class="print-item-kind">${item.kind === 'direction' ? 'Richting' : 'Vraag'}:</span> ${escapeHtml(item.text)}</li>`).join('')}</ul>`
          : ''}</li>`
      }).join('')
      return `<li class="print-clutter${mindClutter.archived ? ' is-archived' : ''}"><h2>${escapeHtml(mindClutter.title)}${mindClutter.archived ? ' <span class="print-archived">(Gearchiveerd)</span>' : ''}</h2>${clutterConnections.length
        ? `<p class="print-connections"><strong>Verbonden:</strong> ${clutterConnections.map(escapeHtml).join('; ')}</p>`
        : ''}${developments ? `<ul class="print-developments">${developments}</ul>` : ''}</li>`
    }).join('')}</ol>
  </article>`
}

function developmentConnections(owner, action, clutters, clutterById, developmentById) {
  const connections = new Set()
  for (const clutter of clutters) {
    for (const link of clutter.links || []) {
      if (link?.kind !== 'development') continue
      const source = developmentById.get(link.sourceId)
      const target = link.targetType === 'development'
        ? developmentById.get(link.targetId)
        : link.targetType === 'clutter' ? clutterById.get(link.targetId) : null
      if (link.sourceOwnerId === owner.id && link.sourceId === action.id) {
        if (link.targetType === 'clutter' && target) connections.add(`Clutter: ${target.title}`)
        if (link.targetType === 'development' && target) connections.add(developmentLabel(target.owner, target.action))
      }
      if (link.targetType === 'development' && link.targetOwnerId === owner.id && link.targetId === action.id && source) {
        connections.add(developmentLabel(source.owner, source.action))
      }
    }
  }
  return [...connections]
}

function developmentLabel(owner, action) {
  return `Clutter: ${owner.title} → Ontwikkeling: ${action.text}`
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character])
}
