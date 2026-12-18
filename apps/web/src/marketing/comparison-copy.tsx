import type { ReactNode } from 'react'

export type Comparison = {
  competitor: string
  heading: string
  intro: string
  rows: [topic: string, hotMetal: ReactNode, competitor: ReactNode][]
  chooseHotMetal: string[]
  chooseCompetitor: string[]
  usingBoth: string
  faqs: { question: string; answer: string }[]
  closingHeading: string
}

const DOMAIN_ANSWER = 'Yes, on every plan.'
const FREE_PLAN = {
  question: 'Is there a free plan?',
  answer: 'Yes. The Creator plan is free, and no credit card is needed.',
}
const DRAFTING_VOICE = 'Hot Metal applies your chosen writing style to drafts. You can save a custom style based on posts you have already published.'
const PUBLISHING_CONTROL = 'You decide when to publish unless you set Autopilot to write and publish.'

export const substackComparison: Comparison = {
  competitor: 'Substack',
  heading: 'Hot Metal vs Substack',
  intro: 'Substack is a strong home for a newsletter, with email delivery, paid subscriptions and a reader network that helps people find you. Hot Metal is for the step before that: getting from a raw idea to a researched post that sounds like you, published on a schedule.',
  rows: [
    ['Starting from a raw idea', 'Talk the idea through, out loud or in chat. Hot Metal asks who the post is for and what the angle is before drafting.', 'You write the post in the editor. The starting point is a blank page and your own notes.'],
    ['Finding ideas', 'Give a blog your topics and Hot Metal brings ideas, each with an angle and sources.', 'You come up with the topics yourself.'],
    ['Research and sources', 'Hot Metal researches the topic and gathers sources before it drafts.', 'Research is up to you.'],
    ['Writing in your voice', DRAFTING_VOICE, 'Your voice, because you write every word yourself.'],
    ['Editing', 'Edit by hand, ask for changes in chat, or leave notes on the draft. Earlier drafts are saved as versions.', 'Rich text editor with drafts, autosave and version history.'],
    ['Where it publishes', 'Your Hot Metal blog, plus LinkedIn and X in the same step. Or copy the story out as Markdown, HTML, a LinkedIn post or an X thread.', 'Your Substack publication on the web, sent by email to subscribers. Also supports podcasts, video and Notes.'],
    ['Your own domain', DOMAIN_ANSWER, 'Yes, you can connect your own domain.'],
    ['Staying consistent', `Autopilot finds ideas, researches them and drafts on the schedule you pick (suggest ideas, draft for review, or write and publish). ${PUBLISHING_CONTROL}`, "Post scheduling, so you can queue posts you've written."],
    ['Audience and money', 'Built to publish your writing on your blog and social channels.', 'Built around email subscribers, paid subscriptions, and discovery through Recommendations, Notes and search.'],
    ['Price to start', 'Free plan, no credit card.', (
      <>Free to publish. If you turn on paid subscriptions, Substack keeps 10% of subscription revenue, plus payment processing fees (<a className="ilink" href="https://support.substack.com/hc/en-us/articles/360037607131-How-much-does-Substack-cost">Substack</a>).</>
    )],
  ],
  chooseHotMetal: [
    'You have ideas and opinions but rarely get to a finished post.',
    'You want help with the research and the first draft, and you want that draft to sound like you.',
    'Your readers find you on your blog, LinkedIn or X, and you want one post to reach all three.',
    'Your blog goes quiet for weeks at a time, and you want something that keeps ideas and drafts coming on a schedule.',
    "You don't plan to charge readers for a newsletter.",
  ],
  chooseCompetitor: [
    'You want to run a newsletter and send each post to subscribers by email.',
    "You plan to charge for paid subscriptions. This is Substack's core business, and it handles payments, paywalls, trials and group plans.",
    "You want readers to find you through Substack's network: Recommendations from other writers, Notes and Substack search.",
    'You publish podcasts or video alongside writing.',
    'You like writing every word yourself and mainly need a place to publish and grow.',
  ],
  usingBoth: 'Plenty of people could use both: write and research in Hot Metal, then publish the finished piece wherever your audience already reads you. You can copy any Hot Metal story out as Markdown or HTML.',
  faqs: [
    {
      question: 'Is Hot Metal a Substack alternative?',
      answer: "For publishing a blog in your own voice, yes. If you mainly want email newsletters and paid subscriptions, Substack is built for that and Hot Metal isn't trying to replace it.",
    },
    {
      question: 'Does Hot Metal send posts to email subscribers?',
      answer: 'Hot Metal publishes to your blog and shares to LinkedIn and X. Every blog supports RSS and Atom, so readers can follow it in a feed reader. You can turn feeds off in your blog settings.',
    },
    {
      question: 'Will the drafts sound like AI?',
      answer: `${DRAFTING_VOICE} Edits and chat feedback revise the current draft. To change the style used in future drafts, edit your saved voice. ${PUBLISHING_CONTROL}`,
    },
    { question: 'Can I use my own domain?', answer: DOMAIN_ANSWER },
    FREE_PLAN,
  ],
  closingHeading: 'Your next post is one conversation away.',
}

