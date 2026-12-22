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

const CUSTOM_VOICE = `${DRAFTING_VOICE} Custom voices are available on Growth and Enterprise.`

export const ghostComparison: Comparison = {
  competitor: 'Ghost',
  heading: 'Hot Metal vs Ghost',
  intro: 'Ghost is a publishing platform for professional publishers with a customizable website, email newsletters, memberships and paid subscriptions. Hot Metal focuses on the writing itself. It helps you get from a raw idea to a researched post that sounds like you and keeps your blog publishing on a schedule.',
  rows: [
    ["What it's for", 'Writing and publishing blog posts in your voice, with help from the idea to the finished post.', (
      <>A <a className="ilink" href="https://ghost.org/">platform for professional publishing</a> with tools to build a website, publish content, send newsletters and offer paid subscriptions to members.</>
    )],
    ['Starting from a raw idea', 'Talk the idea through, out loud or in chat. Hot Metal asks who the post is for and what the angle is before drafting.', 'Start a draft in Ghost’s editor, which is built for professional writers.'],
    ['Finding ideas', 'Give a blog your topics and Hot Metal brings ideas, each with an angle and sources.', 'Bring your own topics to the editor.'],
    ['Research and sources', 'Hot Metal researches the topic and gathers sources before it drafts.', 'Add the sources you want readers to see to your post.'],
    ['Writing in your voice', CUSTOM_VOICE, 'Bring your own voice to the posts you write.'],
    ['Editing', 'Edit by hand, ask for changes in chat, or leave notes on the draft. Earlier drafts are saved as versions.', (
      <>A distraction-free editor with <a className="ilink" href="https://ghost.org/help/cards/">rich media cards</a> such as galleries, video, audio, toggles and bookmarks.</>
    )],
    ['Where it publishes', 'Your Hot Metal blog, plus LinkedIn and X in the same step. Or copy the story out as Markdown, HTML, a LinkedIn post or an X thread.', (
      <>Publish to your Ghost website or <a className="ilink" href="https://ghost.org/help/publishing-content/">send an email newsletter</a> to members. You can also do both.</>
    )],
    ['Design and themes', 'Blog templates to choose from.', (
      <>Design settings and <a className="ilink" href="https://ghost.org/themes/">themes from the Ghost marketplace</a>. Compatible Ghost(Pro) plans and self-hosted Ghost support custom themes.</>
    )],
    ['Your own domain', DOMAIN_ANSWER, (
      <>Yes. Ghost(Pro) sites get a ghost.io subdomain and <a className="ilink" href="https://ghost.org/pricing/">support custom domains</a>.</>
    )],
    ['Staying consistent', `Autopilot finds ideas, researches them and drafts on the schedule you pick. It can suggest ideas, draft for review, or write and publish. ${PUBLISHING_CONTROL}`, 'Write and schedule posts or newsletters in Ghost’s publishing menu.'],
    ['Audience and money', 'Built to publish your writing on your blog and social channels.', (
      <>Built for <a className="ilink" href="https://docs.ghost.org/members">memberships</a>, with signup forms and free and paid subscriptions. Paid subscriptions, offers and advanced analytics are available on eligible Ghost(Pro) plans.</>
    )],
    ['Hosting', 'Hosted for you.', (
      <>Ghost is open source. You can <a className="ilink" href="https://docs.ghost.org/install">self-host it or use Ghost(Pro)</a>, Ghost’s managed hosting.</>
    )],
    ['Price to start', 'Free plan, no credit card.', (
      <>Ghost offers a <a className="ilink" href="https://ghost.org/help/what-happens-when-my-ghost-pro-trial-ends/">free Ghost(Pro) trial</a>. See Ghost’s site for current plans.</>
    )],
  ],
  chooseHotMetal: [
    'You have ideas and opinions but rarely get to a finished post.',
    'You want help with the research and the first draft, and you want that draft to sound like you.',
    'Your readers find you on your blog, LinkedIn or X, and you want one post to reach all three.',
    'Your blog goes quiet for weeks at a time, and you want something that keeps ideas and drafts coming on a schedule.',
    'You want a hosted blog with ready-made templates so you can focus on writing.',
  ],
  chooseCompetitor: [
    'You run a publication and want control over the design of your website.',
    'You want to send email newsletters and build a membership with free and paid subscribers.',
    'You want to charge for paid subscriptions and keep the payment relationship with your readers.',
    'You want open source software you can self-host, or a large library of themes and integrations.',
    'You like writing every word yourself and mainly need a place to publish and grow.',
  ],
  usingBoth: 'You can use both. Write and research in Hot Metal, then publish the finished piece on your Ghost site. You can copy any Hot Metal story out as Markdown or HTML.',
  faqs: [
    {
      question: 'Is Hot Metal a Ghost alternative?',
      answer: 'Yes, for publishing a blog in your own voice. Ghost is a fit if you mainly want email newsletters, memberships and paid subscriptions on a customizable site.',
    },
    {
      question: 'Does Hot Metal send posts to email subscribers?',
      answer: 'Hot Metal publishes to your blog and shares to LinkedIn and X. Every blog supports RSS and Atom, so readers can follow it in a feed reader. You can turn feeds off in your blog settings.',
    },
    {
      question: 'Will the drafts sound like AI?',
      answer: `${CUSTOM_VOICE} Edits and chat feedback revise the current draft. To change the style used in future drafts, edit your saved voice. ${PUBLISHING_CONTROL}`,
    },
    {
      question: 'Can I move posts from Hot Metal to Ghost?',
      answer: 'You can copy any story out as Markdown or HTML and paste it into another editor.',
    },
    FREE_PLAN,
  ],
  closingHeading: 'Your next post is one conversation away.',
}

