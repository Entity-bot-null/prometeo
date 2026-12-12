// Every text of the site in English. REQUIERE CONFIGURACIÓN: the facts below
// describe a sample person (src/lib/site.ts, SAMPLE); replace them with the
// site owner's own, here and in es.ts, in the same change.
import type { Messages } from './messages';

export const en = {
  languageName: 'English',
  skipToContent: 'Skip to content',
  role: 'Designer and front-end developer',
  description:
    'Independent designer and front-end developer in Valencia: identities, websites and products for small studios, archives and cooperatives.',
  shareImageAlt: 'The name of the site’s owner, set large on a graphite field.',
  nav: {
    label: 'Main',
    work: 'Work',
    about: 'About',
    contact: 'Contact',
    otherLanguage: 'Read this page in English',
  },
  hero: {
    sentence:
      'I design and build identities, websites and products for small teams who care about craft.',
    action: 'See the work',
  },
  work: {
    heading: 'Selected work',
    viewProject: 'View the project',
    allWork: 'Every project',
    indexTitle: 'Work',
    indexLead: 'Every project, newest first: what it was for, what I did, and what came out of it.',
    year: 'Year',
    discipline: 'Discipline',
    links: 'Links',
    next: 'Next project',
  },
  about: {
    heading: 'About',
    facts: [
      { label: 'Based in', value: 'Valencia, Spain' },
      { label: 'Working since', value: '2014' },
      { label: 'Available', value: 'From March 2027' },
    ],
    paragraph:
      'I work with small teams who care about craft: studios, archives, cooperatives and the occasional festival. I take a project from the first sketch to the code that ships it, so the idea survives the handover. Before going independent I led design at a studio for four years and taught interaction design for six.',
    records: [
      {
        heading: 'Experience',
        lines: [
          { name: 'Independent practice', when: '2022–now' },
          { name: 'Design lead, Studio Norte', when: '2018–2022' },
          { name: 'Designer, Faro Digital', when: '2014–2018' },
          { name: 'Interaction design teacher', when: '2016–2022' },
        ],
      },
      {
        heading: 'Education',
        lines: [
          { name: 'MA Interaction Design', when: '2014' },
          { name: 'BA Graphic Design', when: '2012' },
          { name: 'Type design course', when: '2011' },
        ],
      },
    ],
  },
  services: {
    heading: 'Services',
    lead: 'Every project starts with a call and a written plan: what we make, in what order, and when you can use it.',
    items: [
      {
        name: 'Brand identity',
        parts: [
          { name: 'Name, wordmark and symbol', detail: '3 weeks' },
          { name: 'Type and colour system', detail: '1 week' },
          { name: 'Guidelines and templates', detail: '2 weeks' },
        ],
      },
      {
        name: 'Websites',
        parts: [
          { name: 'Structure and copy', detail: '1 week' },
          { name: 'Design of every page', detail: '2 weeks' },
          { name: 'Static build, accessible and fast', detail: '2 weeks' },
        ],
      },
      {
        name: 'Product design',
        parts: [
          { name: 'Research with the people who use it', detail: '2 weeks' },
          { name: 'Flows and interface', detail: '3 weeks' },
          { name: 'Prototype to test', detail: '1 week' },
        ],
      },
      {
        name: 'Art direction',
        parts: [
          { name: 'Campaign concept', detail: '1 week' },
          { name: 'Photography and illustration briefs', detail: '1 week' },
          { name: 'Production follow-up', detail: 'As needed' },
        ],
      },
    ],
  },
  contact: {
    heading: 'Contact',
    rows: ['Valencia, Spain', 'Monday to Friday, 9 to 17 CET', 'Replies within two days'],
    greeting: 'Write',
    action: 'Write me an email',
    subject: 'A project',
  },
  footer: {
    invitation: ['Start a', 'project'],
    action: 'Write to me',
    elsewhere: 'Elsewhere',
    rights: 'All rights reserved.',
  },
  notFound: {
    title: 'Page not found',
    heading: 'Not here',
    body: 'This address leads nowhere. The work is still where it was.',
    action: 'Back to the start',
  },
} as const satisfies Messages;
