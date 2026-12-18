// Every text of the landing in English. REQUIERE CONFIGURACIÓN: the texts
// marked below describe a sample product (one with accounts, sessions and its
// own API); replace them with the project's own, here and in es.ts, in the
// same change. The rest (header, footer, privacy, account deletion, not found)
// fits any project.
import { PRIVACY_EMAIL, SITE_NAME } from '../lib/site';
import type { Messages } from './messages';

export const en = {
  languageName: 'English',
  skipToContent: 'Skip to content',
  shareImageAlt: `${SITE_NAME}, beside a sketch of its first screen.`,
  header: {
    navigation: 'Main',
  },
  actions: {
    contact: 'Write to us',
    // prometeo:begin web
    openWeb: 'Start in your browser',
    signIn: 'Sign in',
    // prometeo:end web
    // prometeo:begin mobile
    getApp: 'Get the app',
    // prometeo:end mobile
  },
  // REQUIERE CONFIGURACIÓN: the product's name and statement on the first screen.
  home: {
    title: 'Your product, within reach',
    description:
      'A product with accounts, secure sessions and its own API, ready for its first users from the first release.',
    heading: ['Your product,', 'within reach.'],
    lead: 'A product with accounts, secure sessions and its own API, ready for its first users from the first release.',
    // prometeo:begin web
    browser:
      'The app in a browser: its home page welcomes the member who signed in, with a link to the account.',
    // prometeo:end web
    // prometeo:begin mobile
    phone:
      'The app on a phone: its home screen greets the member who signed in, with a button to the account and its settings.',
    // prometeo:end mobile
  },
  // prometeo:begin marketing
  // REQUIERE CONFIGURACIÓN: what the product does, one entry per capability.
  capabilities: {
    heading: 'What it does',
    items: [
      {
        name: 'An account in a minute',
        description: 'Sign up with your email address and confirm it with the link we send you.',
      },
      {
        name: 'Signed in, safely',
        description:
          'Your session renews itself while you use it, and every device is signed out when your password changes.',
      },
      {
        name: 'Your data, your call',
        description: 'Delete your account whenever you want, with everything you created in it.',
      },
      {
        name: 'Made for every hand',
        description:
          'Screen readers, large text and dark mode work on every screen, with controls big enough to hit.',
      },
      {
        name: 'Keeps up with you',
        description: 'Fixes reach you as soon as they ship, without reinstalling anything.',
      },
      {
        name: 'Ready for teams',
        description: 'Administrators invite people with a role and see who has an account.',
      },
    ],
  },
  // REQUIERE CONFIGURACIÓN: the steps to start using the product.
  howItWorks: {
    heading: 'How it works',
    steps: [
      {
        name: 'Create your account',
        description: 'Sign up with your email address, or accept an invitation from your team.',
      },
      {
        name: 'Confirm your address',
        description: 'Open the link in the email we send you, and you are in.',
      },
      {
        name: 'Carry on anywhere',
        description: 'You stay signed in until you sign out.',
      },
    ],
  },
  // prometeo:end marketing
  getStarted: {
    heading: 'Start now',
    // prometeo:begin web
    web: {
      heading: 'In your browser',
      body: 'Nothing to install: sign up from any computer, tablet or phone.',
    },
    // prometeo:end web
    // prometeo:begin mobile
    mobile: {
      heading: 'On your phone',
      body: 'For iPhone and Android phones.',
      soon: 'Coming soon to the App Store and Google Play.',
      appStore: 'Download on the App Store',
      googlePlay: 'Get it on Google Play',
    },
    // prometeo:end mobile
  },
  // prometeo:begin marketing
  // REQUIERE CONFIGURACIÓN: the closing call, in line with the page's main action.
  callToAction: {
    heading: ['Take it', 'with you.'],
    body: 'Create your account, and everything is ready wherever you are.',
  },
  // prometeo:end marketing
  footer: {
    product: 'Product',
    privacy: 'Privacy',
    // prometeo:begin api
    deleteAccount: 'Delete your account',
    // prometeo:end api
    languages: 'Languages',
    rights: 'All rights reserved.',
    backToTop: 'Back to top',
  },
  notFound: {
    title: 'Page not found',
    heading: ['Nothing', 'lives here.'],
    body: 'The address may be mistyped, or the page may have moved.',
    action: 'Go to the home page',
  },
  // prometeo:begin mobile
  openInApp: {
    title: 'Open this link in the app',
    heading: ['Open it', 'in the app.'],
    lead: `This link is for ${SITE_NAME}: it opens in the app, on the phone where the app is installed.`,
    steps: [
      'On your phone, with the app installed, open the link from the email again: the app opens on the right screen.',
      'No app yet? Install it, then open the link from the email once more.',
      'On a computer? Open the email on your phone instead: the link works in the app only.',
    ],
    action: 'Go to the home page',
  },
  // prometeo:end mobile
  privacy: {
    title: 'Privacy',
    description: `What ${SITE_NAME} collects, why, where it is kept, and how to delete it.`,
    heading: 'Privacy',
    templateNotice:
      'This page is a template. Its sections follow the data the product actually handles; the legal text, the providers and the retention periods are for the project to write before publishing.',
    sections: [
      {
        heading: 'What this covers',
        paragraphs: [
          `This page explains what ${SITE_NAME} collects, why, where it is kept and how to delete it.`,
        ],
      },
      {
        heading: 'What the server records',
        paragraphs: [
          'The server that delivers these pages records each request it receives (the address it came from, the page asked for, the time and the name of the browser), to keep the service running and secure. Our hosting provider runs it for us.',
        ],
      },
      // prometeo:begin api
      {
        heading: 'What you give us',
        paragraphs: [
          'Your email address, your name and your password when you create an account. The password is kept only as a one-way hash: nobody can read it back.',
          'What you create in the app, and a new email address when you ask to change yours.',
        ],
      },
      // prometeo:end api
      // prometeo:begin web
      {
        heading: 'What your browser sends',
        paragraphs: [
          'How fast each page loads (Web Vitals), with the kind of page but never its address or anything about you; and a random request identifier, to find a failure in the logs.',
        ],
      },
      {
        heading: 'What stays in your browser',
        paragraphs: [
          'Two cookies while you are signed in: one keeps your session, and no script on the page can read it; the other only says that a session may exist. Both are deleted when you sign out. Nothing else is kept in your browser.',
        ],
      },
      // prometeo:end web
      // prometeo:begin mobile
      {
        heading: 'What the app sends with every request',
        paragraphs: [
          'The platform of your phone and the version and build of the app, so the service can ask an outdated version to update; and a random request identifier, to find a failure in the logs.',
        ],
      },
      {
        heading: 'What stays on your phone',
        paragraphs: [
          "The key that keeps you signed in, in the phone's secure storage (the iOS Keychain or the Android Keystore), deleted when you sign out.",
          'Your settings: the theme, whether you have seen the introduction, and your choice about usage analytics.',
        ],
      },
      // prometeo:end mobile
      // prometeo:begin api
      {
        heading: 'Error reports',
        paragraphs: [
          'When error reports are turned on, they carry an anonymous identifier, your device or browser and its system, and what led to the error: never your email address, your name or what you typed.',
        ],
      },
      // prometeo:end api
      // prometeo:begin mobile
      {
        heading: 'Usage analytics',
        paragraphs: [
          'The app sends usage analytics only after you agree to them in Settings, and you can withdraw at any time.',
        ],
      },
      // prometeo:end mobile
      // prometeo:begin api
      {
        heading: 'Emails',
        paragraphs: [
          'We email you about your account only: links to confirm your address or choose a new password, invitations, and notices when your password or address changes or your account is deleted.',
        ],
      },
      {
        heading: 'Who else processes it',
        paragraphs: [
          'The providers that run the service for us: hosting, email delivery and, when turned on, error reporting. They process the data only to provide the service.',
        ],
      },
      {
        heading: 'How long we keep it',
        paragraphs: [
          'Your account and what you created, until you delete them. Sessions, until they expire. Records of the emails sent to you keep a coded form of the address, never the address itself, for 30 days.',
          'Backups of the database keep a copy until they rotate, after which nothing of a deleted account is left.',
        ],
      },
      // prometeo:end api
      {
        heading: 'Your choices',
        paragraphs: [
          // prometeo:begin api
          'You can change your email address and your password whenever you want, and delete your account and everything in it, by yourself or by email.',
          // prometeo:end api
          `Questions about your data: ${PRIVACY_EMAIL}.`,
        ],
      },
    ],
  },
  // prometeo:begin api
  deleteAccount: {
    title: 'Delete your account',
    description: `How to delete your ${SITE_NAME} account and everything in it, by yourself or by email.`,
    heading: 'Delete your account',
    lead: 'You can delete your account at any time. It is deleted for good, with everything you created in it.',
    byEmail: {
      heading: 'By email',
      body: `If you cannot sign in, write to ${PRIVACY_EMAIL} from the address of your account. We reply to confirm that the request is yours, then delete the account.`,
      subject: 'Delete my account',
    },
    deleted: {
      heading: 'What is deleted',
      paragraphs: [
        'Your profile (email address, name and password), what you created in the app, your sessions and any pending links.',
        'A notice goes to your address once it is done.',
      ],
    },
    kept: {
      heading: 'What is kept, and for how long',
      paragraphs: [
        'Backups of the database keep a copy until they rotate; after that, nothing of the account is left.',
        'Records of the emails sent to you keep a coded form of the address, never the address itself, for 30 days.',
      ],
    },
  },
  // prometeo:end api
  // prometeo:begin mobile
  deleteInApp: {
    heading: 'From the app',
    steps: [
      'Open the app and sign in.',
      'Go to Settings, then Delete account.',
      'Enter your password and confirm. Your account is deleted at once, and every device signed in to it is signed out.',
    ],
  },
  // prometeo:end mobile
  // prometeo:begin web
  deleteOnWeb: {
    heading: 'On the web',
    steps: [
      `Open ${SITE_NAME} on the web and sign in.`,
      'Go to Account, then Delete your account.',
      'Enter your password and confirm. Your account is deleted at once, and every device signed in to it is signed out.',
    ],
  },
  // prometeo:end web
} as const satisfies Messages;
