import { addAction, addActionItem, createMindClutter, removeAction, toggleActionDone, updateAction, updateActionItems, updateMindClutter } from '../domain/mind-clutter.js'
import { splitCaptureText } from '../domain/capture-segmentation.js'
import { childConnectionPath, childLayout, gridPositions, mapBounds, mapNodePosition, mindMapTemplate, rootDimensions } from '../components/mind-map.js'
import { printBoardTemplate } from '../components/print-board.js'

const statusLabels = { thought: 'Losse clutter', developing: 'In ontwikkeling', taking_shape: 'Krijgt vorm', ready_to_act: 'Klaar om te handelen', archived: 'Gearchiveerd' }

export function developmentConnectionLabel(owner, action) {
  return `Clutter: ${owner.title} → Ontwikkeling: ${action.text}`
}

export function createApp({ repository, speechProvider }) {
  let mindClutters = []
  let boards = []
  let activeBoardId = null
  let editingDevelopment = null
  let selectedId = null
  let focusedId = null
  let searchTerm = ''
  let showArchived = false
  let listening = false
  let captureItems = []
  let isLoading = false
    let isOnline = navigator.onLine
    let undoAction = readUndoAction()
    let sortMode = 'updated'
    let syncMessage = ''
    document.querySelector('.memory-app')?.insertAdjacentHTML('afterbegin', `<div class="connection-status ${isOnline ? 'is-online' : 'is-offline'}" role="status">${escapeHtml(syncMessage || (isOnline ? 'Online' : 'Offline - wijzigingen worden lokaal bewaard'))}</div>`)
  let undoTimer = null
  let camera = { x: 0, y: 0, zoom: 1 }
  let theme = localStorage.getItem('mindclutterss-theme') || 'light'
  let pointerState = null
  let eventsBound = false

  async function start() {
    boards = await repository.listBoards()
    activeBoardId = boards.some((board) => board.id === localStorage.getItem('unclut-active-board'))
      ? localStorage.getItem('unclut-active-board')
      : boards[0]?.id
    if (!activeBoardId) throw new Error('Er is geen bord beschikbaar.')
    mindClutters = await repository.list({ boardId: activeBoardId, includeArchived: true })
    if (undoAction) undoTimer = setTimeout(() => { undoAction = null; localStorage.removeItem('unclut-undo'); render() }, 8000)
    applyTheme()
    render()
  }

  function render() {
    const visibleMindClutters = filterMindClutters()
    const searchWasFocused = document.activeElement?.name === 'mind-clutter-search'
    const detailWasOpen = document.querySelector('#detail-dialog')?.open
    document.querySelector('#app').innerHTML = `
      <main class="memory-app">
        <header class="memory-header">
          <div class="search">
            <label class="search-field">
              <span class="search-icon" aria-hidden="true">⌕</span>
              <input name="mind-clutter-search" type="search" value="${escapeHtml(searchTerm)}" placeholder="Zoek in clutters..." aria-label="Zoek in clutters">
            </label>
          </div>
          <div class="header-actions">
            <label class="board-picker">
              <span>Bord</span>
              <select name="active-board" aria-label="Actief bord">${boards.map((board) => `<option value="${escapeHtml(board.id)}" ${board.id === activeBoardId ? 'selected' : ''}>${escapeHtml(board.name)}</option>`).join('')}</select>
            </label>
            <button class="new-board-button" type="button" data-command="open-board-dialog"><span aria-hidden="true">+</span> Nieuw bord</button>
            <button class="add-thought" type="button" data-command="open-capture"><span aria-hidden="true">+</span> Plaats een clutter</button>
            <button class="theme-toggle" type="button" data-command="print-board">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
                <path fill="currentColor" d="M820 436h-40c-4.4 0-8 3.6-8 8v40c0 4.4 3.6 8 8 8h40c4.4 0 8-3.6 8-8v-40c0-4.4-3.6-8-8-8m32-104H732V120c0-4.4-3.6-8-8-8H300c-4.4 0-8 3.6-8 8v212H172c-44.2 0-80 35.8-80 80v328c0 17.7 14.3 32 32 32h168v132c0 4.4 3.6 8 8 8h424c4.4 0 8-3.6 8-8V772h168c17.7 0 32-14.3 32-32V412c0-44.2-35.8-80-80-80M360 180h304v152H360zm304 664H360V568h304zm200-140H732V500H292v204H160V412c0-6.6 5.4-12 12-12h680c6.6 0 12 5.4 12 12z" />
              </svg>
            </button>
            <button class="theme-toggle" type="button" data-command="toggle-theme" aria-label="Wissel thema">
              ${theme === 'dark' ? `
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
                  <path fill="currentColor" fill-rule="evenodd" d="M548 818v126c0 8.837-7.163 16-16 16h-40c-8.837 0-16-7.163-16-16V818q23.768 2.464 36 2.464T548 818m205.251-115.66l89.096 89.095c6.248 6.248 6.248 16.38 0 22.627l-28.285 28.285c-6.248 6.248-16.379 6.248-22.627 0L702.34 753.25q18.548-15.064 27.198-23.713q8.649-8.65 23.713-27.198m-482.502 0q15.064 18.548 23.713 27.198q8.65 8.649 27.198 23.713l-89.095 89.096c-6.248 6.248-16.38 6.248-22.627 0l-28.285-28.285c-6.248-6.248-6.248-16.379 0-22.627zM512 278c129.235 0 234 104.765 234 234S641.235 746 512 746S278 641.235 278 512s104.765-234 234-234m0 72c-89.47 0-162 72.53-162 162s72.53 162 162 162s162-72.53 162-162s-72.53-162-162-162M206 476q-2.464 23.768-2.464 36T206 548H80c-8.837 0-16-7.163-16-16v-40c0-8.837 7.163-16 16-16zm738 0c8.837 0 16 7.163 16 16v40c0 8.837-7.163 16-16 16H818q2.464-23.768 2.464-36T818 476ZM814.062 180.653l28.285 28.285c6.248 6.248 6.248 16.379 0 22.627L753.25 320.66q-15.064-18.548-23.713-27.198q-8.65-8.649-27.198-23.713l89.095-89.096c6.248-6.248 16.38-6.248 22.627 0m-581.497 0l89.095 89.096q-18.548 15.064-27.198 23.713q-8.649 8.65-23.713 27.198l-89.096-89.095c-6.248-6.248-6.248-16.38 0-22.627l28.285-28.285c6.248-6.248 16.379-6.248 22.627 0M532 64c8.837 0 16 7.163 16 16v126q-23.768-2.464-36-2.464T476 206V80c0-8.837 7.163-16 16-16z" />
                </svg>
              ` : `
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
                  <path fill="currentColor" fill-rule="evenodd" d="M489.493 111.658c30.658-1.792 45.991 36.44 22.59 56.329C457.831 214.095 426 281.423 426 354c0 134.757 109.243 244 244 244c72.577 0 139.905-31.832 186.014-86.084c19.868-23.377 58.064-8.102 56.332 22.53C900.4 745.823 725.141 912 512.5 912C291.31 912 112 732.69 112 511.5c0-211.39 164.287-386.024 374.198-399.649l.206-.013zm-81.143 79.75l-4.112 1.362C271.1 237.943 176 364.092 176 511.5C176 697.344 326.656 848 512.5 848c148.28 0 274.938-96.192 319.453-230.41l.625-1.934l-.11.071c-47.18 29.331-102.126 45.755-159.723 46.26L670 662c-170.104 0-308-137.896-308-308c0-58.595 16.476-114.54 46.273-162.467z" />
                </svg>
              `}
            </button>
          </div>
        </header>
        <div class="app-layout">
          <section class="workspace">
            <div class="mobile-clutter-view">
              <div class="mobile-list-tools">
                <button type="button" aria-label="Filter clutters">▽</button>
                <button type="button">Alles tonen <span aria-hidden="true">⌄</span></button>
                <button type="button">Ordenen <span aria-hidden="true">⌄</span></button>
              </div>
              ${visibleMindClutters.length ? `
                <div class="mobile-clutter-list">${visibleMindClutters.map(mobileClutterTemplate).join('')}</div>
              ` : searchTerm ? `
                <div class="mobile-empty">Geen clutters gevonden voor “${escapeHtml(searchTerm)}”.</div>
              ` : `
                <div class="mobile-empty">Leg je eerste clutter vast.</div>
              `}
              <button class="mobile-add-thought" type="button" data-command="open-capture"><span aria-hidden="true">+</span> Plaats een clutter</button>
            </div>
            ${visibleMindClutters.length ? mindMapTemplate({ mindClutters: visibleMindClutters, focusedId, camera }) : searchTerm ? searchEmptyTemplate(searchTerm) : emptyMapTemplate()}
          </section>
        </div>
      </main>
      ${printBoardTemplate(boards.find((board) => board.id === activeBoardId)?.name || 'Board', mindClutters)}
      ${captureTemplate()}${boardTemplate()}${selectedId ? detailTemplate(selected(), mindClutters) : ''}${editingDevelopment ? developmentTemplate(editingDevelopment, selected(), mindClutters) : ''}
    `
    const mobileTools = [...document.querySelectorAll('.mobile-list-tools button')]
    mobileTools[0]?.setAttribute('data-command', 'toggle-archived')
    mobileTools[1]?.setAttribute('data-command', 'show-active')
    mobileTools[1]?.replaceChildren(document.createTextNode(showArchived ? 'Actieve tonen' : 'Alles tonen'))
    mobileTools[2]?.setAttribute('data-command', 'cycle-sort')
    mobileTools[2]?.replaceChildren(document.createTextNode(sortMode === 'title' ? 'Titel' : sortMode === 'weight' ? 'Mentale ruimte' : 'Recent'))
    const searchInput = document.querySelector('[name="mind-clutter-search"]')
    if (searchInput && searchWasFocused) {
      searchInput.focus()
      searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length)
    }
    const detailDialog = document.querySelector('#detail-dialog')
    if (detailDialog) {
      if (detailWasOpen) {
        detailDialog.classList.add('is-refreshing')
        requestAnimationFrame(() => detailDialog.classList.remove('is-refreshing'))
      }
      detailDialog.querySelector('.thought-actions')?.insertAdjacentHTML('beforebegin', connectionTemplate(selected(), mindClutters))
      const archiveButton = detailDialog.querySelector('[data-command="archive"]')
      if (archiveButton && selected()?.archived) archiveButton.textContent = 'Herstel deze clutter'
    }
    document.querySelector('#development-dialog')?.addEventListener('cancel', () => { editingDevelopment = null }, { once: true })
    document.querySelector('.memory-app')?.classList.toggle('is-loading', isLoading)
    if (undoAction?.mindClutter?.boardId === activeBoardId) document.querySelector('.memory-app')?.insertAdjacentHTML('beforeend', `
      <aside class="undo-toast" role="status">
        <span>${escapeHtml(undoAction.label)}</span>
        <button type="button" data-command="undo">Ongedaan maken</button>
      </aside>
    `)
    if (!eventsBound) bindEvents()
  }

  function bindEvents() {
    document.addEventListener('click', (event) => handleClick(event).catch(reportError))
    document.addEventListener('submit', (event) => handleSubmit(event).catch(reportError))
    document.addEventListener('change', handleChange)
    document.addEventListener('input', handleInput)
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('pointermove', handlePointerMove)
    document.addEventListener('pointerup', (event) => handlePointerUp(event).catch(reportError))
    document.addEventListener('wheel', handleWheel, { passive: false })
    document.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.closest?.('.map-child[data-command="edit-development"]')) {
        event.preventDefault()
        openDevelopment(event.target.closest('.map-child').dataset.actionId)
      }
    })
      window.addEventListener('online', () => syncWhenOnline().catch(reportError))
      window.addEventListener('offline', () => { isOnline = false; render() })
    eventsBound = true
  }

  async function handleClick(event) {
    const button = event.target.closest('[data-command]')
    const command = button?.dataset.command
    if (isLoading && command !== 'undo') return
    if (command === 'open-capture') openCapture()
    if (command === 'print-board') window.print()
    if (command === 'open-board-dialog') {
      const dialog = document.querySelector('#board-dialog')
      dialog.showModal()
      dialog.querySelector('[name="name"]').focus()
    }
    if (command === 'toggle-theme') {
      theme = theme === 'dark' ? 'light' : 'dark'
      applyTheme()
      render()
    }
    if (command === 'focus-search') {
      document.querySelector('[name="mind-clutter-search"]')?.focus()
    }
    if (command === 'show-active') {
      showArchived = false
      render()
    }
    if (command === 'toggle-archived') {
      showArchived = !showArchived
      render()
    }
    if (command === 'cycle-sort') {
      sortMode = sortMode === 'updated' ? 'weight' : sortMode === 'weight' ? 'title' : 'updated'
      render()
    }
    if (command === 'undo') await undoLast()
    if (command === 'remove-connection') await removeConnection(button.dataset.id)
    if (command === 'remove-development-connection') await removeDevelopmentConnection(button.dataset.linkId)
    if (command === 'connect-development') {
      const targetSelect = document.querySelector('#connect-development-form [name="targetId"]')
      if (targetSelect?.reportValidity()) await connectDevelopment(targetSelect.value)
    }
    if (command === 'close-dialog') {
      if (button.closest('dialog')?.id === 'development-dialog') editingDevelopment = null
      if (button.closest('dialog')?.id === 'detail-dialog') {
        await saveDetailDialogState()
      }
      speechProvider.stop()
      listening = false
      button.closest('dialog').close()
    }
    if (command === 'toggle-speech') toggleSpeech()
    if (command === 'focus-node') openClutter(button.dataset.id)
    if (command === 'zoom-in') zoomMap(1.18)
    if (command === 'zoom-out') zoomMap(.84)
    if (command === 'reset-map') { focusedId = null; fitAllNodes() }
    if (command === 'grid-layout') await arrangeAsGrid()
    if (command === 'open-detail') openClutter(button.dataset.id || focusedId)
    if (command === 'edit-development') openDevelopment(button.dataset.actionId)
    if (command === 'edit-action') {
      await saveDetailDialogState()
      openDevelopment(button.dataset.actionId)
    }
    if (command === 'add-development-item') addDevelopmentItem()
    if (command === 'remove-development-item') {
      editingDevelopment.items = editingDevelopment.items.filter((item) => item.id !== button.dataset.itemId)
      render()
      document.querySelector('#development-dialog')?.showModal()
    }
    if (command === 'toggle-action') await saveSelected(toggleActionDone(selected(), button.dataset.actionId))
    if (command === 'delete-action') await deleteDevelopment(button.dataset.actionId)
    if (command === 'archive') await archiveSelected()
    if (command === 'delete-mind-clutter' && window.confirm('Deze clutter en alle ontwikkelingen permanent verwijderen?')) await deleteSelected()
  }

  function openCapture() {
    const dialog = document.querySelector('#capture-dialog')
    dialog.querySelector('form').reset()
    captureItems = []
    dialog.showModal()
    dialog.querySelector('[name="content"]').focus()
  }

  function toggleSpeech() {
    if (listening) {
      speechProvider.stop()
      return
    }
    const textarea = document.querySelector('#capture-dialog [name="content"]')
    const message = document.querySelector('#speech-message')
    listening = true
    setSpeechState(true, 'Ik luister...')
    speechProvider.start({
      onTranscript: (transcript) => {
        textarea.value = transcript
        updateCaptureItems(transcript)
        message.textContent = 'Spraak wordt omgezet naar afzonderlijke clutters...'
      },
      onEnd: () => {
        listening = false
        const count = captureItems.length
        setSpeechState(false, count ? `${count} ${count === 1 ? 'clutter staat' : 'clutters staan'} klaar om te controleren.` : 'Klaar met luisteren.')
      },
      onError: (error) => { listening = false; setSpeechState(false, error) },
    })
  }

  function setSpeechState(isListening, message) {
    const button = document.querySelector('[data-command="toggle-speech"]')
    if (button) {
      button.classList.toggle('is-listening', isListening)
      button.setAttribute('aria-pressed', String(isListening))
      button.querySelector('.speech-button-label').textContent = isListening ? 'Stop opname' : 'Spreek je clutters in'
    }
    const messageElement = document.querySelector('#speech-message')
    if (messageElement) messageElement.textContent = message
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (event.target.id === 'capture-form') {
      const newMindClutters = captureItems.filter(Boolean).map((content) => createMindClutter({ content, boardId: activeBoardId }))
      if (!newMindClutters.length) return
      await withLoading(async () => {
        await Promise.all(newMindClutters.map((mindClutter) => repository.save(mindClutter)))
        mindClutters = [...newMindClutters, ...mindClutters]
        listening = false
        render()
      })
    }
    if (event.target.id === 'board-form') {
      const name = String(new FormData(event.target).get('name') || '').trim()
      const board = await withLoading(() => repository.createBoard(name))
      boards = [board, ...boards.filter((item) => item.id !== board.id)]
      activeBoardId = board.id
      localStorage.setItem('unclut-active-board', activeBoardId)
      mindClutters = []
      selectedId = null
      focusedId = null
      camera = { x: 0, y: 0, zoom: 1 }
      render()
    }
    if (event.target.id === 'action-form') {
      const updated = addAction(selected(), new FormData(event.target).get('action'))
      if (updated !== selected()) await saveSelected(updated)
    }
    if (event.target.id === 'development-form') {
      const current = selected()
      if (!current || !editingDevelopment) return
      const returnToClutter = editingDevelopment.returnToClutter
      let updated = updateAction(current, editingDevelopment.actionId, editingDevelopment.text)
      updated = updateActionItems(updated, editingDevelopment.actionId, editingDevelopment.items)
      editingDevelopment = null
      if (returnToClutter) {
        await saveSelected(updated)
      } else {
        await withLoading(async () => {
          await repository.save(updated)
          mindClutters = mindClutters.map((mindClutter) => mindClutter.id === updated.id ? updated : mindClutter)
          selectedId = null
          render()
        })
      }
    }
    if (event.target.id === 'connect-form') await connectSelected(new FormData(event.target).get('targetId'))
  }

  async function connectSelected(targetId) {
    const source = selected()
    const target = mindClutters.find((mindClutter) => mindClutter.id === targetId)
    if (!source || !target || source.id === target.id) return
    const alreadyConnected = (source.links || []).some((link) => link?.targetId === target.id)
    if (alreadyConnected) return
    const sourceUpdated = updateMindClutter(source, { links: [...(source.links || []), { id: target.id, targetId: target.id, title: target.title }] })
    const targetUpdated = updateMindClutter(target, { links: [...(target.links || []), { id: source.id, targetId: source.id, title: source.title }] })
    await Promise.all([repository.save(sourceUpdated), repository.save(targetUpdated)])
    mindClutters = mindClutters.map((mindClutter) => mindClutter.id === sourceUpdated.id ? sourceUpdated : mindClutter.id === targetUpdated.id ? targetUpdated : mindClutter)
    selectedId = sourceUpdated.id
    render()
    document.querySelector('#detail-dialog')?.showModal()
  }

  async function removeConnection(targetId) {
    const source = selected()
    const target = mindClutters.find((mindClutter) => mindClutter.id === targetId)
    if (!source || !target) return
    const sourceUpdated = updateMindClutter(source, { links: (source.links || []).filter((link) => link?.kind === 'development' || link?.targetId !== target.id) })
    const targetUpdated = updateMindClutter(target, { links: (target.links || []).filter((link) => link?.kind === 'development' || link?.targetId !== source.id) })
    await withLoading(async () => {
      await Promise.all([repository.save(sourceUpdated), repository.save(targetUpdated)])
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === sourceUpdated.id ? sourceUpdated : mindClutter.id === targetUpdated.id ? targetUpdated : mindClutter)
      render()
      document.querySelector('#detail-dialog')?.showModal()
    })
  }

  async function connectDevelopment(targetValue) {
    const selectedMindClutter = selected()
    const actionId = editingDevelopment?.actionId
    if (!selectedMindClutter || !actionId || typeof targetValue !== 'string') return
    let source = updateActionItems(selectedMindClutter, actionId, editingDevelopment.items)
    source = updateAction(source, actionId, editingDevelopment.text)
    const [targetType, targetOwnerId, targetId] = targetValue.split(':')
    const targetOwner = targetType === 'clutter'
      ? mindClutters.find((mindClutter) => mindClutter.id === targetOwnerId)
      : targetType === 'development' ? mindClutters.find((mindClutter) => mindClutter.id === targetOwnerId) : null
    const targetExists = targetType === 'clutter'
      ? Boolean(targetOwner)
      : targetType === 'development' && Boolean(targetOwner?.actions.some((action) => action.id === targetId))
    if (!targetExists || (targetType === 'development' && source.id === targetOwnerId && actionId === targetId)) return

    const relationKey = (ownerId, type, id) => `${type}:${ownerId}:${id}`
    const sourceKey = relationKey(source.id, 'development', actionId)
    const targetKey = relationKey(targetOwnerId, targetType === 'clutter' ? 'clutter' : 'development', targetType === 'clutter' ? targetOwnerId : targetId)
    const alreadyConnected = mindClutters.some((mindClutter) => (mindClutter.links || []).some((link) => {
      if (link?.kind !== 'development') return false
      const existingSource = relationKey(link.sourceOwnerId, 'development', link.sourceId)
      const existingTarget = relationKey(link.targetOwnerId, link.targetType, link.targetId)
      return (existingSource === sourceKey && existingTarget === targetKey) ||
        (existingSource === targetKey && existingTarget === sourceKey)
    }))
    if (alreadyConnected) return

    const relation = {
      id: crypto.randomUUID(),
      kind: 'development',
      sourceOwnerId: source.id,
      sourceId: actionId,
      targetType: targetType === 'clutter' ? 'clutter' : 'development',
      targetOwnerId,
      targetId: targetType === 'clutter' ? targetOwnerId : targetId,
    }
    const updated = updateMindClutter(source, { links: [...(source.links || []), relation] })
    await withLoading(async () => {
      await repository.save(updated)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === updated.id ? updated : mindClutter)
      selectedId = updated.id
      render()
      document.querySelector('#development-dialog')?.showModal()
    })
  }

  async function removeDevelopmentConnection(linkId) {
    const owner = mindClutters.find((mindClutter) => mindClutter.links?.some((link) => link?.id === linkId && link.kind === 'development'))
    if (!owner) return
    const updated = updateMindClutter(owner, { links: owner.links.filter((link) => link?.id !== linkId) })
    await withLoading(async () => {
      await repository.save(updated)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === updated.id ? updated : mindClutter)
      selectedId = selected()?.id || owner.id
      render()
      document.querySelector('#development-dialog')?.showModal()
    })
  }

  async function deleteDevelopment(actionId) {
    const owner = selected()
    if (!owner || !owner.actions.some((action) => action.id === actionId)) return
    const updatedClutters = mindClutters.map((mindClutter) => {
      const actions = mindClutter.id === owner.id
        ? mindClutter.actions.filter((action) => action.id !== actionId)
        : mindClutter.actions
      const links = (mindClutter.links || []).filter((link) =>
        !(link?.kind === 'development' && (
          (link.sourceOwnerId === owner.id && link.sourceId === actionId) ||
          (link.targetType === 'development' && link.targetOwnerId === owner.id && link.targetId === actionId)
        )))
      return actions.length === mindClutter.actions.length && links.length === (mindClutter.links || []).length
        ? mindClutter
        : updateMindClutter(mindClutter, { actions, links })
    })
    const changed = updatedClutters.filter((mindClutter, index) => mindClutter !== mindClutters[index])
    await withLoading(async () => {
      await Promise.all(changed.map((mindClutter) => repository.save(mindClutter)))
      mindClutters = updatedClutters
      selectedId = owner.id
      render()
      document.querySelector('#detail-dialog')?.showModal()
    })
  }

  function handleChange(event) {
    if (event.target.name === 'active-board') {
      selectBoard(event.target.value).catch((error) => { render(); reportError(error) })
      return
    }
    if (event.target.matches('[data-item-kind]') && editingDevelopment) {
      const item = editingDevelopment.items.find((entry) => entry.id === event.target.dataset.itemId)
      if (item) item.kind = event.target.value
      return
    }
    if (!event.target.closest('#detail-dialog')) return
    const property = event.target.name
    if (['title', 'content', 'weight', 'status'].includes(property)) saveSelected(updateMindClutter(selected(), { [property]: event.target.value })).catch(reportError)
  }

  async function selectBoard(boardId) {
    const nextBoard = boards.find((board) => board.id === boardId)
    if (!nextBoard || boardId === activeBoardId) return
    await withLoading(async () => {
      const rows = await repository.list({ boardId, includeArchived: true })
      activeBoardId = boardId
      localStorage.setItem('unclut-active-board', activeBoardId)
      mindClutters = rows
      selectedId = null
      focusedId = null
      camera = { x: 0, y: 0, zoom: 1 }
      render()
    })
  }

  function handleInput(event) {
    if (event.target.name === 'development-title' && editingDevelopment) editingDevelopment.text = event.target.value
    if (event.target.matches('[data-development-item]') && editingDevelopment) {
      const item = editingDevelopment.items.find((entry) => entry.id === event.target.dataset.itemId)
      if (item) item.text = event.target.value
    }
    if (event.target.matches('[name="mind-clutter-search"]')) {
      searchTerm = event.target.value
      render()
    }
    if (event.target.matches('#capture-dialog [name="content"]')) updateCaptureItems(event.target.value)
  }

  function openDevelopment(actionId) {
    const mindClutter = mindClutters.find((item) => item.actions.some((action) => action.id === actionId))
    const action = mindClutter?.actions.find((item) => item.id === actionId)
    if (!mindClutter || !action) return
    selectedId = mindClutter.id
    editingDevelopment = {
      actionId,
      text: action.text,
      items: (action.items || []).map((item) => ({ ...item })),
      returnToClutter: Boolean(document.querySelector('#detail-dialog[open]')),
    }
    render()
    const dialog = document.querySelector('#development-dialog')
    dialog.showModal()
    dialog.querySelector('[name="development-title"]').focus()
  }

  function addDevelopmentItem() {
    if (!editingDevelopment) return
    const dialog = document.querySelector('#development-dialog')
    const textInput = dialog.querySelector('#development-item-form [name="text"]')
    const text = textInput.value.trim()
    const current = selected()
    if (!current) return
    if (!text) {
      textInput.focus()
      return
    }
    const draft = updateActionItems(current, editingDevelopment.actionId, editingDevelopment.items)
    const updated = addActionItem(draft, editingDevelopment.actionId, text, dialog.querySelector('#development-item-form [name="kind"]').value)
    editingDevelopment.items = updated.actions.find((action) => action.id === editingDevelopment.actionId).items
    render()
    const nextDialog = document.querySelector('#development-dialog')
    nextDialog.showModal()
    nextDialog.querySelector('#development-item-form [name="text"]').focus()
  }

  function updateCaptureItems(text) {
    captureItems = splitCaptureText(text)
  }

  function applyTheme() {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('mindclutterss-theme', theme)
  }

  function zoomMap(factor) {
    camera = { ...camera, zoom: Math.min(2.3, Math.max(.25, camera.zoom * factor)) }
    render()
  }

  function fitAllNodes(items = mindClutters) {
    const bounds = mapBounds(items)
    const padding = 70
    const width = bounds.maxX - bounds.minX + padding * 2
    const height = bounds.maxY - bounds.minY + padding * 2
    const zoom = Math.min(1.2, Math.max(.25, Math.min(1200 / width, 720 / height)))
    camera = {
      x: (bounds.minX + bounds.maxX) / 2 - 600 / zoom,
      y: (bounds.minY + bounds.maxY) / 2 - 360 / zoom,
      zoom,
    }
    render()
  }

  async function arrangeAsGrid() {
    const orderedMindClutters = [...mindClutters].sort((first, second) => second.weight - first.weight)
    const positions = gridPositions(orderedMindClutters)
    const arranged = mindClutters.map((mindClutter) => updateMindClutter(mindClutter, { mapPosition: positions.get(mindClutter.id) }))
    await Promise.all(arranged.map((mindClutter) => repository.save(mindClutter)))
    mindClutters = arranged
    focusedId = null
    fitAllNodes(arranged)
  }

  function openClutter(id) {
    if (!id || (selectedId === id && document.querySelector('#detail-dialog')?.open)) return
    const position = mapNodePosition(mindClutters, id)
    if (!position) return
    selectedId = id
    focusedId = id
    const zoom = 1.25
    camera = { x: position.x - 600 / zoom, y: position.y - 360 / zoom, zoom }
    render()
    document.querySelector('#detail-dialog')?.showModal()
  }

  function handlePointerDown(event) {
    const svg = event.target.closest('#mindmap-svg')
    if (!svg || event.button !== 0 || event.target.closest('.expand-control, .map-child[data-command]')) return
    const node = event.target.closest('.map-root')
    pointerState = {
      svg,
      node,
      startX: event.clientX,
      startY: event.clientY,
      nodeX: Number(node?.dataset.mapX),
      nodeY: Number(node?.dataset.mapY),
      moved: false,
    }
    svg.setPointerCapture?.(event.pointerId)
  }

  function handlePointerMove(event) {
    if (!pointerState) return
    const scale = pointerState.svg.clientWidth / (1200 / camera.zoom)
    const deltaX = (event.clientX - pointerState.startX) / scale
    const deltaY = (event.clientY - pointerState.startY) / scale
    if (Math.abs(deltaX) + Math.abs(deltaY) > 2) pointerState.moved = true
    if (pointerState.node) {
      const position = { x: pointerState.nodeX + deltaX, y: pointerState.nodeY + deltaY }
      pointerState.node.setAttribute('transform', `translate(${position.x} ${position.y})`)
      pointerState.node.dataset.mapX = String(position.x)
      pointerState.node.dataset.mapY = String(position.y)
      updateDraggedChildren(pointerState.node.dataset.mapNodeId, position)
    } else {
      camera = { ...camera, x: camera.x - deltaX, y: camera.y - deltaY }
      pointerState.startX = event.clientX
      pointerState.startY = event.clientY
      pointerState.svg.setAttribute('viewBox', `${camera.x} ${camera.y} ${1200 / camera.zoom} ${720 / camera.zoom}`)
    }
  }

  function updateDraggedChildren(parentId, position) {
    const mindClutter = mindClutters.find((item) => item.id === parentId)
    if (!mindClutter) return
    const layout = childLayout(mindClutter, position)
    const byId = new Map(layout.map((child) => [child.id, child]))
    const elements = [...document.querySelectorAll('#mindmap-svg [data-child-id]')]
    layout.forEach((child) => {
      elements.filter((element) => element.dataset.childId === child.id).forEach((element) => {
        if (element.tagName === 'path') {
          const parent = byId.get(child.parentId)
          const root = rootDimensions(mindClutter)
          element.setAttribute('d', childConnectionPath(parent || position, child, mindClutter.weight, layout, root.height, root.width))
        }
        else {
          element.setAttribute('transform', `translate(${child.x} ${child.y})`)
          element.setAttribute('data-child-width', String(child.width))
          element.setAttribute('data-child-height', String(child.height))
        }
      })
    })
  }

  async function handlePointerUp() {
    if (!pointerState) return
    const { node, moved } = pointerState
    pointerState = null
    if (!node) return
    if (!moved) {
      openClutter(node.dataset.mapNodeId)
      return
    }
    const id = node.dataset.mapNodeId
    const updated = updateMindClutter(mindClutters.find((mindClutter) => mindClutter.id === id), { mapPosition: { x: Number(node.dataset.mapX), y: Number(node.dataset.mapY) } })
    await withLoading(async () => {
      await repository.save(updated)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === id ? updated : mindClutter)
      render()
    })
  }

  function handleWheel(event) {
    if (!event.target.closest('#mindmap-svg')) return
    event.preventDefault()
    zoomMap(event.deltaY < 0 ? 1.12 : .89)
  }

  async function saveSelected(updated) {
    await withLoading(async () => {
      await repository.save(updated)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === updated.id ? updated : mindClutter)
      selectedId = updated.id
      render()
      document.querySelector('#detail-dialog')?.showModal()
    })
  }

  async function saveDetailDialogState() {
    const dialog = document.querySelector('#detail-dialog')
    if (!dialog || !selectedId) return
    const current = selected()
    if (!current) return

    const title = dialog.querySelector('input[name="title"]')?.value ?? current.title
    const content = dialog.querySelector('textarea[name="content"]')?.value ?? current.content
    const weight = Number(dialog.querySelector('select[name="weight"]')?.value ?? current.weight)
    const status = dialog.querySelector('select[name="status"]')?.value ?? current.status

    const updated = updateMindClutter(current, { title, content, weight, status })
    if (updated === current) return

    await withLoading(async () => {
      await repository.save(updated)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === updated.id ? updated : mindClutter)
      selectedId = updated.id
    })
  }

  async function archiveSelected() {
    const current = selected()
    if (!current) return
    const archived = updateMindClutter(current, current.archived
      ? { archived: false, status: current.statusBeforeArchive || 'thought', statusBeforeArchive: null }
      : { archived: true, status: 'archived', statusBeforeArchive: current.status })
    await withLoading(async () => {
      await repository.save(archived)
      mindClutters = mindClutters.map((mindClutter) => mindClutter.id === archived.id ? archived : mindClutter)
      selectedId = null
      render()
    })
    if (!current.archived) showUndo('Clutter gearchiveerd', { type: 'restore', mindClutter: current })
  }

  async function deleteSelected() {
    const id = selectedId
    const deleted = selected()
    await withLoading(async () => {
      await repository.delete(id)
      mindClutters = mindClutters.filter((mindClutter) => mindClutter.id !== id)
      selectedId = null
      if (focusedId === id) focusedId = null
      render()
    })
    if (deleted) showUndo('Clutter verwijderd', { type: 'restore', mindClutter: deleted })
  }

  async function withLoading(task) {
    setLoading(true)
    try { return await task() } finally { setLoading(false) }
  }

  function setLoading(value) {
    isLoading = value
    document.querySelector('.memory-app')?.classList.toggle('is-loading', value)
  }

  async function syncWhenOnline() {
    isOnline = true
    syncMessage = 'Bezig met synchroniseren...'
    render()
    mindClutters = await repository.list({ boardId: activeBoardId, includeArchived: true })
    syncMessage = 'Alles gesynchroniseerd'
    render()
    setTimeout(() => { syncMessage = ''; render() }, 2400)
  }

  function showUndo(label, restore) {
    clearTimeout(undoTimer)
    undoAction = { label, ...restore }
    localStorage.setItem('unclut-undo', JSON.stringify(undoAction))
    undoTimer = setTimeout(() => { undoAction = null; render() }, 8000)
    render()
  }

  async function undoLast() {
    if (!undoAction) return
    const action = undoAction
    clearTimeout(undoTimer)
    undoAction = null
    localStorage.removeItem('unclut-undo')
    await withLoading(async () => {
      const restored = action.mindClutter
      await repository.save(restored)
      if (restored.boardId === activeBoardId) {
        mindClutters = [restored, ...mindClutters.filter((item) => item.id !== restored.id)]
      }
      render()
    })
  }

  function selected() { return mindClutters.find((mindClutter) => mindClutter.id === selectedId) }
  function reportError(error) {
    window.alert(`Er ging iets mis: ${error?.message || 'probeer het opnieuw.'}`)
  }
  function filterMindClutters() {
    const normalizedSearch = searchTerm.trim().toLocaleLowerCase()
    const visibleMindClutters = mindClutters.filter((mindClutter) => showArchived || !mindClutter.archived)
    const sortedMindClutters = [...visibleMindClutters].sort((first, second) => sortMode === 'title'
      ? first.title.localeCompare(second.title)
      : sortMode === 'weight' ? second.weight - first.weight : new Date(second.updatedAt) - new Date(first.updatedAt))
    if (!normalizedSearch) return sortedMindClutters
    return sortedMindClutters.filter((mindClutter) => [mindClutter.title, mindClutter.content, mindClutter.originalContent, ...(mindClutter.actions || []).map((action) => action.text), ...(mindClutter.notes || []).map((note) => typeof note === 'string' ? note : note.text || note.content)].filter(Boolean).join(' ').toLocaleLowerCase().includes(normalizedSearch))
  }
  return { start }
}

