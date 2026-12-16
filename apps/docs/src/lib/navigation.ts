export interface NavItem {
  title: string;
  slug: string;
}

export interface NavSection {
  title: string;
  items: NavItem[];
}

export const navigation: NavSection[] = [
  {
    title: 'Getting Started',
    items: [
      { title: 'Quick Start', slug: 'getting-started/quick-start' },
      { title: 'Home', slug: 'getting-started/home' },
    ],
  },
  {
    title: 'Writing',
    items: [
      { title: 'Writing a Story', slug: 'writing/writing-a-story' },
      { title: 'Talk', slug: 'writing/talk' },
      { title: 'Editing and Feedback', slug: 'writing/editing-and-feedback' },
      { title: 'Images', slug: 'writing/images' },
      { title: 'Stories', slug: 'writing/stories' },
    ],
  },
  {
    title: 'Ideas & Autopilot',
    items: [
      { title: 'Ideas', slug: 'ideas/ideas' },
      { title: 'Autopilot', slug: 'ideas/autopilot' },
    ],
  },
  {
    title: 'Voice',
    items: [{ title: 'Voice', slug: 'voice/voice' }],
  },
  {
    title: 'Blogs',
    items: [
      { title: 'Starting a Blog', slug: 'blogs/starting-a-blog' },
      { title: 'Your Blog Page', slug: 'blogs/your-blog' },
      { title: 'Blog Settings', slug: 'blogs/settings' },
      { title: 'Custom Domains', slug: 'blogs/custom-domains' },
      { title: 'Comments', slug: 'blogs/comments' },
      { title: 'RSS & Atom Feeds', slug: 'blogs/feeds' },
    ],
  },
  {
    title: 'Publishing',
    items: [
      { title: 'Publishing a Story', slug: 'publishing/publish' },
      { title: 'Updating a Live Post', slug: 'publishing/update-live-post' },
      { title: 'LinkedIn & X', slug: 'publishing/linkedin-and-x' },
    ],
  },
  {
    title: 'Assistants (MCP)',
    items: [
      { title: 'Connect an Assistant', slug: 'assistants/connect' },
      { title: 'What Assistants Can Do', slug: 'assistants/what-assistants-can-do' },
    ],
  },
  {
    title: 'Settings & Billing',
    items: [
      { title: 'Plans & Billing', slug: 'settings/billing' },
      { title: 'Email Notifications', slug: 'settings/emails' },
      { title: 'API Keys', slug: 'settings/api-keys' },
    ],
  },
  {
    title: 'API Reference',
    items: [
      { title: 'Overview', slug: 'api/overview' },
      { title: 'Endpoint Reference', slug: 'api/reference' },
    ],
  },
];

export function findCurrentSection(slug: string): NavSection | undefined {
  return navigation.find((section) =>
    section.items.some((item) => item.slug === slug)
  );
}

export function findPrevNext(slug: string): { prev?: NavItem; next?: NavItem } {
  const allItems = navigation.flatMap((s) => s.items);
  const index = allItems.findIndex((item) => item.slug === slug);
  return {
    prev: index > 0 ? allItems[index - 1] : undefined,
    next: index < allItems.length - 1 ? allItems[index + 1] : undefined,
  };
}
