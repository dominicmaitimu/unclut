import assert from 'node:assert/strict'
import test from 'node:test'
import { addAction, addActionItem, createMindClutter, removeAction, toggleActionDone, updateAction, updateActionItems, updateMindClutter } from '../src/domain/mind-clutter.js'
import { splitCaptureText } from '../src/domain/capture-segmentation.js'
import { childConnectionPath, childLayout, gridPositions, mapBounds, mindMapTemplate, rootDimensions } from '../src/components/mind-map.js'
import { developmentConnectionLabel } from '../src/app/app.js'
import { printBoardTemplate } from '../src/components/print-board.js'

test('een Brain Fart bewaart de oorspronkelijke capturtekst zonder metadata', () => {
  const mindClutter = createMindClutter({ content: '  Misschien ooit een groentewinkel bouwen.  ' })
  assert.equal(mindClutter.title, 'Misschien ooit een groentewinkel bouwen.')
  assert.equal(mindClutter.content, '  Misschien ooit een groentewinkel bouwen.  ')
  assert.equal(mindClutter.originalContent, '  Misschien ooit een groentewinkel bouwen.  ')
  assert.equal(mindClutter.weight, 3)
  assert.equal(mindClutter.status, 'thought')
  assert.equal(mindClutter.archived, false)
  assert.deepEqual(mindClutter.actions, [])
})

test('nieuwe gedachten bewaren het geselecteerde bord', () => {
  const mindClutter = createMindClutter({ content: 'Idee voor een nieuw bord', boardId: 'board-123' })

  assert.equal(mindClutter.boardId, 'board-123')
})

test('developments can be added and marked done', () => {
  const mindClutter = createMindClutter({ title: 'School', content: 'Explore options.' })
  const withAction = addAction(mindClutter, 'Talk to school')
  const renamed = updateAction(withAction, withAction.actions[0].id, 'Call the school')
  assert.equal(renamed.actions[0].text, 'Call the school')
  const complete = toggleActionDone(withAction, withAction.actions[0].id)
  assert.equal(complete.actions[0].state, 'done')
  assert.equal(updateMindClutter(complete, { weight: 9 }).weight, 5)
  assert.deepEqual(removeAction(complete, complete.actions[0].id).actions, [])
})

test('ontwikkelingen bewaren vragen en richtingen als eigen subitems', () => {
  const mindClutter = createMindClutter({ title: 'Werk', content: 'Onderzoek' })
  const withAction = addAction(mindClutter, 'Praat met het team')
  const withQuestion = addActionItem(withAction, withAction.actions[0].id, 'Wat is de grootste behoefte?', 'question')
  const withDirection = addActionItem(withQuestion, withAction.actions[0].id, 'Begin met een kleine pilot', 'direction')
  const edited = updateActionItems(withDirection, withAction.actions[0].id, [
    ...withDirection.actions[0].items,
    { id: 'trimmed', kind: 'question', text: '  Welke datum past?  ' },
    { id: 'empty', kind: 'question', text: ' ' },
  ])

  assert.deepEqual(edited.actions[0].items.map(({ kind, text }) => ({ kind, text })), [
    { kind: 'question', text: 'Wat is de grootste behoefte?' },
    { kind: 'direction', text: 'Begin met een kleine pilot' },
    { kind: 'question', text: 'Welke datum past?' },
  ])
  assert.equal(withAction.actions[0].items, undefined)
})

test('meerdere nieuwe vragen blijven bewaard voordat de ontwikkeling wordt opgeslagen', () => {
  const mindClutter = createMindClutter({ title: 'Werk', content: 'Onderzoek' })
  const withAction = addAction(mindClutter, 'Praat met het team')
  const actionId = withAction.actions[0].id
  const firstDraft = addActionItem(updateActionItems(withAction, actionId, []), actionId, 'Welke opties zijn er?', 'question')
  const secondDraft = addActionItem(updateActionItems(withAction, actionId, firstDraft.actions[0].items), actionId, 'Wat past bij het team?', 'question')

  assert.deepEqual(secondDraft.actions[0].items.map((item) => item.text), [
    'Welke opties zijn er?',
    'Wat past bij het team?',
  ])
  assert.equal(withAction.actions[0].items, undefined)
})