function readUndoAction() {
  try {
    const action = JSON.parse(localStorage.getItem('unclut-undo') || 'null')
    return action?.type === 'restore' && action.mindClutter ? action : null
  } catch {
    return null
  }
}

function nodeTemplate(mindClutter) {
  const actionCount = mindClutter.actions.length
  return `<button class="thought-bubble" type="button" data-command="open-detail" data-id="${mindClutter.id}" data-weight="${mindClutter.weight}"><span class="bubble-status">${statusLabels[mindClutter.status]}</span><strong>${escapeHtml(mindClutter.title)}</strong><span class="bubble-footer"><span>${'●'.repeat(mindClutter.weight)}${'○'.repeat(5 - mindClutter.weight)}</span>${actionCount ? `<em>${actionCount} ontwikkeling${actionCount === 1 ? '' : 'en'}</em>` : ''}</span></button>`
}

function mobileClutterTemplate(mindClutter, index) {
  const icon = ['⌂', '▣', '♡', '</>', '◎', '◇', '♧'][index % 7]
  const actionCount = mindClutter.actions.length
  return `<button class="mobile-clutter-card mobile-color-${index % 4}" type="button" data-command="open-detail" data-id="${mindClutter.id}"><span class="mobile-clutter-icon" aria-hidden="true">${icon}</span><span class="mobile-clutter-copy"><strong>${escapeHtml(mindClutter.title)}</strong><small>${actionCount || 0} ${actionCount === 1 ? 'clutter' : 'clutters'}</small></span><span class="mobile-clutter-arrow" aria-hidden="true">›</span></button>`
}

