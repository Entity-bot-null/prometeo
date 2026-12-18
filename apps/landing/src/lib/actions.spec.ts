import { describe, expect, it } from 'vitest';
import { LOCALES, messages } from '../i18n';
import { clientActions, mainActions } from './actions';
import { CONTACT_EMAIL } from './site';

describe.each(LOCALES)('the main actions in %s', (locale) => {
  it("are the clients' when the project has any", () => {
    const clients = clientActions(locale);
    expect(mainActions(locale)).toEqual(clients.length > 0 ? clients : mainActions(locale, []));
    // prometeo:begin web
    expect(clients).toContainEqual({ href: '/app/', label: messages(locale).actions.openWeb });
    // prometeo:end web
    // prometeo:begin mobile
    expect(clients).toContainEqual({
      href: '#get-started',
      label: messages(locale).actions.getApp,
    });
    // prometeo:end mobile
  });

  it('offer to write to the project when it has no client', () => {
    expect(mainActions(locale, [])).toEqual([
      { href: `mailto:${CONTACT_EMAIL}`, label: messages(locale).actions.contact },
    ]);
  });
});