test('capture splitst puntkommas en gesproken segmentatiecommando’s', () => {
  const segments = splitCaptureText('  Bel de school; NIEUWE BRAIN FART onderzoek VSO. Volgende gedachte de tuin aanpakken  ; ')

  assert.deepEqual(segments, ['Bel de school', 'onderzoek VSO.', 'de tuin aanpakken'])
})

test('mindmap kan alle verplaatste nodes begrenzen en in een raster plaatsen', () => {
  const mindClutters = [
    { ...createMindClutter({ content: 'Eerste gedachte' }), mapPosition: { x: -700, y: 200 } },
    { ...createMindClutter({ content: 'Tweede gedachte' }), mapPosition: { x: 1900, y: 600 } },
  ]
  const bounds = mapBounds(mindClutters)
  const grid = gridPositions(mindClutters)

  assert.ok(bounds.minX < -700)
  assert.ok(bounds.maxX > 1900)
  assert.notDeepEqual(grid.get(mindClutters[0].id), grid.get(mindClutters[1].id))
})

test('subitems worden rondom hun clutter verdeeld zonder overlap, ook bij grote aantallen', () => {
  const position = { x: 420, y: 310 }

  for (const weight of [1, 2, 3, 4, 5]) {
    const mindClutter = {
      ...createMindClutter({ content: 'Veel subitems' }),
      weight,
      actions: Array.from({ length: 100 }, (_, index) => ({
        id: `action-${index}`,
        text: `Ontwikkeling ${index}`,
        state: 'unknown',
      })),
    }
    const children = childLayout(mindClutter, position)
    const rootRadius = 63 + weight * 4
    const rootHalfWidth = (rootRadius * 2.35) / 2 + 9
    const rootHalfHeight = (rootRadius * 1.45) / 2 + 9

    assert.equal(children.length, 100)
    for (let index = 0; index < children.length; index += 1) {
      const child = children[index]
      const offsetX = child.x - position.x
      const offsetY = child.y - position.y

      assert.ok(Math.abs(offsetX) >= rootHalfWidth + 65 || Math.abs(offsetY) >= rootHalfHeight + 38)
      for (const other of children.slice(index + 1)) {
        assert.ok(Math.abs(child.x - other.x) >= 130 || Math.abs(child.y - other.y) >= 76)
      }
    }
  }

  const firstFour = childLayout({
    ...createMindClutter({ content: 'Rondom' }),
    actions: Array.from({ length: 4 }, (_, index) => ({ id: `${index}`, text: `Item ${index}` })),
  }, position)
  assert.deepEqual(new Set(firstFour.map((child) => Math.sign(child.x - position.x))), new Set([-1, 0, 1]))
  assert.deepEqual(new Set(firstFour.map((child) => Math.sign(child.y - position.y))), new Set([-1, 0, 1]))
})

test('mindmapverbindingen lopen niet door andere ontwikkelingskaarten heen', () => {
  const position = { x: 0, y: 0 }
  const mindClutter = {
    ...createMindClutter({ content: 'Veel ontwikkelingen' }),
    actions: Array.from({ length: 17 }, (_, index) => ({
      id: `action-${index}`,
      text: `Ontwikkeling ${index}`,
    })),
  }
  const children = childLayout(mindClutter, position)

  for (const child of children) {
    const path = childConnectionPath(position, child, mindClutter.weight, children)
    for (const sibling of children.filter((other) => other.id !== child.id)) {
      assert.equal(pathIntersectsNode(path, sibling), false, `${child.text} verbinding kruist ${sibling.text}`)
    }
  }
})

