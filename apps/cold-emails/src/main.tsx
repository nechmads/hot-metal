import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './app'
import { typedEarly } from './lib/draft'
import '@fontsource-variable/gabarito/wght.css'
import '@fontsource-variable/schibsted-grotesk/wght.css'
import './styles.css'

const root = document.getElementById('root')!
const app = (
  <StrictMode>
    <App />
  </StrictMode>
)
// The landing's text is already in its page (scripts/prerender.mjs), and on a slow connection so may be the visitor's email.
if (root.firstElementChild && window.location.pathname === '/') {
  for (const name of Object.keys(typedEarly) as (keyof typeof typedEarly)[]) typedEarly[name] = root.querySelector<HTMLInputElement>(`form [name=${name}]`)?.value ?? ''
  hydrateRoot(root, app)
} else createRoot(root).render(app)
