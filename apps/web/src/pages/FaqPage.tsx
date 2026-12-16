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
  faqs: Faq[];
};

/*
 * The answers describe the product as the dashboard shows it (blogs, stories,
 * voices, Autopilot, Talk) and the plan limits in packages/shared/src/tiers.ts.
 * The pre-render turns every question into FAQPage structured data, so keep
 * answers plain and true.
 */
const SECTIONS: FaqSection[] = [
  {
    id: "start",
    title: "Getting started",
    faqs: [
      {
        question: "What is Hot Metal?",
        answer: (
          <>
            The best way to write and publish in your own voice. You talk an
            idea through, out loud or in chat, and Hot Metal researches it,
            drafts it in your voice, and publishes it to your blog, LinkedIn and
            X.
          </>
        ),
      },
      {
        question: "Do I need a blog to use it?",
        answer: (
          <>
            No. Choose “No blog, just write” and copy the finished story out as
            Markdown, HTML, a LinkedIn post or an X thread. You can start a blog
            any time.
          </>
        ),
      },
      {
        question: "How does writing a story work?",
        answer: (
          <ol>
            <li>Start from an idea, a link or your notes.</li>
            <li>Talk it through. Hot Metal asks what it needs to know.</li>
            <li>Hot Metal researches the topic and writes a first draft.</li>
            <li>
              Ask for changes, edit by hand, or leave notes on the draft and
              send them together.
            </li>
            <li>Publish to your blog and share it, or copy it anywhere.</li>
          </ol>
        ),
      },
      {
        question: "Is there a free plan?",
        answer: (
          <>
            Yes. The Creator plan is free, and no credit card is needed.
          </>
        ),
      },
    ],
  },
  {
    id: "writing",
    title: "Writing and Talk",
    faqs: [
      {
        question: "What is Talk?",
        answer: (
          <>
            A live voice conversation with Hot Metal, the way you would talk an
            idea over with an editor. Use it before the first draft to shape
            the story, and after a draft to talk through changes. Calls last up
            to 10 minutes on Creator, 30 on Growth and 60 on Enterprise.
          </>
        ),
      },
      {
        question: "Can I edit the draft myself?",
        answer: (
          <>
            Yes. Edit it by hand, ask Hot Metal for a change in the chat, or
            turn on Feedback: select any passage, leave a note, and send all
            your notes at once.
          </>
        ),
      },
      {
        question: "Can I go back to an earlier draft?",
        answer: (
          <>
            Yes. Every draft Hot Metal saves becomes a version, and you can
            switch between them while you work.
          </>
        ),
      },
      {
        question: "Can I add images?",
        answer: (
          <>
            Yes. Each story can have a cover image: have Hot Metal make four
            options from a description, or upload your own. Inside the story,
            upload, paste or drop an image where you want it, or have Hot
            Metal make one there: it’s good at diagrams and charts.
          </>
        ),
      },
    ],
  },
  {
    id: "voice",
    title: "Your voice",
    faqs: [
      {
        question: "Will the drafts sound like me?",
        answer: (
          <>
            Every plan includes ready-made voices. On Growth, paste a blog you
            already write and Hot Metal learns how you write, or describe the
            voice you want. Growth includes 5 of your own voices, and
            Enterprise has no limit.
          </>
        ),
      },
    ],
  },
  {
    id: "autopilot",
    title: "Ideas and Autopilot",
    faqs: [
      {
        question: "Where do ideas come from?",
        answer: (
          <>
            Give a blog the topics you write about, and Hot Metal looks for
            ideas on them. Each idea comes with an angle, a short brief and its
            sources. You can always start from your own idea instead.
          </>
        ),
      },
      {
        question: "What does Autopilot do?",
        answer: (
          <>
            Each blog has its own Autopilot. Choose what it does with the ideas
            it finds: suggest them to you, write a draft for your review, or
            write and publish them. Then choose how often it looks (every day,
            every few days or every week, or several times a day on Growth), at
            what hour, and up to how many stories a week.
          </>
        ),
      },
      {
        question: "Do I control what gets published?",
        answer: (
          <>
            Always. Nothing goes live unless you publish it, or you set a
            blog’s Autopilot to write and publish.
          </>
        ),
      },
      {
        question: "Can I look for ideas right now?",
        answer: (
          <>Yes. “Look now” on a blog’s Autopilot page runs it straight away.</>
        ),
      },
    ],
  },
  {
    id: "publishing",
    title: "Publishing and your blog",
    faqs: [
      {
        question: "Where can I publish?",
        answer: (
          <>
            To your Hot Metal blog, and to LinkedIn and X in the same step once
            you connect them in Settings. Or copy the story anywhere.
          </>
        ),
      },
      {
        question: "What does my blog look like?",
        answer: (
          <>
            Choose from beautiful templates, all running on EmDash, the modern
            blogging platform. You can switch looks any time.
          </>
        ),
      },
      {
        question: "Can I use my own domain?",
        answer: <>Yes, on every plan.</>,
      },
      {
        question: "Does my blog have comments and feeds?",
        answer: (
          <>
            Yes. Readers can comment, and you choose whether each comment waits
            for your approval or shows right away. Every blog has RSS and Atom
            feeds.
          </>
        ),
      },
      {
        question: "What do I fill in when I publish?",
        answer: (
          <>
            Hot Metal writes the hook, summary and tags for you, and the
            address comes from the title. You can change any of them before you
            publish.
          </>
        ),
      },
      {
        question: "Can I change a post after it’s live?",
        answer: (
          <>
            Yes. Keep editing the story and choose Update post. Updates never
            count toward your weekly posts.
          </>
        ),
      },
      {
        question: "Can I run more than one blog?",
        answer: (
          <>
            Yes. Each blog has its own topics, voice, look, domain and
            Autopilot. Creator includes 2 blogs, Growth 5, and Enterprise has no
            limit.
          </>
        ),
      },
    ],
  },
  {
    id: "plans",
    title: "Plans",
    faqs: [
      {
        question: "What does each plan include?",
        answer: (
          <>
            Creator is free: 2 blogs, 3 posts a week per blog, 3 topics per blog
            and Talk calls up to 10 minutes. Growth, from $9 a month, adds 5
            blogs, 10 posts a week per blog, 5 of your own voices, Autopilot
            several times a day and Talk calls up to 30 minutes. Enterprise
            has no limit on blogs, posts or voices.{" "}
            <Link to="/pricing">Compare plans</Link>.
          </>
        ),
      },
      {
        question: "What counts toward my weekly posts?",
        answer: (
          <>
            Only a story’s first publish. Updating a live post doesn’t use a
            slot, and deleting one doesn’t give it back.
          </>
        ),
      },
    ],
  },
  {
    id: "agents",
    title: "Assistants and the API",
    faqs: [
      {
        question: "Can I use Hot Metal from Claude or another assistant?",
        answer: (
          <>
            Yes. Add Hot Metal as a connector in Claude or any MCP assistant,
            sign in, and choose which blogs it can use and whether it may
            write, publish or share. Disconnect it any time in Settings. <Link to="/ai-agents">How it works</Link>.
          </>
        ),
      },
      {
        question: "Is there an API?",
        answer: (
          <>
            Yes. Create an API key in Settings and use the Agents API to find
            ideas, draft, publish, and bring in posts you already wrote. The
            full reference is in the{" "}
            <a href="/agents-api/v1/openapi.json">OpenAPI spec</a>.
          </>
        ),
      },
    ],
  },
  {
    id: "privacy",
    title: "Your content and privacy",
    faqs: [
      {
        question: "Do I own my content?",
        answer: <>Yes. You own everything you write and publish.</>,
      },
      {
        question: "Can I export my content?",
        answer: (
          <>
            Copy any story out as Markdown or HTML. There is no one-click
            export of everything yet.
          </>
        ),
      },
      {
        question: "Can I delete stories and blogs?",
        answer: (
          <>
            Yes. Delete a story from its menu, and a blog from its settings.
          </>
        ),
      },
      {
        question: "Which services see my writing?",
        answer: (
          <>
            Drafting and ideas run on Anthropic’s Claude models, web research
            goes through search services including Perplexity, Talk runs on
            OpenAI, and image generation runs on fal. Sign-in is handled by
            Clerk. If something shouldn’t leave your computer, don’t paste it
            into any AI tool, ours included.
          </>
        ),
      },
      {
        question: "What happens when I connect LinkedIn or X?",
        answer: (
          <>
            You approve the connection on LinkedIn or X, and Hot Metal shares
            only when you choose to. Disconnect any time in Settings.
          </>
        ),
      },
    ],
  },
];

export function FaqPage() {
  return (
    <MarketingLayout>
      <div className="pg">
        <header className="pg-head">
          <h1>Questions, answered.</h1>
          <p className="sub">
            Writing, Talk, your voice, Autopilot, publishing and plans.
          </p>
          <nav className="chips" aria-label="FAQ sections">
            {SECTIONS.map((section) => (
              <a key={section.id} href={`#${section.id}`}>
                {section.title}
              </a>
            ))}
          </nav>
        </header>

        <div className="pg-body pg-narrow">
          {SECTIONS.map((section) => (
            <section key={section.id} id={section.id} className="pg-sec">
              <h2>{section.title}</h2>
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
            <h2 className="pg-h2">Ready to write?</h2>
            <p className="pg-p">Free plan. No credit card needed.</p>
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