function emptyTemplate() {
  return `<div class="empty-space"><span aria-hidden="true">○</span><h3>Hier mag het rommelen.</h3><p>Een clutter is geen taak. Alleen iets dat je niet in je hoofd wilt laten rondzingen.</p><button type="button" class="text-action" data-command="open-capture">Leg je eerste clutter vast</button></div>`
}

function emptyMapTemplate() {
  return `<section class="mindmap-empty"><div><p>VISUEEL WERKGEHEUGEN</p><h2>Clutters</h2><span>Leg een losse clutter vast.</span><button type="button" class="add-thought" data-command="open-capture">+ Eerste clutter</button></div></section>`
}

function searchEmptyTemplate(searchTerm) {
  return `<section class="mindmap-empty"><div><p>GEEN RESULTATEN</p><h2>Geen match</h2><span>Geen clutter-titel bevat “${escapeHtml(searchTerm)}”.</span></div></section>`
}

function captureTemplate() {
  return `<dialog id="capture-dialog" class="capture-dialog"><form id="capture-form"><div class="capture-head"><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></div><h2>Wat speelt er door je hoofd?</h2><textarea name="content" placeholder="Typ meerdere clutters, gescheiden met een puntkomma..."></textarea><p class="capture-hint">Gebruik <strong>;</strong> tussen clutters. Zeg bij inspreken “nieuwe clutter” of “volgende clutter”.</p><div class="speech-row"><button type="button" class="speech-button" data-command="toggle-speech" aria-pressed="false"><span class="mic" aria-hidden="true">🎙</span><span class="speech-button-label">Spreek je clutters in</span></button><p id="speech-message" aria-live="polite">Je kunt typen of inspreken.</p></div><div class="capture-actions"><button type="button" class="text-action" data-command="close-dialog">Nog niet</button><button class="save-thought" type="submit">Bewaar alle clutters</button></div></form></dialog>`
}

