/** Puts the landing page's text into its HTML file, after both builds. */
import { readFile, writeFile } from 'node:fs/promises'

const page = new URL('../dist/client/index.html', import.meta.url)
const { render } = await import(new URL('../dist/prerender/prerender.js', import.meta.url).href)
const html = await readFile(page, 'utf8')
if (!html.includes('<!--landing-->')) throw new Error('dist/client/index.html has no place for the landing')
await writeFile(page, html.replace('<!--landing-->', () => render()))
console.log('The landing is in index.html')
