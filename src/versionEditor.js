// S15: o visualizador e a comparação de versões usam a mesma configuração do
// editor do rascunho (modo customizado, tab 2, sem o worker de lint de
// JavaScript, que acusava erros falsos no código de macro e Genjin).
import MacroModHighlight from './acemode/MacroMod';
import GenjinMode from './acemode/GenjinMode';

export const DRAFT_TAB_SIZE = 2;

export function draftMode(genjin) {
	return genjin ? new GenjinMode() : new MacroModHighlight();
}

export function applyDraftMode(editor, genjin) {
	const session = editor.getSession();
	session.setUseWorker(false);
	session.setMode(draftMode(genjin));
	session.setTabSize(DRAFT_TAB_SIZE);
	session.clearAnnotations();
}

// Editor lado a lado do react-ace (diff): cada metade recebe o mesmo modo.
export function applyDraftModeToSplit(split, genjin) {
	for (let index = 0; index < split.getSplits(); index += 1) {
		applyDraftMode(split.getEditor(index), genjin);
	}
}