function boardTemplate() {
  return `<dialog id="board-dialog" class="capture-dialog"><form id="board-form"><div class="capture-head"><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></div><h2>Maak een bord</h2><label class="board-name-field">Naam van het bord<input name="name" type="text" maxlength="100" required placeholder="Bijvoorbeeld: Werk"></label><div class="capture-actions"><button type="button" class="text-action" data-command="close-dialog">Annuleren</button><button class="save-thought" type="submit">Bord aanmaken</button></div></form></dialog>`
}

function connectionTemplate(mindClutter, mindClutters) {
  if (!mindClutter) return ''
  const clutterLinks = (mindClutter.links || []).filter((link) => link?.kind !== 'development')
  const connectedIds = new Set(clutterLinks.map((link) => link?.targetId).filter(Boolean))
  const connected = mindClutters.filter((item) => connectedIds.has(item.id))
  const options = mindClutters.filter((item) => item.id !== mindClutter.id && !connectedIds.has(item.id))
  return `<section class="developments connections"><div><h3>Verbonden clutters</h3></div>${connected.length ? `<ul>${connected.map((item) => `<li><span>${escapeHtml(item.title)}</span><button type="button" data-command="remove-connection" data-id="${item.id}" aria-label="Verwijder verbinding met ${escapeHtml(item.title)}">×</button></li>`).join('')}</ul>` : '<p class="quiet">Nog geen verbonden clutters.</p>'}<form id="connect-form" class="add-development"><select name="targetId"><option value="">Kies een clutter</option>${options.map((item) => `<option value="${item.id}">${escapeHtml(item.title)}</option>`).join('')}</select><button type="submit">Verbind</button></form></section>`
}

