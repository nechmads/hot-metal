import { Link } from 'react-router'
import { Brand, NAV_ITEMS } from './MarketingNav'

const MORE_LINKS = [
  { label: 'FAQ', to: '/faq' },
  { label: 'About', to: '/about' },
]

export function MarketingFooter() {
  return (
    <footer className="foot">
      <div className="wrap foot-in">
        <div>
          <Brand />
          <p className="copy">© 2026 Hot Metal</p>
        </div>
        <nav aria-label="Footer">
          {[...NAV_ITEMS, ...MORE_LINKS].map((item) => (
            <Link key={item.to} to={item.to}>{item.label}</Link>
          ))}
          <a href="/vs/substack">Compare Substack</a>
          <a href="/vs/chatgpt">Compare ChatGPT</a>
          <a href="https://docs.hotmetalapp.com" target="_blank" rel="noopener noreferrer">Docs</a>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
        </nav>
      </div>
    </footer>
  )
}