test('mindmap blijft renderen met veel ontwikkelingen met lange lijsten', () => {
  let mindClutter = createMindClutter({ content: 'Veel ontwikkelingen' })
  for (let index = 0; index < 17; index += 1) {
    mindClutter = addAction(mindClutter, `Ontwikkeling ${index}`)
    const actionId = mindClutter.actions.at(-1).id
    mindClutter = addActionItem(mindClutter, actionId, 'Een lange vraag met extra tekst', 'question')
    mindClutter = addActionItem(mindClutter, actionId, 'Nog een richting met meerdere woorden', 'direction')
    mindClutter = addActionItem(mindClutter, actionId, 'Een derde item om de lijst te verlengen', 'question')
  }

  assert.doesNotThrow(() => mindMapTemplate({
    mindClutters: [mindClutter],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  }))
})

test('mindmap toont verbindingen tussen ontwikkelingen en clutters', () => {
  const first = createMindClutter({ content: 'Eerste clutter' })
  const second = createMindClutter({ content: 'Andere clutter' })
  const firstWithActions = addAction(addAction(first, 'Eerste ontwikkeling'), 'Tweede ontwikkeling')
  const secondWithAction = addAction(second, 'Derde ontwikkeling')
  const [firstAction, secondAction] = firstWithActions.actions
  const targetAction = secondWithAction.actions[0]
  const linkedFirst = {
    ...firstWithActions,
    links: [
      {
        id: 'development-to-development',
        kind: 'development',
        sourceOwnerId: first.id,
        sourceId: firstAction.id,
        targetType: 'development',
        targetOwnerId: first.id,
        targetId: secondAction.id,
      },
      {
        id: 'development-to-clutter',
        kind: 'development',
        sourceOwnerId: first.id,
        sourceId: firstAction.id,
        targetType: 'clutter',
        targetOwnerId: second.id,
        targetId: second.id,
      },
      { id: second.id, targetId: second.id, title: second.title },
    ],
  }
  const svg = mindMapTemplate({
    mindClutters: [linkedFirst, secondWithAction],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.match(svg, /data-relation-id="development-to-development"/)
  assert.match(svg, /data-relation-id="development-to-clutter"/)
  assert.match(svg, new RegExp(`data-relation-id="${first.id}:${second.id}"`))
  assert.equal((svg.match(/class="map-relation /g) || []).length, 3)
  assert.match(svg, /map-relation--developments/)
  assert.match(svg, /map-relation--mixed/)
  assert.match(svg, /map-relation--clutters/)
  const relationColors = [...svg.matchAll(/class="map-relation [^"]* (map-relation-color-\d+)/g)]
    .map((match) => match[1])
  assert.equal(new Set(relationColors).size, 3)
  assert.equal((svg.match(/<g class="map-relation map-relation--mixed[^"]*"[^>]*>[\s\S]*?<\/g>/) || [''])[0].match(/<path /g).length, 2)
  assert.ok(svg.includes(`data-child-id="${second.id}:${targetAction.id}"`))
})

test('ontwikkelingsverbindingen tonen ook de bovenliggende clutter', () => {
  const owner = createMindClutter({ title: 'Regels en grenzen', content: '' })
  const action = { id: 'development-1', text: 'Vrijheid' }

  assert.equal(
    developmentConnectionLabel(owner, action),
    'Clutter: Regels en grenzen → Ontwikkeling: Vrijheid',
  )
})

test('printweergave maakt een geneste board-outline met verbindingen', () => {
  const first = createMindClutter({ title: 'Clutter #1', content: 'Eerste' })
  const second = createMindClutter({ title: 'Clutter #2', content: 'Tweede' })
  const firstWithAction = addAction(first, 'Vrijheid')
  const secondWithAction = addAction(second, 'Vrijheid')
  const linkedFirst = {
    ...firstWithAction,
    links: [
      { id: second.id, targetId: second.id, title: second.title },
      {
        id: 'development-link',
        kind: 'development',
        sourceOwnerId: first.id,
        sourceId: firstWithAction.actions[0].id,
        targetType: 'development',
        targetOwnerId: second.id,
        targetId: secondWithAction.actions[0].id,
      },
    ],
    actions: [{
      ...firstWithAction.actions[0],
      items: [
        { id: 'question', kind: 'question', text: 'Wat is belangrijk?' },
        { id: 'direction', kind: 'direction', text: 'Bespreek & verken' },
      ],
    }],
  }
  const printHtml = printBoardTemplate('Mijn board', [secondWithAction, linkedFirst])

  assert.ok(printHtml.indexOf('Mijn board') < printHtml.indexOf('Clutter #1'))
  assert.ok(printHtml.indexOf('Clutter #1') < printHtml.indexOf('Clutter #2'))
  assert.ok(printHtml.includes('Verbonden:</strong> Clutter #2'))
  assert.ok(printHtml.includes('Clutter: Clutter #2 → Ontwikkeling: Vrijheid'))
  assert.ok(printHtml.includes('Vraag:</span> Wat is belangrijk?'))
  assert.ok(printHtml.includes('Richting:</span> Bespreek &amp; verken'))
  assert.equal((printHtml.match(/Clutter #2/g) || []).length >= 2, true)
})

test('mindmap toont vragen en richtingen als lijst in de ontwikkelingskaart', () => {
  const mindClutter = createMindClutter({ content: 'Project' })
  const withAction = addAction(mindClutter, 'Verken opties')
  const withDetails = addActionItem(withAction, withAction.actions[0].id, 'Welke opties bestaan?', 'question')
  const complete = addActionItem(withDetails, withAction.actions[0].id, 'Test een kleine optie', 'direction')
  const children = childLayout(complete, { x: 400, y: 300 })
  const development = children.find((child) => child.kind === 'ontwikkeling')
  const descendants = children.filter((child) => child.parentId === development.id)
  const svg = mindMapTemplate({
    mindClutters: [complete],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.equal(children.length, 1)
  assert.equal(descendants.length, 0)
  assert.equal(development.items.length, 2)
  assert.equal(development.width, 130)
  assert.equal(development.height, 76)
  assert.equal(development.listWidth, 280)
  assert.equal(development.listBottom, 94)
  assert.equal(development.listContentBottom, 110)
  assert.match(svg, /data-command="edit-development"/)
  assert.equal((svg.match(/class="child-item-label"/g) || []).length, 2)
  assert.match(svg, /M 0 38 V 50 Q 0 62 14 62 H 44 M 44 62 V 94/)
  assert.ok(svg.includes('Welke'))
  assert.ok(svg.includes('Test'))
})

test('lange lijstitems lopen door op meerdere regels zonder afkappen', () => {
  const mindClutter = createMindClutter({ content: 'Ouderschap' })
  const withAction = addAction(mindClutter, 'Verantwoordelijkheid')
  const complete = addActionItem(
    withAction,
    withAction.actions[0].id,
    'Grenzen van ouderlijke verantwoordelijkheid',
    'direction',
  )
  const development = childLayout(complete, { x: 0, y: 0 })[0]
  const svg = mindMapTemplate({
    mindClutters: [complete],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.deepEqual(development.items[0].lines, ['Grenzen van ouderlijke', 'verantwoordelijkheid'])
  assert.equal(development.listBottom, 70)
  assert.equal(development.listContentBottom, 102)
  assert.ok(svg.includes('Grenzen van ouderlijke'))
  assert.ok(svg.includes('verantwoordelijkheid'))
  assert.ok(svg.includes('<tspan x="52">• </tspan><tspan x="68" dy="0">Grenzen van ouderlijke</tspan><tspan x="68" dy="16">verantwoordelijkheid</tspan>'))
})

test('lange clutter- en ontwikkelingstitels blijven volledig zichtbaar en gecentreerd', () => {
  const title = 'Diabetes beter monitoren'
  const clutter = {
    ...createMindClutter({ title, content: title }),
    status: 'developing',
    actions: [{ id: 'development', text: title }],
  }
  const position = { x: 400, y: 300 }
  const development = childLayout(clutter, position)[0]
  const dimensions = rootDimensions(clutter)
  const svg = mindMapTemplate({
    mindClutters: [clutter],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.deepEqual(dimensions.titleLines, ['Diabetes beter', 'monitoren'])
  assert.deepEqual(development.titleLines, ['Diabetes', 'beter', 'monitoren'])
  assert.ok(svg.includes('<text class="root-label" text-anchor="middle" y="-12"><tspan x="0" dy="-9.5">Diabetes beter</tspan><tspan x="0" dy="19">monitoren</tspan></text>'))
  assert.ok(svg.includes('<text class="child-title" text-anchor="middle" dominant-baseline="middle"><tspan x="0" dy="-16">Diabetes</tspan><tspan x="0" dy="16">beter</tspan><tspan x="0" dy="16">monitoren</tspan></text>'))
  assert.ok(svg.includes(`class="root-meta" text-anchor="middle" y="${dimensions.height / 2 - 17}">in ontwikkeling`))
  assert.ok(!svg.includes('...'))
})

test('lange ontwikkelingstitels blijven maximaal drie regels en verbreden de node', () => {
  const title = 'Een uitzonderlijk uitgebreide ontwikkelingstitel die meerdere regels nodig heeft'
  const clutter = {
    ...createMindClutter({ content: 'Project' }),
    actions: [{ id: 'long-development', text: title, items: [{ id: 'question', kind: 'question', text: 'Wat is de eerste stap?' }] }],
  }
  const development = childLayout(clutter, { x: 0, y: 0 })[0]
  const svg = mindMapTemplate({
    mindClutters: [clutter],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.ok(development.titleLines.length <= 3)
  assert.equal(development.height, 76)
  assert.ok(development.titleLines.join('').replaceAll(' ', '').includes(title.replaceAll(' ', '')))
  assert.ok(development.width > 130)
  assert.ok(development.width > development.height)
  assert.equal(development.listStart, development.height / 2 + 24)
  assert.ok(svg.includes(`x="${-development.width / 2}" y="${-development.height / 2}" width="${development.width}" height="${development.height}" rx="${development.height / 2}"`))
  assert.ok(development.width > development.height)
  assert.ok(svg.includes(`M 0 ${development.height / 2} V ${development.height / 2 + 12}`))
})

test('zeer lange cluttertitel blijft maximaal drie regels en behoudt status onderaan', () => {
  const title = 'Een zeer uitgebreide cluttertitel die uit meerdere regels bestaat en ruimte nodig heeft'
  const clutter = { ...createMindClutter({ title, content: title }), status: 'developing' }
  const dimensions = rootDimensions(clutter)
  const svg = mindMapTemplate({
    mindClutters: [clutter],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.ok(dimensions.height > 63 * 1.45 + 9)
  assert.ok(dimensions.titleLines.length <= 3)
  assert.ok(dimensions.width > dimensions.height)
  assert.ok(dimensions.titleLines.join('').replaceAll(' ', '').includes(title.replaceAll(' ', '')))
  assert.ok(svg.includes(`class="root-meta" text-anchor="middle" y="${dimensions.height / 2 - 17}">in ontwikkeling`))
  assert.ok(svg.includes(`width="${dimensions.width}" height="${dimensions.height}" rx="${dimensions.height / 2}"`))
  assert.ok(!svg.includes('...'))
})

test('ontwikkelingstitels breken niet midden in een woord af', () => {
  const title = 'Snoezelruimte onder de trap'
  const clutter = {
    ...createMindClutter({ content: 'Wonen' }),
    actions: [{ id: 'development', text: title }],
  }
  const development = childLayout(clutter, { x: 0, y: 0 })[0]
  const svg = mindMapTemplate({
    mindClutters: [clutter],
    focusedId: null,
    camera: { x: 0, y: 0, zoom: 1 },
  })

  assert.ok(development.titleLines.includes('Snoezelruimte'))
  assert.equal(development.titleLines.join(' '), title)
  assert.ok(svg.includes('>Snoezelruimte</tspan>'))
})

test('ouderlijn sluit off-center aan bij ontwikkeling met vragen of richtingen', () => {
  const position = { x: 400, y: 300 }
  const mindClutter = createMindClutter({ content: 'Parent' })
  const withAction = addAction(mindClutter, 'Ontwikkeling')
  const complete = addActionItem(withAction, withAction.actions[0].id, 'Een vraag', 'question')
  const development = childLayout(complete, position)[0]
  const path = childConnectionPath(position, development, complete.weight, [development])
  const [, endX, endY] = path.match(/ ([\d.e+-]+) ([\d.e+-]+)$/).map(Number)

  assert.ok(endX < development.x - 10)
  assert.ok(endY > development.y + development.height / 2 - 5)
})

test('ordenen houdt cluttergroepen met hun subitems uit elkaar', () => {
  const mindClutters = [0, 1, 4, 8, 17, 33].map((count, groupIndex) => ({
    ...createMindClutter({ content: `Clutter ${groupIndex}` }),
    weight: (groupIndex % 5) + 1,
    actions: Array.from({ length: count }, (_, index) => ({
      id: `group-${groupIndex}-action-${index}`,
      text: `Subitem ${index}`,
    })),
  }))
  const positions = gridPositions(mindClutters)
  const bounds = mindClutters.map((mindClutter) => {
    const position = positions.get(mindClutter.id)
    const rootRadius = 63 + mindClutter.weight * 4
    const rootHalfWidth = (rootRadius * 2.35) / 2 + 9
    const rootHalfHeight = (rootRadius * 1.45) / 2 + 9
    const children = childLayout(mindClutter, position)
    return {
      minX: Math.min(position.x - rootHalfWidth, ...children.map((child) => child.x - 65)),
      maxX: Math.max(position.x + rootHalfWidth, ...children.map((child) => child.x + 65)),
      minY: Math.min(position.y - rootHalfHeight, ...children.map((child) => child.y - 38)),
      maxY: Math.max(position.y + rootHalfHeight, ...children.map((child) => child.y + 38)),
    }
  })
  for (let index = 0; index < bounds.length; index += 1) {
    for (const other of bounds.slice(index + 1)) {
      const horizontalGap = Math.max(other.minX - bounds[index].maxX, bounds[index].minX - other.maxX)
      const verticalGap = Math.max(other.minY - bounds[index].maxY, bounds[index].minY - other.maxY)
      assert.ok(horizontalGap >= 100 || verticalGap >= 100)
    }
  }
})

function pathIntersectsNode(path, child) {
  const bounds = {
    left: child.x - child.width / 2 - 8,
    right: child.x + (child.items.length ? child.listWidth : child.width / 2) + 8,
    top: child.y - child.height / 2 - 8,
    bottom: child.y + child.listContentBottom + 8,
  }

  if (path.includes(' C ')) {
    const [, startX, startY, firstX, firstY, secondX, secondY, endX, endY] =
      path.match(/^M ([\d.e+-]+) ([\d.e+-]+) C ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+), ([\d.e+-]+) ([\d.e+-]+)$/).map(Number)
    for (let step = 1; step < 100; step += 1) {
      const t = step / 100
      const inverse = 1 - t
      const x = inverse ** 3 * startX + 3 * inverse ** 2 * t * firstX + 3 * inverse * t ** 2 * secondX + t ** 3 * endX
      const y = inverse ** 3 * startY + 3 * inverse ** 2 * t * firstY + 3 * inverse * t ** 2 * secondY + t ** 3 * endY
      if (x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom) return true
    }
    return false
  }

  const points = [...path.matchAll(/(?:M|L) ([\d.e+-]+) ([\d.e+-]+)/g)].map((match) => ({ x: Number(match[1]), y: Number(match[2]) }))
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1]
    const end = points[index]
    for (let step = 1; step < 100; step += 1) {
      const progress = step / 100
      const x = start.x + (end.x - start.x) * progress
      const y = start.y + (end.y - start.y) * progress
      if (x > bounds.left && x < bounds.right && y > bounds.top && y < bounds.bottom) return true
    }
  }
  return false
}