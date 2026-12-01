import { env } from '@/config/env';

// Feature flags (docs/mobile-architecture.md#feature-flags): every flag declared
// here with its default and why it exists, so shipping dark code is a
// reviewed decision. Values come from the defaults, overridden by
// EXPO_PUBLIC_FLAGS in development and preview builds. A remote provider
// (rollouts, experiments) plugs in as another source in resolveFlags();
// none is included: the choice is the project's.

/** A flag: its default, and why it exists. */
export interface FlagDeclaration {
  default: boolean;
  description: string;
}

type Declarations<Name extends string> = Readonly<Record<Name, FlagDeclaration>>;

// None yet: the template ships no feature behind a flag. A flag is declared as
//   newCheckout: { default: false, description: 'The new checkout, until it ships.' },
// and read with isEnabled('newCheckout').
export const FLAGS = {} as const satisfies Record<string, FlagDeclaration>;

export type FlagName = keyof typeof FLAGS;

function isDeclared<Name extends string>(declared: Declarations<Name>, name: string): name is Name {
  return Object.hasOwn(declared, name);
}

/** Parses "name=true,other=false"; names not declared, and bad values, are ignored. */
export function parseFlagOverrides<Name extends string>(
  value: string | undefined,
  declared: Declarations<Name>,
): Partial<Record<Name, boolean>> {
  const overrides: Partial<Record<Name, boolean>> = {};
  if (value === undefined) return overrides;
  for (const pair of value.split(',')) {
    const [name = '', setting] = pair.split('=');
    if (isDeclared(declared, name) && (setting === 'true' || setting === 'false')) {
      overrides[name] = setting === 'true';
    }
  }
  return overrides;
}

/** Every declared flag: its override, or else its default. */
export function resolveFlags<Name extends string>(
  declared: Declarations<Name>,
  overrides: Partial<Record<Name, boolean>>,
): Record<Name, boolean> {
  const values = {} as Record<Name, boolean>;
  for (const name of Object.keys(declared) as Name[]) {
    values[name] = overrides[name] ?? declared[name].default;
  }
  return values;
}

/** The declared flags as a build resolves them, from its overrides ("name=true,…"). */
export function createFlags<Name extends string>(
  declared: Declarations<Name>,
  overrides: string | undefined,
): { isEnabled: (name: Name) => boolean } {
  const values = resolveFlags(declared, parseFlagOverrides(overrides, declared));
  return { isEnabled: (name) => values[name] };
}

/** Whether a declared flag is on in this build. */
export const { isEnabled } = createFlags<FlagName>(FLAGS, env.EXPO_PUBLIC_FLAGS);