export const mediumComparison: Comparison = {
  competitor: 'Medium',
  heading: 'Hot Metal vs Medium',
  intro: 'Medium gives your stories a place to reach readers on Medium. Hot Metal helps you research and write stories in your voice, then publish them on a blog you can put on your own domain.',
  rows: [
    ['Editorial workflow', 'Start with an idea, talk through the angle, gather sources, and revise a draft in your saved style.', (
      <>Draft and format a story in the <a className="ilink" href="https://help.medium.com/hc/en-us/articles/225168768-Writing-and-publishing-your-first-story">Medium editor</a>.</>
    )],
    ['Where stories live', 'Publish on your Hot Metal blog and share to LinkedIn and X.', (
      <>Publish on your Medium profile or submit a story to a <a className="ilink" href="https://help.medium.com/hc/en-us/articles/115004681607-Getting-started-with-a-Medium-publication">Medium publication</a>.</>
    )],
    ['How readers find you', 'Share your blog link and reach readers through social posts and optional RSS or Atom feeds.', (
      <>Reach followers and subscribers. Eligible stories can also reach readers through <a className="ilink" href="https://help.medium.com/hc/en-us/articles/360018677974-What-happens-to-your-story-when-you-publish-on-Medium">Medium’s recommendations and distribution</a>.</>
    )],
    ['AI-assisted writing', 'Use saved writing styles and review the research and draft before you publish.', (
      <><a className="ilink" href="https://help.medium.com/hc/en-us/articles/22576852947223-Artificial-Intelligence-AI-content-policy">Medium’s AI content policy</a> sets disclosure, distribution and paywall rules.</>
    )],
  ],
  chooseHotMetal: [
    'You want help turning an idea into a researched draft you can edit in your own voice.',
    'You want to build up a collection of posts on your own blog and share them to LinkedIn or X.',
  ],
  chooseCompetitor: [
    'You want to reach people who already read on Medium.',
    'You want to contribute to an existing Medium publication or create one around a topic.',
  ],
  usingBoth: 'You can use Hot Metal for editorial prep and submit a finished story to Medium yourself. Edit and fact-check the piece, then follow Medium’s AI disclosure rules and any submission guidelines from the publication.',
  faqs: [
    {
      question: 'Can Hot Metal publish directly to Medium?',
      answer: 'Hot Metal publishes to its own blogs and shares to LinkedIn and X. To publish on Medium, use Medium’s editor.',
    },
    {
      question: 'Will Medium recommend every story I publish?',
      answer: 'Medium has several levels of distribution. Broader recommendations depend on the story and its eligibility under Medium’s guidelines.',
    },
  ],
  closingHeading: 'Take your next idea through to a finished story.',
}

