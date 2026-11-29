// S15: comandos multilinha do autocompletar (ex.: `FOR(#i,0,10);\nNEXT;`)
// continuam na indentação da linha do cursor. Sem isto o Ace inseria o texto
// puro e `NEXT;` caía na coluna 0.

export function insertIndented(editor, data) {
	const filterText = editor.completer && editor.completer.completions && editor.completer.completions.filterText;
	if (filterText) {
		const range = editor.selection.getRange();
		range.start.column -= filterText.length;
		editor.session.remove(range);
	}
	const position = editor.getCursorPosition();
	const indent = (editor.session.getLine(position.row).match(/^[ \t]*/) || [''])[0];
	editor.insert(String(data.value).split('\n').join(`\n${indent}`));
}

const indentedCompleter = { insertMatch: insertIndented };

const cache = new WeakMap();

// Mesma lista transformada uma vez por array de comandos.
export function withIndentedInsert(commands) {
	if (!cache.has(commands)) {
		cache.set(commands, commands.map(item => (
			typeof item.value === 'string' && item.value.includes('\n') ? { ...item, completer: indentedCompleter } : item
		)));
	}
	return cache.get(commands);
}