function detailTemplate(mindClutter) {
  if (!mindClutter) return ''
  const original = mindClutter.originalContent || mindClutter.content
  const actions = mindClutter.actions.map((action) => `<li class="${action.state === 'done' ? 'is-done' : ''}"><button type="button" data-command="toggle-action" data-action-id="${action.id}" aria-label="Markeer ${escapeHtml(action.text)} als ${action.state === 'done' ? 'onafgerond' : 'gedaan'}">${action.state === 'done' ? '✓' : '○'}</button><span class="development-name">${escapeHtml(action.text)}</span><button type="button" class="edit-development" data-command="edit-action" data-action-id="${action.id}" aria-label="Bewerk ontwikkeling ${escapeHtml(action.text)}" title="Bewerk ontwikkeling">✎</button><button type="button" class="delete-development" data-command="delete-action" data-action-id="${action.id}" aria-label="Verwijder ontwikkeling ${escapeHtml(action.text)}">×</button></li>`).join('') || '<li class="quiet">Nog geen ontwikkelingen. Dat is helemaal prima.</li>'
  return `<dialog id="detail-dialog" class="detail-dialog"><div class="detail-shell"><header class="detail-header"><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></header><section class="detail-title"><label>Titel<input name="title" value="${escapeHtml(mindClutter.title)}" aria-label="Titel van de clutter"></label></section><section class="thought-controls"><label>Mentale ruimte<select name="weight">${[1, 2, 3, 4, 5].map((weight) => `<option value="${weight}" ${mindClutter.weight === weight ? 'selected' : ''}>${weight} - ${weightLabel(weight)}</option>`).join('')}</select></label><label>Fase<select name="status">${Object.entries(statusLabels).filter(([status]) => status !== 'archived').map(([status, label]) => `<option value="${status}" ${mindClutter.status === status ? 'selected' : ''}>${label}</option>`).join('')}</select></label></section><section class="thought-body"><label>Clutter<textarea name="content">${escapeHtml(mindClutter.content)}</textarea></label>${original !== mindClutter.content ? `<p class="original-text"><span>Oorspronkelijk vastgelegd</span>${escapeHtml(original)}</p>` : ''}</section><section class="developments"><div><h3>Ontwikkelingen</h3></div><ul>${actions}</ul><form id="action-form" class="add-development"><input name="action" placeholder="Een ontwikkeling, ontdekking of mogelijke stap"><button type="submit">Voeg toe</button></form></section><section class="thought-actions"><button class="archive-button" type="button" data-command="archive">Archiveer deze clutter</button><button class="delete-mind-clutter" type="button" data-command="delete-mind-clutter">Verwijder permanent</button></section></div></dialog>`
}