export const typefullyComparison: Comparison = {
  competitor: 'Typefully',
  heading: 'Hot Metal vs Typefully',
  intro: 'Typefully is a social media scheduler for X, LinkedIn, Bluesky, Threads, Mastodon and Substack Notes, with a calendar, previews, analytics and team collaboration. Hot Metal helps you turn a raw idea into a researched blog post in your voice, then publish it on your own blog and share it to LinkedIn and X.',
  rows: [
    ["What it's for", 'Writing and publishing blog posts in your voice.', (
      <>An <a className="ilink" href="https://typefully.com/">AI-powered social media scheduler</a> for drafting, collaborating on and publishing social posts.</>
    )],
    ['Starting from a raw idea', 'Talk the idea through, out loud or in chat. Hot Metal asks who the post is for and what the angle is.', (
      <>A focused editor, plus a <a className="ilink" href="https://typefully.com/ai">writing assistant</a> that can turn rough thoughts or voice notes into posts.</>
    )],
    ['Finding ideas', 'Give a blog your topics and Hot Metal brings ideas, each with an angle and sources.', 'The writing assistant can help you brainstorm.'],
    ['Research and sources', 'Hot Metal researches the topic and gathers sources before it drafts.', 'Built around writing and scheduling social posts.'],
    ['Writing in your voice', CUSTOM_VOICE, (
      <>The <a className="ilink" href="https://typefully.com/ai">writing assistant</a> uses your writing samples and drafts to adapt its suggestions to your style.</>
    )],
    ['Editing', 'Edit by hand, ask for changes in chat, or leave notes on the draft. Earlier drafts are saved as versions.', 'Rewrite and improve drafts with AI, then preview how threads, mentions and media will look before you publish.'],
    ['Where it publishes', 'Your Hot Metal blog, plus LinkedIn and X in the same step. Or copy the story out as Markdown, HTML, a LinkedIn post or an X thread.', (
      <>Cross-post to <a className="ilink" href="https://support.typefully.com/en/articles/8728077-what-and-where-can-i-publish-with-typefully">supported channels</a> including X, LinkedIn, Bluesky, Threads and Mastodon. On Substack, publishing is limited to <a className="ilink" href="https://support.typefully.com/en/articles/16124373-publish-and-cross-post-to-substack-notes">Notes</a>. Eligible X Premium accounts can publish long-form X Articles to X.</>
    )],
    ['Your own blog', 'A hosted blog with templates, your own domain, RSS and comments.', (
      <><a className="ilink" href="https://typefully.com/changelog/typefully-profiles-45">Typefully Profiles</a> showcase your X posts and threads on a shareable page with an RSS feed.</>
    )],
    ['Staying consistent', `Autopilot finds ideas, researches them and drafts on the schedule you pick. ${PUBLISHING_CONTROL}`, (
      <>A <a className="ilink" href="https://typefully.com/social-media-scheduling">content calendar and publishing queue</a> for scheduling posts, with natural language scheduling.</>
    )],
    ['Teams and analytics', 'Built for individual writers and small teams running one or more blogs.', (
      <>Comments, mentions and shared drafts for collaboration, plus <a className="ilink" href="https://typefully.com/pricing">X analytics on eligible plans</a>.</>
    )],
    ['Price to start', 'Free plan, no credit card.', (
      <>Typefully has a free plan. See <a className="ilink" href="https://typefully.com/pricing">Typefully’s site</a> for current plans.</>
    )],
  ],
  chooseHotMetal: [
    'You want to publish long-form posts on a blog of your own.',
    'You have ideas but stall between the idea and a finished, researched post.',
    'AI drafts you’ve tried sounded generic, and you want posts that sound like you.',
    'You want your own blog on your own domain, with the option to share each post to LinkedIn and X.',
    'You want your blog to keep going when you’re busy, with Autopilot bringing drafts for you to review.',
  ],
  chooseCompetitor: [
    'Your main channels include X, LinkedIn, Bluesky, Threads or Mastodon, and you want to draft and publish for those channels.',
    'You want a calendar and queue to schedule social posts ahead of time.',
    'You work with a team that comments on drafts and publishes together.',
    'You want analytics on how your X posts perform.',
    'You want a showcase page of your best X posts and threads.',
  ],
  usingBoth: 'You can use both. Write the long-form post in Hot Metal and publish it on your blog, then use Typefully to plan the social posts that point people to it.',
  faqs: [
    {
      question: 'Is Hot Metal a Typefully alternative?',
      answer: 'Hot Metal fits writers who want help writing long-form posts in their voice and publishing on their own blog. Typefully fits writers who want to draft, schedule and analyze posts for several social networks.',
    },
    {
      question: 'Does Hot Metal post to LinkedIn and X?',
      answer: 'Yes. Hot Metal can publish to your blog and share to LinkedIn and X in the same step. You can also copy any story out as a LinkedIn post or an X thread.',
    },
    {
      question: 'Do I need a blog to use Hot Metal?',
      answer: 'Choose “No blog, just write” to copy the finished story out as Markdown, HTML, a LinkedIn post or an X thread. You can start a blog any time.',
    },
    {
      question: 'Will the drafts sound like AI?',
      answer: `${CUSTOM_VOICE} Edits and chat feedback revise the current draft. To change the style used in future drafts, edit your saved voice.`,
    },
    FREE_PLAN,
  ],
  closingHeading: 'Stop copying drafts between tabs.',
}
