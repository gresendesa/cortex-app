// B-039: pure helpers of the collection workspace (sidebar + editor tabs).
// A tab is identified like a picker target: 'p:<project_id>' or 't:<template_id>',
// so an element of the collection and the tab that edits it share one key.

import { targetKey } from './collectionClient';

// What a tab opens (decision 8):
//   { kind: 'project', projectId }                 editable project (EmbeddedProject)
//   { kind: 'template', templateId, libraryId, libraryName }  own template (EmbeddedTemplate)
//   { kind: 'read', importPath }                   public project or template, read only
// Unavailable elements open nothing (null).
export function tabForItem(item) {
	if (!item || item.status !== 'available') return null;
	const key = itemKey(item);
	const name = item.name;
	if (item.read_only) return { key, name, kind: 'read', importPath: item.import_path };
	if (item.kind === 'template') {
		return { key, name, kind: 'template', templateId: item.template_id, libraryId: item.library_id, libraryName: item.library || '' };
	}
	return { key, name, kind: 'project', projectId: item.project_id };
}

export function itemKey(item) {
	if (!item || item.status !== 'available') return null;
	return item.kind === 'template' ? targetKey({ template_id: item.template_id }) : targetKey({ project_id: item.project_id });
}

// A copy made by "Save as new" (onOpenProject({ id, path })), outside the collection.
export function tabForProjectId(id) {
	return { key: targetKey({ project_id: Number(id) }), kind: 'project', projectId: Number(id) };
}

// The collection element of a tab, or undefined when the tab is outside it.
export function itemOfTab(items, key) {
	return (items || []).find((item) => itemKey(item) === key);
}

// Target to link a tab that is outside the collection ("Add to collection").
export function targetOfTab(tab) {
	if (tab.kind === 'project') return { project_id: tab.projectId };
	if (tab.kind === 'template') return { template_id: tab.templateId };
	return { import_path: tab.importPath };
}

// Opening an element focuses its tab, or appends a new one.
export function openTab(tabs, tab) {
	return tabs.some((t) => t.key === tab.key) ? tabs : [...tabs, tab];
}

// Closing returns the remaining tabs and the next active one (right neighbour first).
export function closeTab(tabs, key, active) {
	const index = tabs.findIndex((t) => t.key === key);
	if (index < 0) return { tabs, active };
	const rest = tabs.filter((t) => t.key !== key);
	if (active !== key) return { tabs: rest, active };
	const next = rest[index] || rest[index - 1] || null;
	return { tabs: rest, active: next ? next.key : null };
}

// Drag and drop: the full list of item ids with one element moved, or null when nothing changes.
export function moveItemIds(items, from, to) {
	if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return null;
	const ids = items.map((item) => item.item_id);
	const [moved] = ids.splice(from, 1);
	ids.splice(to, 0, moved);
	return ids;
}

// Decision 11: open tabs and the active one per collection, only as a convenience.
export const storageKey = (collectionId) => `rocket.collection.${collectionId}.tabs`;

export function saveTabs(collectionId, tabs, active, storage = window.localStorage) {
	try {
		storage.setItem(storageKey(collectionId), JSON.stringify({ open: tabs.map((t) => t.key), active }));
	} catch (e) {
		// Storage can be unavailable (private window, blocked site data): tabs just are not remembered.
	}
}

// Restores only tabs of elements that are still available in the collection.
export function restoreTabs(collectionId, items, storage = window.localStorage) {
	let saved = null;
	try {
		saved = JSON.parse(storage.getItem(storageKey(collectionId)) || 'null');
	} catch (e) {
		saved = null;
	}
	if (!saved || !Array.isArray(saved.open)) return { tabs: [], active: null };
	const tabs = [];
	saved.open.forEach((key) => {
		const tab = tabForItem(itemOfTab(items, key));
		if (tab && !tabs.some((t) => t.key === tab.key)) tabs.push(tab);
	});
	const active = tabs.some((t) => t.key === saved.active) ? saved.active : (tabs[0] ? tabs[0].key : null);
	return { tabs, active };
}

export const LEAVE_MESSAGE = 'There are unsaved changes in open tabs. Leave this page and lose them?';