function developmentTemplate(development, owner, mindClutters) {
  const items = development.items.map((item) => `<li class="development-detail-item"><select data-item-kind data-item-id="${escapeHtml(item.id)}" aria-label="Type">${item.kind === 'direction' ? '<option value="question">Vraag</option><option value="direction" selected>Richting</option>' : '<option value="question" selected>Vraag</option><option value="direction">Richting</option>'}</select><input data-development-item data-item-id="${escapeHtml(item.id)}" value="${escapeHtml(item.text)}" aria-label="Vraag of richting"><button type="button" class="delete-development" data-command="remove-development-item" data-item-id="${escapeHtml(item.id)}" aria-label="Verwijder vraag of richting">×</button></li>`).join('')
  return `<dialog id="development-dialog" class="capture-dialog development-dialog"><form id="development-form"><div class="capture-head"><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></div><label class="board-name-field">Ontwikkeling<input name="development-title" value="${escapeHtml(development.text)}" required></label><section class="development-details"><h3>Vragen en richtingen</h3>${items ? `<ul>${items}</ul>` : '<p class="quiet">Voeg een vraag of richting toe om deze ontwikkeling verder te verkennen.</p>'}<div id="development-item-form" class="add-development"><select name="kind" aria-label="Type"><option value="question">Vraag</option><option value="direction">Richting</option></select><input name="text" placeholder="Bijvoorbeeld: Wat wil ik onderzoeken?" aria-label="Nieuwe vraag of richting"><button type="button" data-command="add-development-item">Voeg toe</button></div></section>${developmentConnectionsTemplate(development, owner, mindClutters)}<div class="capture-actions"><button type="button" class="text-action" data-command="close-dialog">Annuleren</button><button class="save-thought" type="submit">Bewaar ontwikkeling</button></div></form></dialog>`
}