export const chatgptComparison: Comparison = {
  competitor: 'ChatGPT',
  heading: 'Hot Metal vs ChatGPT for blogging',
  intro: 'ChatGPT is a general-purpose assistant for questions, code, planning and writing. This comparison describes ChatGPT on its own. Connected tools can change the workflow. Hot Metal takes a raw idea through to a draft in your voice and publication on your blog, LinkedIn and X.',
  rows: [
    ["What it's for", 'Blogging: writing and publishing posts in your voice.', 'A general-purpose AI assistant for many tasks, writing included.'],
    ['Starting from a raw idea', 'Talk the idea through, out loud or in chat. Hot Metal asks who the post is for and what the angle is.', 'You write a prompt. You decide how much context, audience and angle to include.'],
    ['Research and sources', 'Hot Metal researches the topic and gathers sources before it drafts, as a standard step.', 'Can search and cite sources when you ask it to.'],
    ['Writing in your voice', DRAFTING_VOICE, 'Writes in whatever style you describe or show it in the prompt.'],
    ['Editing', 'Edit by hand, ask for changes in chat, or leave notes on specific passages. Earlier drafts are saved as versions.', 'Ask for revisions in the conversation, or copy the text into your own editor.'],
    ['Publishing', 'Publishes to your Hot Metal blog and shares to LinkedIn and X in the same step. Custom domains are available on every plan. Blogs support comments and optional RSS and Atom feeds.', 'On its own, ChatGPT gives you text to move to your blog or social accounts. A connected publishing tool can handle that step.'],
    ['Staying consistent', `Autopilot finds ideas for your topics, researches them and drafts on the schedule you pick. ${PUBLISHING_CONTROL}`, 'Scheduled tasks can start prompts. When using ChatGPT on its own, you put together the drafting and publishing workflow.'],
    ['Price to start', 'Free plan, no credit card.', "Free and paid plans are available; see OpenAI's site for current pricing."],
  ],
  chooseHotMetal: [
    'You want to publish blog posts regularly and keep stalling between the idea and the finished post.',
    'You want research, drafting, editing and publishing in one place.',
    "AI drafts you've tried sounded generic, and you want posts that sound like you.",
    'You want to talk an idea through out loud, the way you would with an editor.',
    "You want your blog to keep going when you're busy, with Autopilot bringing drafts for you to review.",
  ],
  chooseCompetitor: [
    'You need a general assistant for lots of different tasks, and blog posts are only one of them.',
    "You're happy to write your own prompts, paste in your own writing samples, and move the result to your blog yourself.",
    'You already have a publishing setup you like and only want help with a paragraph or two.',
  ],
  usingBoth: 'You can also use both. Some writers think through ideas in a general assistant and still want a tool that handles research, voice and publishing for the blog itself.',
  faqs: [
    {
      question: 'Can ChatGPT write blog posts?',
      answer: 'Yes. ChatGPT can draft, rewrite and outline posts. The difference is the workflow around the draft: Hot Metal asks the clarifying questions, does the research, keeps your voice across posts, and publishes to your blog, LinkedIn and X.',
    },
    {
      question: 'Do I need a blog to use Hot Metal?',
      answer: 'No. Choose "No blog, just write" and copy the finished story out as Markdown, HTML, a LinkedIn post or an X thread. You can start a blog any time.',
    },
    {
      question: 'How does Hot Metal use my voice?',
      answer: 'Hot Metal applies a saved writing style when it drafts. Every plan includes ready-made voices. On Growth, you can create a custom voice from posts on a blog you already write or describe the voice you want. Edits and chat feedback revise the current draft. To use a change in future drafts, update your saved voice.',
    },
    {
      question: 'Will Autopilot publish without me?',
      answer: `${PUBLISHING_CONTROL} You can also have Autopilot suggest ideas or prepare drafts for review.`,
    },
    FREE_PLAN,
  ],
  closingHeading: 'Stop copying drafts between tabs.',
}
