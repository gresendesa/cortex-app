// B-031: os modos customizados rodam sobre ace-builds (sem brace).
import ace from 'ace-builds';
import MacroModHighlight from './MacroMod';
import GenjinMode from './GenjinMode';
import AuxMode from './MacroMod-Aux';

const tokens = (mode, line) => mode.getTokenizer().getLineTokens(line, 'start').tokens;

test('modes extend the ace-builds java mode, the only Ace in the bundle', () => {
  const Java = ace.require('ace/mode/java').Mode;
  for (const Mode of [MacroModHighlight, GenjinMode, AuxMode]) {
    const mode = new Mode();
    expect(mode).toBeInstanceOf(Java);
    expect(typeof mode.getTokenizer).toBe('function');
  }
  expect(window.ace.acequire).toBeUndefined();
});

test('macro and genjin modes tokenize source', () => {
  const macro = tokens(new MacroModHighlight(), 'LOG("ok"); // c');
  expect(macro.map(t => t.value).join('')).toBe('LOG("ok"); // c');
  expect(macro.some(t => /comment/.test(t.type))).toBe(true);
  const genjin = tokens(new GenjinMode(), 'x = 1 # c');
  expect(genjin.map(t => t.value).join('')).toBe('x = 1 # c');
});
