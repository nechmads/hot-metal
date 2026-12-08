import { Link } from "react-router";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { Check } from "@/marketing/icons";

const HOW_IT_HELPS = [
  "Pick topics and a schedule you can sustain.",
  "Scout researches the web and brings you fresh ideas and angles.",
  "Write by talking to a professional writer agent (with your style).",
  "Publish manually or enable auto-mode when you’re confident.",
  "Run multiple publications, with RSS/Atom feeds for distribution.",
];

const BUILDER_NOTES = [
  {
    title: "Founder story",
    body: "I’ve built and scaled products for years — and content was always the thing I ‘meant to do’ but never stuck to.",
  },
  {
    title: "Obsessed with signal",
    body: "If you’re going to write consistently, you need great inputs. Scout exists so you don’t drown in tabs.",
  },
  {
    title: "Own your output",
    body: "Your content should be portable. Feeds and exports matter, because platforms come and go.",
  },
];

export function AboutPage() {
  return (
    <MarketingLayout>
      <div className="pg">
        <header className="pg-head">
          <h1>About Hot Metal</h1>
        </header>

        <div className="pg-body">
          <img
            src="/images/hotmetas-press-machine.jpg"
            alt="A hot metal press machine."
            className="about-img"
            loading="eager"
          />

          <section className="pg-sec" aria-label="Why Hot Metal exists">
            <p className="pg-p">
              Hot Metal was built out of a personal need: I’m a serial
              entrepreneur, I work long hours, and I never managed to keep a
              consistent content habit — even though I knew it mattered for brand,
              trust, and momentum.
            </p>
            <p className="pg-p">
              So I built the thing I wanted: a content engine that helps you show
              up consistently with high-quality posts — with a human in the loop,
              or fully automated when you’re ready.
            </p>
            <p className="about-sign">— Shahar Nechmad, Hot Metal Founder</p>
          </section>

          <section className="pg-sec">
            <h2>The problem we’re solving</h2>
            <p className="pg-p">
              Writing one great post isn’t the hard part. Writing consistently —
              while running a company, shipping product, and living a life — is
              the hard part.
            </p>
            <p className="pg-p">
              Hot Metal is designed around a simple idea: consistency builds
              authority, and authority compounds.
            </p>
          </section>

          <section className="pg-sec">
            <h2>How Hot Metal helps</h2>
            <ul className="pg-list">
              {HOW_IT_HELPS.map((line) => (
                <li key={line}><Check />{line}</li>
              ))}
            </ul>
          </section>

          <section className="pg-sec">
            <h2>Built by a builder</h2>
            <p className="pg-p">
              A bit of context, since you’re trusting us with your words.
            </p>
            <div className="trio">
              {BUILDER_NOTES.map((note) => (
                <div key={note.title}>
                  <h3>{note.title}</h3>
                  <p>{note.body}</p>
                </div>
              ))}
            </div>
            <div className="person">
              <div>
                <b>Shahar Nechmad</b>
                <small>Serial entrepreneur · “Hacking in AI” · San Francisco</small>
              </div>
              <a
                href="https://linkedin.com/in/nechmad"
                target="_blank"
                rel="noreferrer"
                className="btn btn-s sm"
              >
                LinkedIn
              </a>
            </div>
          </section>

          <section className="pg-cta">
            <h2 className="pg-h2">Want to try it?</h2>
            <p className="pg-p">
              Sign up free and start publishing. If Hot Metal can save you one
              Sunday night of “I should really post more,” it’s already worth it.
            </p>
            <div className="cta-row">
              <Link to="/sign-up" className="btn btn-p lg">
                Start writing free
              </Link>
              <Link to="/faq" className="link">
                Read the FAQ
              </Link>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  );
}