function developmentConnectionsTemplate(development, owner, mindClutters) {
  const relations = mindClutters.flatMap((mindClutter) => (mindClutter.links || [])
    .filter((link) => link?.kind === 'development' && (
      (link.sourceOwnerId === owner.id && link.sourceId === development.actionId) ||
      (link.targetType === 'development' && link.targetOwnerId === owner.id && link.targetId === development.actionId)
    ))
    .map((link) => {
      const outgoing = link.sourceOwnerId === owner.id && link.sourceId === development.actionId
      const targetType = outgoing ? link.targetType : 'development'
      const targetOwnerId = outgoing ? link.targetOwnerId : link.sourceOwnerId
      const targetId = outgoing ? link.targetId : link.sourceId
      const targetOwner = mindClutters.find((item) => item.id === targetOwnerId)
      const target = targetType === 'clutter'
        ? targetOwner
        : targetOwner?.actions.find((action) => action.id === targetId)
      if (!target) return ''
      const label = targetType === 'clutter'
        ? `Clutter: ${target.title}`
        : developmentConnectionLabel(targetOwner, target)
      return `<li><span>${escapeHtml(label)}</span><button type="button" data-command="remove-development-connection" data-link-id="${escapeHtml(link.id)}" aria-label="Verwijder verbinding met ${escapeHtml(label)}">×</button></li>`
    }).filter(Boolean))
  const existing = new Set()
  for (const mindClutter of mindClutters) {
    for (const link of mindClutter.links || []) {
      if (link?.kind !== 'development') continue
      const source = `${link.sourceOwnerId}:development:${link.sourceId}`
      const target = `${link.targetOwnerId}:${link.targetType}:${link.targetId}`
      existing.add([source, target].sort().join('|'))
    }
  }
  const sourceKey = `${owner.id}:development:${development.actionId}`
  const clutterOptions = mindClutters
    .filter((item) => item.id !== owner.id && !existing.has([sourceKey, `${item.id}:clutter:${item.id}`].sort().join('|')))
    .map((item) => `<option value="clutter:${escapeHtml(item.id)}">Clutter: ${escapeHtml(item.title)}</option>`)
    .join('')
  const actionOptions = mindClutters.flatMap((item) => item.actions
    .filter((action) => !(item.id === owner.id && action.id === development.actionId) &&
      !existing.has([sourceKey, `${item.id}:development:${action.id}`].sort().join('|')))
    .map((action) => `<option value="development:${escapeHtml(item.id)}:${escapeHtml(action.id)}">${escapeHtml(developmentConnectionLabel(item, action))}</option>`))
    .join('')
  return `<section class="development-details development-connections"><h3>Verbindingen</h3>${relations.length ? `<ul>${relations.join('')}</ul>` : '<p class="quiet">Deze ontwikkeling is nog nergens mee verbonden.</p>'}<div id="connect-development-form" class="add-development"><select name="targetId"><option value="">Verbind met een clutter of ontwikkeling</option>${clutterOptions}${actionOptions}</select><button type="button" data-command="connect-development">Verbind</button></div></section>`
}

