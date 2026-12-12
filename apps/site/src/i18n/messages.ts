// The shape of a dictionary: every text of the site in one language. Each
// language's file (en.ts, es.ts) satisfies it, so a text missing in one of
// them fails the type check and the build. The person's own facts (name,
// email, links) are the same in every language: src/lib/site.ts.

/** A label and its value, side by side (a fact about the person or a project). */
export interface Fact {
  readonly label: string;
  readonly value: string;
}

/** A line of a record: a name and when (a role and its years). */
export interface RecordLine {
  readonly name: string;
  readonly when: string;
}

/** A service: its name, and what it includes with how long each part takes. */
export interface Service {
  readonly name: string;
  readonly parts: readonly { readonly name: string; readonly detail: string }[];
}

export interface Messages {
  /** The language's own name, for the language link (English, Español). */
  readonly languageName: string;
  readonly skipToContent: string;
  /** What the owner does, in a few words: the home page's title. */
  readonly role: string;
  /** What a shared link shows: the page's description and the picture's. */
  readonly description: string;
  readonly shareImageAlt: string;
  readonly nav: {
    readonly label: string;
    readonly work: string;
    readonly about: string;
    readonly contact: string;
    /** The language link's accessible name: "Read this page in …". */
    readonly otherLanguage: string;
  };
  readonly hero: {
    /** One sentence: who the person is and what they do. */
    readonly sentence: string;
    readonly action: string;
  };
  readonly work: {
    readonly heading: string;
    readonly viewProject: string;
    readonly allWork: string;
    /** The index of every project (/work/). */
    readonly indexTitle: string;
    readonly indexLead: string;
    readonly year: string;
    readonly discipline: string;
    readonly links: string;
    readonly next: string;
  };
  readonly about: {
    readonly heading: string;
    readonly facts: readonly Fact[];
    /** The paragraph that opens the section: five lines or so. */
    readonly paragraph: string;
    readonly records: readonly {
      readonly heading: string;
      readonly lines: readonly RecordLine[];
    }[];
  };
  readonly services: {
    /** One short word, set as wide as the page. */
    readonly heading: string;
    /** How working together starts: one or two sentences. */
    readonly lead: string;
    readonly items: readonly Service[];
  };
  readonly contact: {
    readonly heading: string;
    /** The rows under the email address: where, when, and how soon. */
    readonly rows: readonly string[];
    /** One word, then the round button that writes the email. */
    readonly greeting: string;
    readonly action: string;
    /** The subject an email from the site starts with. */
    readonly subject: string;
  };
  readonly footer: {
    /** The closing invitation, on two lines. */
    readonly invitation: readonly [string, string];
    readonly action: string;
    readonly elsewhere: string;
    readonly rights: string;
  };
  readonly notFound: {
    readonly title: string;
    readonly heading: string;
    readonly body: string;
    readonly action: string;
  };
}
