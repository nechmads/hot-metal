import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { App } from './app'

/** The landing as HTML, for search engines and for the moment before the script runs. */
export const render = (): string =>
  renderToString(
    <StrictMode>
      <App />
    </StrictMode>,
  )
