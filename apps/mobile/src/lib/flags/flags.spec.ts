import { createFlags, parseFlagOverrides, resolveFlags } from './index';

/** Flags as a project declares them in FLAGS (the template declares none). */
const DECLARED = {
  darkLaunch: { default: false, description: 'A feature shipped dark.' },
  rollout: { default: true, description: 'A feature being rolled out.' },
};

describe('feature flags', () => {
  it('parses overrides, ignoring names not declared and bad values', () => {
    expect(parseFlagOverrides('darkLaunch=true,unknown=true,darkLaunch=maybe', DECLARED)).toEqual({
      darkLaunch: true,
    });
    expect(parseFlagOverrides('constructor=true,toString=false', DECLARED)).toEqual({});
    expect(parseFlagOverrides(undefined, DECLARED)).toEqual({});
  });

  it('resolves every flag from its default unless overridden', () => {
    expect(resolveFlags(DECLARED, {})).toEqual({ darkLaunch: false, rollout: true });
    expect(resolveFlags(DECLARED, { rollout: false })).toEqual({
      darkLaunch: false,
      rollout: false,
    });
  });

  it('answers for a build, from its overrides', () => {
    const flags = createFlags(DECLARED, 'darkLaunch=true');
    expect(flags.isEnabled('darkLaunch')).toBe(true);
    expect(flags.isEnabled('rollout')).toBe(true);
    expect(createFlags(DECLARED, undefined).isEnabled('darkLaunch')).toBe(false);
  });
});
