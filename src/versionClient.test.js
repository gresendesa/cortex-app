import {
	editorFields, isDraftDirty, isValidVersionName, launchPlan, normalizeVersionName, suggestedVersionName,
	versionAuthorLabel, versionClient, versionErrorMessage, versionPath,
} from './versionClient';

function recorder() {
	const calls = [];
	const request = ({ method, path, data, success }) => { calls.push({ method, path, data }); success({ ok: true }); };
	return { calls, client: versionClient(request) };
}

test('every call hits the versions API with the draft revision where it matters', async () => {
	const { calls, client } = recorder();
	await client.list(7);
	await client.get(7, 3);
	await client.create(7, { name: 'antes-da-ia', expectedRevision: 'sha256:r1' });
	await client.compare(7, 3);
	await client.compare(7, 3, 5);
	await client.restore(7, 3, 'sha256:r2');
	await client.setDefault(7, 3);
	await client.update(7, 3, { name: 'x' });
	await client.remove(7, 3);
	await client.launchDefault(7);
	await client.registerAndLaunch(7, { name: 'n', expectedRevision: 'sha256:r3' });
	expect(calls).toEqual([
		{ method: 'get', path: '/project/7/versions', data: undefined },
		{ method: 'get', path: '/project/7/versions/3', data: undefined },
		{ method: 'post', path: '/project/7/versions', data: { name: 'antes-da-ia', description: '', expected_revision: 'sha256:r1' } },
		{ method: 'get', path: '/project/7/versions/3/compare?with=draft', data: undefined },
		{ method: 'get', path: '/project/7/versions/3/compare?with=5', data: undefined },
		{ method: 'post', path: '/project/7/versions/3/restore', data: { expected_revision: 'sha256:r2' } },
		{ method: 'post', path: '/project/7/versions/3/default', data: {} },
		{ method: 'patch', path: '/project/7/versions/3', data: { name: 'x' } },
		{ method: 'delete', path: '/project/7/versions/3', data: undefined },
		{ method: 'post', path: '/project/7/launch', data: {} },
		{ method: 'post', path: '/project/7/versions/launch', data: { name: 'n', description: '', expected_revision: 'sha256:r3' } },
	]);
});

test('errors reject with the server payload', async () => {
	const client = versionClient(({ error }) => error({ status: 409, data: { code: 'name_taken' }, message: 'x' }));
	await expect(client.create(1, { name: 'a', expectedRevision: 'r' })).rejects.toEqual(
		{ status: 409, data: { code: 'name_taken' }, message: 'x' });
	expect(versionErrorMessage({ data: { code: 'name_taken' } })).toMatch(/Já existe/);
	expect(versionErrorMessage({ data: { code: 'not_found' } })).toMatch(/excluída/);
});

test('names are normalized like the server', () => {
	expect(normalizeVersionName('  antes \t da  ia ')).toBe('antes da ia');
	expect(isValidVersionName('   ')).toBe(false);
	expect(isValidVersionName('x'.repeat(128))).toBe(true);
	expect(isValidVersionName('x'.repeat(129))).toBe(false);
});

test('suggested name is day-month-hour', () => {
	expect(suggestedVersionName(new Date(2026, 10, 29, 16, 20))).toBe('29-11-16h20');
	expect(suggestedVersionName(new Date(2026, 0, 3, 7, 5))).toBe('03-01-07h05');
});

test('launch plan follows decision 8', () => {
	expect(launchPlan({ canManage: true, differsFromDefault: false })).toBe('launch');
	expect(launchPlan({ canManage: false, differsFromDefault: false })).toBe('launch');
	expect(launchPlan({ canManage: true, differsFromDefault: true })).toBe('register');
	expect(launchPlan({ canManage: false, differsFromDefault: true })).toBe('launch-default-warning');
});

test('dirty detection ignores missing optional fields', () => {
	const saved = editorFields({ name: 'p', code: 'LOG(1);', csid: 'p', type: 'onChat' }, false);
	expect(isDraftDirty(saved, editorFields({ name: 'p', code: 'LOG(1);', csid: 'p', type: 'onChat', public: false, description: '' }, false))).toBe(false);
	expect(isDraftDirty(saved, editorFields({ name: 'p', code: 'LOG(2);', csid: 'p', type: 'onChat' }, false))).toBe(true);
	expect(isDraftDirty(saved, editorFields({ name: 'p', code: 'LOG(1);', csid: 'p', type: 'onChat' }, true))).toBe(true);
});

test('labels and paths', () => {
	expect(versionAuthorLabel({ author: 'ana', author_kind: 'agent' })).toBe('ana (agente)');
	expect(versionAuthorLabel({ author: null, author_kind: 'system' })).toBe('migração');
	expect(versionPath(7, 3)).toBe('/project/flat/7/v/3');
	expect(versionPath(7, null)).toBe('/project/flat/7');
});
