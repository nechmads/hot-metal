import { Link } from "react-router";
import { MarketingLayout } from "@/marketing/MarketingLayout";
import { FaqMark } from "@/marketing/icons";

type Faq = {
  question: string;
  answer: React.ReactNode;
};

type FaqSection = {
  id: string;
  title: string;
  description?: string;
  faqs: Faq[];
};

export function FaqPage() {
  const sections: FaqSection[] = [
    {
      id: "product",
      title: "Product & workflow",
      description: "What Hot Metal is, and how people actually use it.",
      faqs: [
        {
          question: "What is Hot Metal?",
          answer: (
            <>
              Hot Metal helps you generate quality content consistently: you set
              topics and a cadence, Scout brings fresh ideas, and you write
              posts by talking to a writer agent in a focused workspace.
            </>
          ),
        },
        {
          question: "What’s the typical workflow?",
          answer: (
            <ol>
              <li>Create a publication (or several).</li>
              <li>Add the topics you want to be known for.</li>
              <li>Set a Scout schedule and (optional) auto-mode.</li>
              <li>
                Review ideas → promote one → write in a session → publish.
              </li>
            </ol>
          ),
        },
        {
          question: "Do I need a blog to use it?",
          answer: (
            <>
              No. Write without one and copy the finished story anywhere. You
              can start a blog any time; topics, Autopilot schedules and feeds
              live under a blog.
            </>
          ),
        },
      ],
    },
    {
      id: "scout",
      title: "Scout & ideas",
      description: "Where the ideas come from, and how to control them.",
      faqs: [
        {
          question: "What does Scout do?",
          answer: (
            <>
              Scout researches the web for your topics on a schedule (or on
              demand) and generates a list of fresh ideas with angles,
              summaries, and source links.
            </>
          ),
        },
        {
          question: "Can I choose when Scout runs?",
          answer: (
            <>
              Yep. You can run Scout manually, or set a schedule per publication
              (daily, multiple times per day, or every N days) with timezone
              support.
            </>
          ),
        },
        {
          question: "How do topics affect Scout?",
          answer: (
            <>
              Topics are your “authority targets.” Each topic can be
              active/inactive and has a priority. Scout uses your active topics
              to find relevant news and generate ideas.
            </>
          ),
        },
        {
          question:
            "What are idea statuses (New / Reviewed / Promoted / Dismissed)?",
          answer: (
            <>
              They help you triage. Promoting an idea creates a writing session
              seeded with that idea’s context so the writer agent can start
              drafting immediately.
            </>
          ),
        },
      ],
    },
    {
      id: "writing",
      title: "Writing, voice, and styles",
      description: "How the writer agent works — and how you keep your voice.",
      faqs: [
        {
          question: "How do I write a post?",
          answer: (
            <>
              You write in a session. The workspace is split into chat + draft,
              so you can brainstorm and revise via conversation while the draft
              updates in real time.
            </>
          ),
        },
        {
          question: "Can the writer match my tone and voice?",
          answer: (
            <>
              Yes. You can pick a Writing Style for a publication or session.
              Styles can be written manually as a prompt, or learned from a URL
              to approximate an existing writing voice.
            </>
          ),
        },
        {
          question: "Do you have version history?",
          answer: (
            <>
              Drafts are versioned inside a session. You can switch versions and
              copy the current draft from the draft panel.
            </>
          ),
        },
      ],
    },
    {
      id: "publishing",
      title: "Publishing & automation",
      description:
        "Human-in-the-loop vs. auto-mode, plus what publishing looks like today.",
      faqs: [
        {
          question: "Is Hot Metal fully automated?",
          answer: (
            <>
              It can be. Most people start human-in-the-loop (ideas + drafting
              help, then review and publish). When you’re ready, auto-mode can
              run parts of the pipeline on your schedule.
            </>
          ),
        },
        {
          question: "Do I control what gets published?",
          answer: (
            <>
              Always. In manual mode, nothing publishes without you clicking
              Publish. Auto-mode is opt-in per publication.
            </>
          ),
        },
        {
          question: "What fields can I set at publish time?",
          answer: (
            <>
              Slug, author, tags, excerpt, and hook. The app can also generate
              hook/excerpt/tags for you when you open the publish modal.
            </>
          ),
        },
        {
          question: "Can I publish to LinkedIn?",
          answer: (
            <>
              Yes, if you connect LinkedIn in Settings. Then you can choose to
              also publish to LinkedIn when publishing a post.
            </>
          ),
        },
      ],
    },
    {
      id: "publications",
      title: "Publications & blogs",
      description: "Multi-publication support and how it’s organized.",
      faqs: [
        {
          question: "Can I manage multiple publications and blogs?",
          answer: (
            <>
              Yes. Publications have their own topics, schedules, and writing
              styles — and you can publish a draft to one or multiple
              publications.
            </>
          ),
        },
        {
          question: "Can I publish the same post to multiple publications?",
          answer: (
            <>
              Yes. In the publish modal you can select multiple publications and
              publish the draft to all of them.
            </>
          ),
        },
      ],
    },
    {
      id: "feeds",
      title: "Ownership, feeds, and export",
      description: "Your content, your distribution.",
      faqs: [
        {
          question: "Do I get RSS/Atom feeds?",
          answer: (
            <>
              Yes. Each publication can expose RSS and Atom feeds. You’ll find
              the feed links on the publication home page (and you can enable
              partial vs full-content feeds in settings).
            </>
          ),
        },
        {
          question: "Do I own my content?",
          answer: (
            <>
              Yes — you own what you write. We store your drafts and published
              posts so the product can work, and you can always copy your drafts
              out of the app.
            </>
          ),
        },
        {
          question: "Can I export all my content?",
          answer: (
            <>
              Today: you can copy drafts from the editor and use RSS/Atom feeds
              for published posts. Bulk export is planned.
            </>
          ),
        },
      ],
    },
    {
      id: "privacy",
      title: "Privacy & security",
      description: "The serious stuff (kept short and human-readable).",
      faqs: [
        {
          question: "How is authentication handled?",
          answer: (
            <>
              We use Clerk for authentication. Protected pages require sign-in,
              and your publications and sessions are scoped to your account.
            </>
          ),
        },
        {
          question: "Is my writing sent to third-party services?",
          answer: (
            <>
              Yes — the writer agent and Scout rely on external AI/research
              services to generate drafts and ideas. If you’re writing something
              that shouldn’t leave your laptop, don’t paste it into an AI tool
              (including ours).
            </>
          ),
        },
        {
          question: "What happens when I connect LinkedIn?",
          answer: (
            <>
              You explicitly authorize LinkedIn via OAuth. You can disconnect at
              any time in Settings, which removes the saved connection for your
              account.
            </>
          ),
        },
      ],
    },
    {
      id: "access",
      title: "Access, pricing, and rollout",
      description: "How to get in (and what to expect).",
      faqs: [
        {
          question: "How do I get access?",
          answer: <>Sign up for free and start publishing right away.</>,
        },
        {
          question: "Is there pricing information?",
          answer: (
            <>
              Hot Metal is free to start. We’ll introduce paid plans as we add
              more advanced features.
            </>
          ),
        },
      ],
    },
  ];

  return (
    <MarketingLayout>
      <div className="pg">
        <header className="pg-head">
          <h1>FAQ</h1>
          <p className="sub">
            The most common questions about consistency, Scout, the writer
            agent, publishing, feeds, and privacy. If you’re wondering it,
            someone else already asked it — loudly.
          </p>
          <nav className="chips" aria-label="FAQ sections">
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>
        </header>

        <div className="pg-body pg-narrow">
          {sections.map((section) => (
            <section key={section.id} id={section.id} className="pg-sec">
              <h2>{section.title}</h2>
              {section.description ? (
                <p className="pg-p">{section.description}</p>
              ) : null}
              <div className="qa">
                {section.faqs.map((faq) => (
                  <FaqItem
                    key={faq.question}
                    question={faq.question}
                    answer={faq.answer}
                  />
                ))}
              </div>
            </section>
          ))}

          <section className="pg-cta">
            <h2 className="pg-h2">Ready to get started?</h2>
            <p className="pg-p">
              Sign up free and start building your content engine today.
              Consistency loves company.
            </p>
            <div className="cta-row">
              <Link to="/sign-up" className="btn btn-p lg">
                Start writing free
              </Link>
              <Link to="/" className="link">
                Back to home
              </Link>
            </div>
          </section>
        </div>
      </div>
    </MarketingLayout>
  );
}

function FaqItem({
  question,
  answer,
}: {
  question: string;
  answer: React.ReactNode;
}) {
  return (
    <details>
      <summary>
        {question}
        <FaqMark />
      </summary>
      <div className="qa-a">{answer}</div>
    </details>
  );
}
