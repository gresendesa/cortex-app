import { collectionClient, isStaleConflict, moveItemUpIds } from './collectionClient';

function recorder(response = {}) {
	const calls = [];
	const request = ({ method, path, data, success }) => { calls.push({ method, path, data }); success(response); };
	return { calls, client: collectionClient(request) };
}

const collection = { id: 7, name: 'miner', revision: 'sha256:r1' };

test('reads list and one collection', async () => {
	const { calls, client } = recorder({ collections: [] });
	await client.list();
	await client.get(7);
	expect(calls).toEqual([
		{ method: 'get', path: '/collections', data: undefined },
		{ method: 'get', path: '/collections/7', data: undefined },
	]);
});

test('create sends name and description only', async () => {
	const { calls, client } = recorder({ collection: {} });
	await client.create({ name: 'miner', description: 'ores', extra: 'x' });
	await client.create({ name: 'other' });
	expect(calls).toEqual([
		{ method: 'post', path: '/collections', data: { name: 'miner', description: 'ores' } },
		{ method: 'post', path: '/collections', data: { name: 'other', description: '' } },
	]);
});

test('every change of an existing collection carries the loaded revision', async () => {
	const { calls, client } = recorder({ collection: {} });
	await client.update(collection, { name: 'mine' });
	await client.remove(collection);
	await client.addItems(collection, [{ project_id: 253 }, { import_path: 'federal.kit.ores' }]);
	await client.removeItems(collection, [3]);
	await client.reorderItems(collection, [2, 1]);
	expect(calls).toEqual([
		{ method: 'patch', path: '/collections/7', data: { name: 'mine', expected_revision: 'sha256:r1' } },
		{ method: 'delete', path: '/collections/7', data: { expected_revision: 'sha256:r1' } },
		{ method: 'post', path: '/collections/7/items', data: {
			items: [{ project_id: 253 }, { import_path: 'federal.kit.ores' }], expected_revision: 'sha256:r1' } },
		{ method: 'delete', path: '/collections/7/items', data: { item_ids: [3], expected_revision: 'sha256:r1' } },
		{ method: 'post', path: '/collections/7/items/order', data: { item_ids: [2, 1], expected_revision: 'sha256:r1' } },
	]);
});

test('ordering the list sends ids only', async () => {
	const { calls, client } = recorder({});
	await client.reorderCollections([5, 3]);
	expect(calls).toEqual([{ method: 'post', path: '/collections/order', data: { collections: [5, 3] } }]);
});

test('errors reject with status and data', async () => {
	const request = ({ error }) => error({ status: 409, data: { code: 'revision_conflict' }, message: 'changed' });
	await expect(collectionClient(request).get(1)).rejects.toEqual({ status: 409, data: { code: 'revision_conflict' }, message: 'changed' });
});

test('stale conflicts are revision_conflict and order_conflict only', () => {
	expect(isStaleConflict({ status: 409, data: { code: 'revision_conflict' } })).toBe(true);
	expect(isStaleConflict({ status: 409, data: { code: 'order_conflict' } })).toBe(true);
	expect(isStaleConflict({ status: 409, data: { code: 'name_taken' } })).toBe(false);
	expect(isStaleConflict({ status: 428, data: { code: 'revision_required' } })).toBe(false);
	expect(isStaleConflict(null)).toBe(false);
});

test('moving an element up uses item_id', () => {
	const items = [{ item_id: 1 }, { item_id: 2 }, { item_id: 3 }];
	expect(moveItemUpIds(items, 3)).toEqual([1, 3, 2]);
	expect(moveItemUpIds(items, 1)).toBeNull();
});
