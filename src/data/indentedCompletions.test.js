import ace from 'ace-builds';
import { insertIndented, withIndentedInsert } from './indentedCompletions';
import { plainCortexMacroModCommands } from './PlainCortexMacroModCommands';

function editorWith(text, row, column) {
	const editor = ace.edit(document.createElement('div'));
	editor.setValue(text, -1);
	editor.moveCursorTo(row, column);
	return editor;
}

test('multiline commands keep the indentation of the cursor line', () => {
	const editor = editorWith('DO;\n  FO', 1, 4);
	editor.completer = { completions: { filterText: 'FO' } };
	insertIndented(editor, { value: 'FOR(#i,0,10);\nNEXT;' });
	expect(editor.getValue()).toBe('DO;\n  FOR(#i,0,10);\n  NEXT;');
});

test('only multiline commands get the indent-aware insert, once per list', () => {
	const list = withIndentedInsert(plainCortexMacroModCommands);
	const forLoop = list.find(item => item.value === 'FOR(#i,0,10);\nNEXT;');
	expect(forLoop.completer.insertMatch).toBe(insertIndented);
	expect(list.find(item => !String(item.value).includes('\n')).completer).toBeUndefined();
	expect(withIndentedInsert(plainCortexMacroModCommands)).toBe(list);
});