function legacyDetailTemplateV3(mindClutter) {
  if (!mindClutter) return ''
  const original = mindClutter.originalContent || mindClutter.content
  return `<dialog id="detail-dialog" class="detail-dialog"><div class="detail-shell"><header class="detail-header"><div><p>JOUW FART</p><input class="detail-title" name="title" value="${escapeHtml(mindClutter.title)}" aria-label="Titel van de clutter"></div><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></header><section class="thought-controls"><label>Mentale ruimte<select name="weight">${[1, 2, 3, 4, 5].map((weight) => `<option value="${weight}" ${mindClutter.weight === weight ? 'selected' : ''}>${weight} - ${weightLabel(weight)}</option>`).join('')}</select></label><label>Fase<select name="status">${Object.entries(statusLabels).filter(([status]) => status !== 'archived').map(([status, label]) => `<option value="${status}" ${mindClutter.status === status ? 'selected' : ''}>${label}</option>`).join('')}</select></label></section><section class="thought-body"><label>Fart<textarea name="content">${escapeHtml(mindClutter.content)}</textarea></label>${original !== mindClutter.content ? `<p class="original-text"><span>Oorspronkelijk vastgelegd</span>${escapeHtml(original)}</p>` : ''}</section><section class="developments"><div><h3>Ontwikkelingen</h3></div><ul>${mindClutter.actions.map((action) => `<li class="${action.state === 'done' ? 'is-done' : ''}"><button type="button" data-command="toggle-action" data-action-id="${action.id}" aria-label="Markeer ${escapeHtml(action.text)} als ${action.state === 'done' ? 'onafgerond' : 'gedaan'}">${action.state === 'done' ? '✓' : '○'}</button><input class="development-input" name="development" data-action-id="${action.id}" value="${escapeHtml(action.text)}" aria-label="Bewerk ontwikkeling"><button type="button" class="delete-development" data-command="delete-action" data-action-id="${action.id}" aria-label="Verwijder ontwikkeling ${escapeHtml(action.text)}">×</button></li>`).join('') || '<li class="quiet">Nog geen ontwikkelingen. Dat is helemaal prima.</li>'}</ul><form id="action-form" class="add-development"><input name="action" placeholder="Een ontwikkeling, ontdekking of mogelijke stap"><button type="submit">Voeg toe</button></form></section><section class="thought-actions"><button class="archive-button" type="button" data-command="archive">Archiveer deze clutter</button><button class="delete-mind-clutter" type="button" data-command="delete-mind-clutter">Verwijder permanent</button></section></div></dialog>`
}

function legacyDetailTemplateV2(mindClutter) {
  if (!mindClutter) return ''
  const original = mindClutter.originalContent || mindClutter.content
  return `<dialog id="detail-dialog" class="detail-dialog"><div class="detail-shell"><header class="detail-header"><div><p>JOUW GEDACHTE</p><input class="detail-title" name="title" value="${escapeHtml(mindClutter.title)}" aria-label="Titel van de gedachte"></div><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></header><section class="thought-controls"><label>Mentale ruimte<select name="weight">${[1, 2, 3, 4, 5].map((weight) => `<option value="${weight}" ${mindClutter.weight === weight ? 'selected' : ''}>${weight} - ${weightLabel(weight)}</option>`).join('')}</select></label><label>Fase<select name="status">${Object.entries(statusLabels).filter(([status]) => status !== 'archived').map(([status, label]) => `<option value="${status}" ${mindClutter.status === status ? 'selected' : ''}>${label}</option>`).join('')}</select></label></section><section class="thought-body"><label>Gedachte<textarea name="content">${escapeHtml(mindClutter.content)}</textarea></label>${original !== mindClutter.content ? `<p class="original-text"><span>Oorspronkelijk vastgelegd</span>${escapeHtml(original)}</p>` : ''}</section><section class="developments"><div><h3>Ontwikkelingen</h3></div><ul>${mindClutter.actions.map((action) => `<li class="${action.state === 'done' ? 'is-done' : ''}"><button type="button" data-command="toggle-action" data-action-id="${action.id}" aria-label="Markeer ${escapeHtml(action.text)} als ${action.state === 'done' ? 'onafgerond' : 'gedaan'}">${action.state === 'done' ? '✓' : '○'}</button><input class="development-input" name="development" data-action-id="${action.id}" value="${escapeHtml(action.text)}" aria-label="Bewerk ontwikkeling"><button type="button" class="delete-development" data-command="delete-action" data-action-id="${action.id}" aria-label="Verwijder ontwikkeling ${escapeHtml(action.text)}">×</button></li>`).join('') || '<li class="quiet">Nog geen ontwikkelingen. Dat is helemaal prima.</li>'}</ul><form id="action-form" class="add-development"><input name="action" placeholder="Een ontwikkeling, ontdekking of mogelijke stap"><button type="submit">Voeg toe</button></form></section><section class="thought-actions"><button class="archive-button" type="button" data-command="archive">Archiveer deze gedachte</button><button class="delete-mind-clutter" type="button" data-command="delete-mind-clutter">Verwijder permanent</button></section></div></dialog>`
}

function legacyDetailTemplate(mindClutter) {
  if (!mindClutter) return ''
  const original = mindClutter.originalContent || mindClutter.content
  return `<dialog id="detail-dialog" class="detail-dialog"><div class="detail-shell"><header class="detail-header"><div><p>JOUW GEDACHTE</p><h2>${escapeHtml(mindClutter.title)}</h2></div><button type="button" class="icon-button" data-command="close-dialog" aria-label="Sluiten">×</button></header><section class="thought-body"><label>Gedachte<textarea name="content">${escapeHtml(mindClutter.content)}</textarea></label>${original !== mindClutter.content ? `<p class="original-text"><span>Oorspronkelijk vastgelegd</span>${escapeHtml(original)}</p>` : ''}</section><section class="developments"><div><h3>Ontwikkelingen</h3></div><ul>${mindClutter.actions.map((action) => `<li class="${action.state === 'done' ? 'is-done' : ''}"><button type="button" data-command="toggle-action" data-action-id="${action.id}" aria-label="Markeer ${escapeHtml(action.text)} als ${action.state === 'done' ? 'onafgerond' : 'gedaan'}">${action.state === 'done' ? '✓' : '○'}</button><input class="development-input" name="development" data-action-id="${action.id}" value="${escapeHtml(action.text)}" aria-label="Bewerk ontwikkeling"><button type="button" class="delete-development" data-command="delete-action" data-action-id="${action.id}" aria-label="Verwijder ontwikkeling ${escapeHtml(action.text)}">×</button></li>`).join('') || '<li class="quiet">Nog geen ontwikkelingen. Dat is helemaal prima.</li>'}</ul><form id="action-form" class="add-development"><input name="action" placeholder="Een ontwikkeling, ontdekking of mogelijke stap"><button type="submit">Voeg toe</button></form></section><details class="thought-settings"><summary>Meer over deze gedachte</summary><div><label>Titel<input name="title" value="${escapeHtml(mindClutter.title)}"></label><label>Mentale ruimte<select name="weight">${[1, 2, 3, 4, 5].map((weight) => `<option value="${weight}" ${mindClutter.weight === weight ? 'selected' : ''}>${weight} - ${weightLabel(weight)}</option>`).join('')}</select></label><label>Fase<select name="status">${Object.entries(statusLabels).filter(([status]) => status !== 'archived').map(([status, label]) => `<option value="${status}" ${mindClutter.status === status ? 'selected' : ''}>${label}</option>`).join('')}</select></label><button class="archive-button" type="button" data-command="archive">Archiveer deze gedachte</button><button class="delete-mind-clutter" type="button" data-command="delete-mind-clutter">Verwijder permanent</button></div></details></div></dialog>`
}

function weightLabel(weight) { return ['Nauwelijks aanwezig', 'Merkbaar', 'Belangrijk', 'Veel druk', 'Steeds aanwezig'][weight - 1] }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]) }