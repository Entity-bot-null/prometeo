import { describe, expect, it } from 'vitest';
import { displayWidth, MONUMENT_CLASS, monumentClass, monumentLines, monumentSize } from './name';

describe('monumentLines', () => {
  it('keeps the lines given, without empty ones, two at most', () => {
    expect(monumentLines('Ada Ferrer', ['Ada', 'Ferrer'])).toEqual(['Ada', 'Ferrer']);
    expect(monumentLines('Ada Ferrer', [' Ada ', '', 'Ferrer', 'Extra'])).toEqual([
      'Ada',
      'Ferrer',
    ]);
  });

  it('splits the name at its last space when no line is given', () => {
    expect(monumentLines('María José Gutiérrez')).toEqual(['María José', 'Gutiérrez']);
    expect(monumentLines('  Ada   Ferrer ', [])).toEqual(['Ada', 'Ferrer']);
    expect(monumentLines('Ada Ferrer', ['', ' '])).toEqual(['Ada', 'Ferrer']);
  });

  it('keeps a one-word name on one line', () => {
    expect(monumentLines('Prince')).toEqual(['Prince']);
  });
});

describe('monumentSize', () => {
  it('sets the letters smaller as the longest line grows', () => {
    expect(monumentSize(['Ada', 'Ferrer'])).toBe('xl');
    expect(monumentSize(['Ferrers1'])).toBe('l');
    expect(monumentSize(['Herbariums1'])).toBe('m');
    expect(monumentSize(['Herbarium Mediterrani'])).toBe('s');
    expect(monumentSize([])).toBe('xl');
  });

  it('counts letters as a reader does: an accent or an emoji is one', () => {
    expect(monumentSize(['Ñandú'])).toBe('xl');
    expect(monumentSize(['Zoë🏳️‍🌈ab'])).toBe('xl');
  });
});

describe('monumentClass', () => {
  it('names the class of the step, written out whole', () => {
    expect(monumentClass(['Ada'])).toBe('monument-xl');
    expect(Object.values(MONUMENT_CLASS)).toEqual([
      'monument-s',
      'monument-m',
      'monument-l',
      'monument-xl',
    ]);
  });
});

describe('displayWidth', () => {
  it('adds the advance of each capital, case and accents aside', () => {
    expect(displayWidth('ada')).toBe(98 + 94 + 98);
    expect(displayWidth('Ádá')).toBe(displayWidth('ADA'));
    expect(displayWidth('I I')).toBe(36 + 20 + 36);
  });

  it('counts a letter it does not know as an average capital', () => {
    expect(displayWidth('李')).toBe(90);
  });
});
