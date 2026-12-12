// The shape of every dictionary: a text added here must be written in each
// language (en.ts, es.ts) before the site compiles.

/** A headline as it is set: two lines, broken where the words read best. */
export type TwoLines = readonly [string, string];

export interface Capability {
  readonly name: string;
  readonly description: string;
}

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
   * the hero, the closing section and the footer offer each of them.
   */
  readonly actions: {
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
  readonly callToAction: {
    readonly heading: TwoLines;
    readonly body: string;
  };
  readonly footer: {
    readonly product: string;
    readonly privacy: string;
    readonly deleteAccount: string;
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
  readonly deleteAccount: {
    readonly title: string;
    readonly description: string;
    readonly heading: string;
    readonly lead: string;
    // prometeo:begin mobile
    readonly inApp: { readonly heading: string; readonly steps: readonly string[] };
    // prometeo:end mobile
    // prometeo:begin web
    readonly onWeb: { readonly heading: string; readonly steps: readonly string[] };
    // prometeo:end web
    readonly byEmail: { readonly heading: string; readonly body: string; readonly subject: string };
    readonly deleted: TextSection;
    readonly kept: TextSection;
  };
}
