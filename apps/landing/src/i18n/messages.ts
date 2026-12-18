// The shape of every dictionary: a text added here must be written in each
// language (en.ts, es.ts) before the site compiles.

/** A headline as it is set: two lines, broken where the words read best. */
export type TwoLines = readonly [string, string];

// prometeo:begin marketing
/** A capability, or a step of how it works: its name and its sentence. */
export interface Capability {
  readonly name: string;
  readonly description: string;
}
// prometeo:end marketing

/** A section of a text page (privacy): a heading and its paragraphs. */
export interface TextSection {
  readonly heading: string;
  readonly paragraphs: readonly string[];
}

export interface Messages {
  /** The language's own name, as the language links show it. */
  readonly languageName: string;
  readonly skipToContent: string;
  /** What the shared picture shows (public/og.png), for those who cannot see it. */
  readonly shareImageAlt: string;
  readonly header: {
    /** Accessible name of the navigation landmark. */
    readonly navigation: string;
  };
  /**
   * The ways into the product, one per client the project has: the header,
   * the hero, the closing section and the footer offer each of them. With no
   * client (a landing on its own), the hero offers to write to the project.
   */
  readonly actions: {
    /** The main action without a client: an email to CONTACT_EMAIL (lib/site.ts). */
    readonly contact: string;
    // prometeo:begin web
    /** The main action towards the web app (/app/). */
    readonly openWeb: string;
    /** The header's and footer's link to the web app. */
    readonly signIn: string;
    // prometeo:end web
    // prometeo:begin mobile
    /** Towards the store badges (the get-started section). */
    readonly getApp: string;
    // prometeo:end mobile
  };
  readonly home: {
    /** The page title (browser tab, search results), after the site's name. */
    readonly title: string;
    readonly description: string;
    readonly heading: TwoLines;
    readonly lead: string;
    // prometeo:begin web
    /** What the picture of the web app in a browser shows, for screen readers. */
    readonly browser: string;
    // prometeo:end web
    // prometeo:begin mobile
    /** What the picture of the app in the phone shows, for screen readers. */
    readonly phone: string;
    // prometeo:end mobile
  };
  // prometeo:begin marketing
  readonly capabilities: {
    readonly heading: string;
    readonly items: readonly [
      Capability,
      Capability,
      Capability,
      Capability,
      Capability,
      Capability,
    ];
  };
  readonly howItWorks: {
    readonly heading: string;
    readonly steps: readonly [Capability, Capability, Capability];
  };
  // prometeo:end marketing
  /** Where to start: one part per client the project has. */
  readonly getStarted: {
    readonly heading: string;
    // prometeo:begin web
    readonly web: { readonly heading: string; readonly body: string };
    // prometeo:end web
    // prometeo:begin mobile
    readonly mobile: {
      readonly heading: string;
      readonly body: string;
      /** Shown while no store listing exists (lib/stores.ts). */
      readonly soon: string;
      readonly appStore: string;
      readonly googlePlay: string;
    };
    // prometeo:end mobile
  };
  // prometeo:begin marketing
  readonly callToAction: {
    readonly heading: TwoLines;
    readonly body: string;
  };
  // prometeo:end marketing
  readonly footer: {
    readonly product: string;
    readonly privacy: string;
    // prometeo:begin api
    readonly deleteAccount: string;
    // prometeo:end api
    readonly languages: string;
    readonly rights: string;
    readonly backToTop: string;
  };
  readonly notFound: {
    readonly title: string;
    readonly heading: TwoLines;
    readonly body: string;
    readonly action: string;
  };
  // prometeo:begin mobile
  readonly openInApp: {
    readonly title: string;
    readonly heading: TwoLines;
    readonly lead: string;
    readonly steps: readonly [string, string, string];
    readonly action: string;
  };
  // prometeo:end mobile
  readonly privacy: {
    readonly title: string;
    readonly description: string;
    readonly heading: string;
    /** Shown on the page until the project writes its own legal text. */
    readonly templateNotice: string;
    readonly sections: readonly TextSection[];
  };
  // prometeo:begin api
  /** The account deletion page: there are accounts only with the product API. */
  readonly deleteAccount: {
    readonly title: string;
    readonly description: string;
    readonly heading: string;
    readonly lead: string;
    readonly byEmail: { readonly heading: string; readonly body: string; readonly subject: string };
    readonly deleted: TextSection;
    readonly kept: TextSection;
  };
  // prometeo:end api
  // prometeo:begin mobile
  /** The account deletion page's way from the app. */
  readonly deleteInApp: { readonly heading: string; readonly steps: readonly string[] };
  // prometeo:end mobile
  // prometeo:begin web
  /** The account deletion page's way on the web. */
  readonly deleteOnWeb: { readonly heading: string; readonly steps: readonly string[] };
  // prometeo:end web
}
