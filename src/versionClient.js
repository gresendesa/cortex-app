// B-026: client of the project versions API (/cortex/project/<id>/versions/...).
// Versions are immutable restore points of the draft; one of them is the
// default that imports, public projects and Launch use. Pure module, so it can
// be unit tested. `request` is DataContext.libraryRequest:
// ({ method, path, data, success, error }) with error({ status, data, message }).

export const VERSION_NAME_MAX = 128;

export function versionClient(request) {
	const call = (method, path, data) => new Promise((resolve, reject) => {
		request({ method, path, data, success: resolve, error: reject });
	});
	const base = (projectId) => `/project/${projectId}/versions`;
	const item = (projectId, versionId) => `${base(projectId)}/${versionId}`;
	return {
		list: (projectId) => call('get', base(projectId)),
		get: (projectId, versionId) => call('get', item(projectId, versionId)),
		// `expectedRevision` is the draft revision the user is looking at.
		create: (projectId, { name, description = '', expectedRevision }) =>
			call('post', base(projectId), { name, description, expected_revision: expectedRevision }),
		compare: (projectId, versionId, other = 'draft') =>
			call('get', `${item(projectId, versionId)}/compare?with=${encodeURIComponent(other)}`),
		restore: (projectId, versionId, expectedRevision) =>
			call('post', `${item(projectId, versionId)}/restore`, { expected_revision: expectedRevision }),
		setDefault: (projectId, versionId) => call('post', `${item(projectId, versionId)}/default`, {}),
		update: (projectId, versionId, changes) => call('patch', item(projectId, versionId), changes),
		remove: (projectId, versionId) => call('delete', item(projectId, versionId)),
		launchDefault: (projectId) => call('post', `/project/${projectId}/launch`, {}),
		registerAndLaunch: (projectId, { name, description = '', expectedRevision }) =>
			call('post', `${base(projectId)}/launch`, { name, description, expected_revision: expectedRevision }),
	};
}

export function normalizeVersionName(name) {
	return String(name || '').split(/\s+/).filter(Boolean).join(' ');
}

export function isValidVersionName(name) {
	const normalized = normalizeVersionName(name);
	return normalized.length > 0 && normalized.length <= VERSION_NAME_MAX;
}

// Name suggested by the one-step Launch: day-month-hour "29-11-16h20".
export function suggestedVersionName(date = new Date()) {
	const pad = (value) => String(value).padStart(2, '0');
	return `${pad(date.getDate())}-${pad(date.getMonth() + 1)}-${pad(date.getHours())}h${pad(date.getMinutes())}`;
}

// What the Launch button does (decision 8):
//  - draft equal to the default: launch the default;
//  - owner with a different draft: register, set as default and launch;
//  - collaborator with a different draft: launch the default, warning that the draft does not go.
export function launchPlan({ canManage, differsFromDefault }) {
	if (!differsFromDefault) return 'launch';
	return canManage ? 'register' : 'launch-default-warning';
}

export function versionAuthorLabel(version) {
	if (!version) return '';
	if (version.author_kind === 'agent') return `${version.author || '?'} (agente)`;
	if (version.author_kind === 'system') return 'migração';
	return version.author || '?';
}

export function versionPath(projectId, versionId) {
	return versionId ? `/project/flat/${projectId}/v/${versionId}` : `/project/flat/${projectId}`;
}

export function versionErrorMessage(error) {
	if (!error) return 'Erro desconhecido';
	if (typeof error === 'string') return error;
	const code = error.data && error.data.code;
	const messages = {
		not_found: 'Esta versão não existe ou foi excluída.',
		name_taken: 'Já existe uma versão com esse nome neste projeto.',
		invalid_name: 'Nome de versão inválido.',
		revision_conflict: 'O rascunho mudou depois que você o abriu. Recarregue antes de continuar.',
		revision_required: 'Este editor está desatualizado. Recarregue a página.',
		default_version: 'A versão padrão não pode ser excluída.',
		owner_required: 'Só o dono do projeto pode fazer isso.',
		versions_not_supported: 'Esta operação não está disponível para projetos ctrl (versões ctrl são somente leitura no editor).',
	};
	return messages[code] || error.message || (error.data && error.data.detail) || 'Erro desconhecido';
}

// Editor fields of a macro, normalized so a loaded macro and the edited
// fields compare equal when nothing changed.
export function editorFields(macro = {}, genjin = false) {
	return {
		name: macro.name || '', code: macro.code || '', csid: macro.csid || '',
		description: macro.description || '', type: macro.type || '', public: !!macro.public, genjin: !!genjin,
	};
}

// True when the editor fields differ from the macro last loaded/saved.
export function isDraftDirty(saved, edited) {
	if (!saved) return false;
	return Object.keys(edited).some(key => JSON.stringify(saved[key]) !== JSON.stringify(edited[key]));
}
