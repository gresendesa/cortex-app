// B-029: client of the granular library/template API (/cortex/libraries/...).
// Every write sends only the object being changed; saves of existing content
// carry the revision the editor loaded. Pure module, so it can be unit tested.

export const NAME_PATTERN = /^[a-zA-Z0-9À-ÿ·•_-]+$/;

export function isValidName(name) {
	return typeof name === 'string' && NAME_PATTERN.test(name);
}

// `request` is DataContext.libraryRequest: ({ method, path, data, success, error }).
export function libraryClient(request) {
	const call = (method, path, data) => new Promise((resolve, reject) => {
		request({ method, path, data, success: resolve, error: reject });
	});
	const lib = (id) => `/libraries/${id}`;
	const tpl = (libraryId, templateId) => `${lib(libraryId)}/templates/${templateId}`;
	return {
		list: () => call('get', '/libraries'),
		createLibrary: ({ name, description = '', visible = false }) =>
			call('post', '/libraries', { name, description, visible }),
		updateLibrary: (library, changes) =>
			call('patch', lib(library.id), { ...changes, expected_revision: library.revision }),
		deleteLibrary: (library) =>
			call('delete', lib(library.id), { expected_revision: library.revision }),
		reorderLibraries: (ids) => call('post', '/libraries/order', { libraries: ids }),
		createTemplate: (libraryId, { name, description = '', code = '' }) =>
			call('post', `${lib(libraryId)}/templates`, { name, description, code }),
		getTemplate: (libraryId, templateId) => call('get', tpl(libraryId, templateId)),
		// `revision` is what the editor loaded; `overwrite` binds an explicit
		// overwrite to the current revision returned by a 409.
		saveTemplate: (libraryId, template, { overwrite = null } = {}) => {
			const body = { name: template.name, description: template.description, code: template.code };
			if (overwrite) body.overwrite_revision = overwrite;
			else body.expected_revision = template.revision;
			return call('patch', tpl(libraryId, template.id), body);
		},
		deleteTemplate: (libraryId, template) =>
			call('delete', tpl(libraryId, template.id), { expected_revision: template.revision }),
		reorderTemplates: (libraryId, ids) => call('post', `${lib(libraryId)}/templates/order`, { templates: ids }),
	};
}

// Returns the ids with `id` swapped with the item above it, or null at the top.
export function moveUpIds(list, id) {
	const ids = list.map(item => item.id);
	const index = ids.indexOf(id);
	if (index <= 0) return null;
	[ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
	return ids;
}

export function sortByIds(list, ids) {
	const byId = new Map(list.map(item => [item.id, item]));
	return ids.map(id => byId.get(id)).filter(Boolean);
}

export function replaceById(list, item) {
	return list.map(current => (current.id === item.id ? { ...current, ...item } : current));
}

export function removeById(list, id) {
	return list.filter(item => item.id !== id);
}

// Keeps the library summary in sync after a template save/create (no code in summaries).
export function templateSummary(template) {
	const { code, ...summary } = template;
	return summary;
}

export function errorMessage(error) {
	if (!error) return 'Unknown error';
	if (typeof error === 'string') return error;
	return error.message || (error.data && error.data.detail) || 'Unknown error';
}
