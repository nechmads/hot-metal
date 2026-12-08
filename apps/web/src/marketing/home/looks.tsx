/**
 * The eight blog looks, each as one readable slice of a real Hot Metal blog
 * front page (decorative: screen readers get only the look's name).
 */
import type { ReactNode } from 'react'

const LEAD = 'I priced my first product at $9 a month because I was scared of the word no. It took a year, and one blunt customer, to learn that cheap wasn’t kind; it was just quiet.'
const TOY = 'She ran a bookkeeping practice and told me the price made the product feel like a toy. Nobody had complained about $9. Nobody had been excited about it either.'
const RAISED = 'When I raised it to $29, two people left and the rest finally started to care.'
const TITLE = 'What I got wrong about pricing my first product'
const TAGLINE = 'Maya Okafor on building small, profitable things'

export const LOOKS: Array<{ name: string; slice: ReactNode }> = [
  {
    name: 'Starter',
    slice: (
      <div className="sl sl-starter" aria-hidden="true">
        <div className="hd"><b>Field Notes</b><span>Archive · About · RSS</span></div>
        <p className="dt">September 2 · 6 min read</p>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD}</p>
        <p className="p">{TOY}</p>
      </div>
    ),
  },
  {
    name: 'Editorial',
    slice: (
      <div className="sl sl-editorial" aria-hidden="true">
        <p className="mast">Field Notes</p>
        <p className="tg">{TAGLINE}</p>
        <div className="rl" />
        <p className="eb">Essay · September 2</p>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD}</p>
        <p className="p">{TOY} {RAISED}</p>
      </div>
    ),
  },
  {
    name: 'Bold',
    slice: (
      <div className="sl sl-bold" aria-hidden="true">
        <div className="hd"><i>F</i><b>Field Notes</b><span className="nv"><span>Home</span><span>RSS</span></span></div>
        <div className="bd">
          <em>// Featured</em>
          <p className="h">{TITLE}</p>
          <p className="p">{LEAD}</p>
          <p className="p">{TOY}</p>
        </div>
      </div>
    ),
  },
  {
    name: 'Press Machine',
    slice: (
      <div className="sl sl-press" aria-hidden="true">
        <div className="rule" />
        <p className="mast">Field Notes</p>
        <p className="tg">{TAGLINE}</p>
        <div className="dl"><span>No. 41 · Sunday</span><span>Front page · Archive · Subscribe</span></div>
        <em className="eb">01 · Lead story</em>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD} {TOY} {RAISED}</p>
      </div>
    ),
  },
  {
    name: 'One Signal',
    slice: (
      <div className="sl sl-signal" aria-hidden="true">
        <div className="hd">
          <div><b>Field Notes</b><span>{TAGLINE}</span></div>
          <span className="nv"><i>■ Home</i><span>Archive</span><span>Subscribe</span></span>
        </div>
        <p className="meta">■ Issue 41 · Sunday</p>
        <em>■ 001 / Lead dispatch</em>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD}</p>
        <p className="p">{TOY}</p>
      </div>
    ),
  },
  {
    name: 'Cover Stock',
    slice: (
      <div className="sl sl-cover" aria-hidden="true">
        <div className="hd"><b>Field Notes</b><span>{TAGLINE}</span><span className="nv">Shelf · About</span></div>
        <div className="grid">
          <div className="cov">
            <div className="ch"><span>Field Notes</span><span>No. 41</span></div>
            <em>Lead</em>
            <p className="h">{TITLE}</p>
          </div>
          <p className="p">{LEAD} She ran a bookkeeping practice and told me the price made the product feel like a toy.</p>
        </div>
      </div>
    ),
  },
  {
    name: 'Horizon',
    slice: (
      <div className="sl sl-horizon" aria-hidden="true">
        <div className="hd"><b>Field Notes</b><span className="tg">{TAGLINE}</span><span className="nv">Archive · About</span></div>
        <div className="tl">
          <div><small>February</small><strong>02</strong></div>
          <div><small>March</small><strong>03</strong></div>
          <div><small>September</small><strong>09</strong></div>
        </div>
        <span className="axis"><span className="flag" /></span>
        <small className="rd">Sep 2 · 9 min read</small>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD}</p>
        <p className="p">{TOY}</p>
      </div>
    ),
  },
  {
    name: 'Poster',
    slice: (
      <div className="sl sl-poster" aria-hidden="true">
        <small>september 2 · 9 min read</small>
        <p className="h">{TITLE}</p>
        <p className="p">{LEAD}</p>
        <div className="side"><b>Field Notes</b> · Maya Okafor</div>
      </div>
    ),
  },
]
