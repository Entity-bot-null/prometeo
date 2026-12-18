// The main actions of the landing: one way into each client the project has
// (the web app opens at /app/, the mobile app's way leads to the store badges
// of the home page). A landing on its own, with no client, offers to write to
// the project instead.
import { messages, type Locale, type Messages } from '../i18n';
// prometeo:begin web
import { APP_LINKS_PATH } from './links';
// prometeo:end web
import { CONTACT_EMAIL } from './site';

export interface Action {
  readonly href: string;
  readonly label: string;
}

/** A client's way in: where it leads, and its text in a language. */
interface Client {
  readonly href: string;
  readonly label: (texts: Messages['actions']) => string;
}

/** The clients the project has, in the order the page offers them. */
const CLIENTS: readonly Client[] = [
  // prometeo:begin web
  { href: APP_LINKS_PATH, label: (texts) => texts.openWeb },
  // prometeo:end web
  // prometeo:begin mobile
  { href: '#get-started', label: (texts) => texts.getApp },
  // prometeo:end mobile
];

/** One action per client the project has. */
export function clientActions(locale: Locale): Action[] {
  const texts = messages(locale).actions;
  return CLIENTS.map(({ href, label }) => ({ href, label: label(texts) }));
}

/** The page's main actions: its clients', or, with none, an email to the project. */
export function mainActions(
  locale: Locale,
  clients: readonly Action[] = clientActions(locale),
): readonly Action[] {
  if (clients.length > 0) return clients;
  return [{ href: `mailto:${CONTACT_EMAIL}`, label: messages(locale).actions.contact }];
}
