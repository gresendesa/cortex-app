import { isValidName, libraryClient, moveUpIds, sortByIds, templateSummary } from './libraryClient';

function recorder(response = {}) {
	const calls = [];
	const request = ({ method, path, data, success }) => { calls.push({ method, path, data }); success(response); };
	return { calls, client: libraryClient(request) };
}

test('saving a template sends only that template with the loaded revision', async () => {
	const { calls, client } = recorder({ template: {} });
	await client.saveTemplate(3, { id: 9, name: 'a', description: 'd', code: 'A();', revision: 'sha256:r1', extra: 'x' });
	expect(calls).toEqual([{
		method: 'patch', path: '/libraries/3/templates/9',
		data: { name: 'a', description: 'd', code: 'A();', expected_revision: 'sha256:r1' },
	}]);
});

test('an explicit overwrite is bound to the current revision, not the stale one', async () => {
	const { calls, client } = recorder({ template: {} });
	await client.saveTemplate(3, { id: 9, name: 'a', description: '', code: 'X', revision: 'sha256:old' }, { overwrite: 'sha256:cur' });
	expect(calls[0].data).toEqual({ name: 'a', description: '', code: 'X', overwrite_revision: 'sha256:cur' });
});

test('reordering sends ids only and deletes carry the revision', async () => {
	const { calls, client } = recorder({});
	await client.reorderTemplates(3, [2, 1]);
	await client.reorderLibraries([5, 3]);
	await client.deleteTemplate(3, { id: 9, revision: 'sha256:t' });
	await client.deleteLibrary({ id: 3, revision: 'sha256:l' });
	expect(calls).toEqual([
		{ method: 'post', path: '/libraries/3/templates/order', data: { templates: [2, 1] } },
		{ method: 'post', path: '/libraries/order', data: { libraries: [5, 3] } },
		{ method: 'delete', path: '/libraries/3/templates/9', data: { expected_revision: 'sha256:t' } },
		{ method: 'delete', path: '/libraries/3', data: { expected_revision: 'sha256:l' } },
	]);
});

test('errors reject with status and data', async () => {
	const request = ({ error }) => error({ status: 409, data: { code: 'revision_conflict' }, message: 'changed' });
	await expect(libraryClient(request).list()).rejects.toEqual({ status: 409, data: { code: 'revision_conflict' }, message: 'changed' });
});

test('helpers', () => {
	const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
	expect(moveUpIds(list, 3)).toEqual([1, 3, 2]);
	expect(moveUpIds(list, 1)).toBeNull();
	expect(sortByIds(list, [3, 1, 2]).map(i => i.id)).toEqual([3, 1, 2]);
	expect(templateSummary({ id: 1, code: 'x', name: 'a' })).toEqual({ id: 1, name: 'a' });
	expect(isValidName('ação_1-x')).toBe(true);
	expect(isValidName('a.b')).toBe(false);
	expect(isValidName('')).toBe(false);
});
