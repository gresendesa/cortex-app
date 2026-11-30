// B-037: client of the editor collection API (/cortex/collections...).
// Every change to an existing collection carries the revision the page loaded
// (expected_revision). Ordering the user's list is not content of any
// collection and has no revision: a stale list answers 409 order_conflict.
// Pure module, so it can be unit tested.

export const REVISION_CONFLICT_CODE = 'revision_conflict';
export const ORDER_CONFLICT_CODE = 'order_conflict';

// `request` is DataContext.libraryRequest: ({ method, path, data, success, error }).
export function collectionClient(request) {
	const call = (method, path, data) => new Promise((resolve, reject) => {
		request({ method, path, data, success: resolve, error: reject });
	});
	const one = (id) => `/collections/${id}`;
	return {
		list: () => call('get', '/collections'),
		get: (id) => call('get', one(id)),
		create: ({ name, description = '' }) => call('post', '/collections', { name, description }),
		update: (collection, changes) =>
			call('patch', one(collection.id), { ...changes, expected_revision: collection.revision }),
		remove: (collection) =>
			call('delete', one(collection.id), { expected_revision: collection.revision }),
		reorderCollections: (ids) => call('post', '/collections/order', { collections: ids }),
		// `items`: [{ project_id } | { template_id } | { import_path }]. Answer has `added`.
		addItems: (collection, items) =>
			call('post', `${one(collection.id)}/items`, { items, expected_revision: collection.revision }),
		removeItems: (collection, itemIds) =>
			call('delete', `${one(collection.id)}/items`, { item_ids: itemIds, expected_revision: collection.revision }),
		reorderItems: (collection, itemIds) =>
			call('post', `${one(collection.id)}/items/order`, { item_ids: itemIds, expected_revision: collection.revision }),
	};
}

// A 409 that means "what you see is stale": the page reloads (decision 4).
export function isStaleConflict(error) {
	if (!error || error.status !== 409 || !error.data) return false;
	return error.data.code === REVISION_CONFLICT_CODE || error.data.code === ORDER_CONFLICT_CODE;
}

// Decision 6: what opening an element does.
//   { type: 'route', path }  editable project (its current editor) or own template (/libs)
//   { type: 'read', importPath }  public project or template of someone else, read only
//   { type: 'none' }  unavailable: only "remove from collection"
export function openAction(item) {
	if (!item || item.status !== 'available') return { type: 'none' };
	if (item.read_only) return { type: 'read', importPath: item.import_path };
	if (item.kind === 'template') return { type: 'route', path: '/libs' };
	const path = item.project_kind === 'structured' ? `/project/${item.project_id}` : `/project/flat/${item.project_id}`;
	return { type: 'route', path };
}

// Splits an import path the way InfoButton does for getTemplateInfo:
// 'dev.@.project' -> { library: 'dev.@', name: 'project' }; 'dev.lib.tpl' -> { library: 'dev.lib', name: 'tpl' }.
export function templateInfoArgs(importPath) {
	const parts = String(importPath || '').split('.');
	if (parts.length < 2) return null;
	if (parts.length >= 3 && parts[1] === '@') return { library: `${parts[0]}.@`, name: parts[2] };
	return { library: parts.slice(0, -1).join('.'), name: parts[parts.length - 1] };
}

export const KIND_LABELS = { flat: 'Flat', genjin: 'Genjin', structured: 'CTRL', template: 'Template' };

export function kindLabel(item) {
	if (!item) return '';
	return item.kind === 'template' ? KIND_LABELS.template : (KIND_LABELS[item.project_kind] || 'Project');
}

// Picker selection: a stable key per target, so the same element is never sent twice.
export function targetKey(target) {
	if (target.project_id !== undefined) return `p:${target.project_id}`;
	if (target.template_id !== undefined) return `t:${target.template_id}`;
	return `i:${target.import_path}`;
}

// Elements are identified by item_id, not id.
export function moveItemUpIds(items, itemId) {
	const ids = items.map(item => item.item_id);
	const index = ids.indexOf(itemId);
	if (index <= 0) return null;
	[ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
	return ids;
}
