/* eslint-disable import/no-webpack-loader-syntax */
// B-031: resolvedor mínimo do Ace. `ace-builds/webpack-resolver` registrava
// os 414 módulos do Ace como arquivos emitidos (15 MB minificados a cada build);
// os editores importam estaticamente os modos, temas e extensões que usam, e só
// estes módulos são carregados sob demanda pelo Ace em tempo de execução.
import ace from 'ace-builds';

const urls = {
	// Worker de anotações do modo javascript.
	'ace/mode/javascript_worker': require('file-loader?esModule=false!ace-builds/src-noconflict/worker-javascript.js'),
	// Snippets de ext-language_tools (enableSnippets) para os modos em uso:
	// javascript e os modos customizados, que estendem java.
	'ace/snippets/javascript': require('file-loader?esModule=false!ace-builds/src-noconflict/snippets/javascript.js'),
	'ace/snippets/java': require('file-loader?esModule=false!ace-builds/src-noconflict/snippets/java.js'),
	'ace/snippets/text': require('file-loader?esModule=false!ace-builds/src-noconflict/snippets/text.js'),
	// Único tema da lista de temas que os editores não importam estaticamente.
	'ace/theme/crimson_editor': require('file-loader?esModule=false!ace-builds/src-noconflict/theme-crimson_editor.js'),
};

Object.entries(urls).forEach(([name, url]) => ace.config.setModuleUrl(name, url));

export const ACE_MODULE_URLS = Object.keys(urls);
