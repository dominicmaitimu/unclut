import './modern.css'
import './mindmap.css'
import './auth.css'
import './typography.css'
import './form.css'
import { createApp } from './app/app.js'
import { MindClutterRepository } from './repositories/mind-clutter-repository.js'
import { BrowserSpeechProvider } from './services/speech/browser-speech-provider.js'

const app = createApp({
  repository: new MindClutterRepository(),
  speechProvider: new BrowserSpeechProvider(),
})

async function startApp() {
  await navigator.storage?.persist?.()
  try {
    await app.start()
  } catch (error) {
    renderMessage(`De gegevens konden niet worden geladen: ${error?.message || 'onbekende fout'}`)
  }
}

function renderMessage(message) {
  document.querySelector('#app').innerHTML = `<main class="auth-shell"><section class="auth-card"><h1>UnClut</h1><p>${escapeHtml(message)}</p></section></main>`
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character])
}

startApp()

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js'))
}
