// Regression tests for B-030: the server must expose build/ only.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApp } = require('../server');

const INDEX = '<!doctype html><html><body>rocket-index</body></html>';

function makeFixture() {
	const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-server-'));
	const build = path.join(root, 'build');
	fs.mkdirSync(path.join(build, 'static', 'js'), { recursive: true });
	fs.writeFileSync(path.join(build, 'index.html'), INDEX);
	fs.writeFileSync(path.join(build, 'favicon.ico'), 'ICO');
	fs.writeFileSync(path.join(build, 'static', 'js', 'main.js'), 'console.log(1)');
	fs.writeFileSync(path.join(build, '.hidden'), 'HIDDEN-IN-BUILD');
	// Files that live next to build/ in the app root and must never be served.
	fs.mkdirSync(path.join(root, '.git'), { recursive: true });
	fs.writeFileSync(path.join(root, '.git', 'config'), 'GIT-CONFIG');
	fs.writeFileSync(path.join(root, '.env'), 'SECRET=1');
	fs.writeFileSync(path.join(root, 'package.json'), '{"name":"leak"}');
	fs.mkdirSync(path.join(root, 'src'));
	fs.writeFileSync(path.join(root, 'src', 'server.js'), 'SOURCE');
	return { root, build };
}

async function withServer(fn) {
	const { root, build } = makeFixture();
	const server = createApp(build).listen(0);
	await new Promise((resolve) => server.once('listening', resolve));
	const base = `http://127.0.0.1:${server.address().port}`;
	try {
		await fn(base);
	} finally {
		await new Promise((resolve) => server.close(resolve));
		fs.rmSync(root, { recursive: true, force: true });
	}
}

async function get(base, p) {
	const res = await fetch(base + p);
	return { status: res.status, body: await res.text() };
}

test('serves the ping endpoint and build assets', async () => {
	await withServer(async (base) => {
		assert.deepStrictEqual(await get(base, '/ping'), { status: 200, body: 'pong' });
		assert.strictEqual((await get(base, '/favicon.ico')).body, 'ICO');
		assert.strictEqual((await get(base, '/static/js/main.js')).body, 'console.log(1)');
		assert.strictEqual((await get(base, '/')).body, INDEX);
		assert.strictEqual((await get(base, '/project/123')).body, INDEX);
	});
});

const FORBIDDEN = [
	'/.git/config',
	'/.env',
	'/package.json',
	'/src/server.js',
	'/server.js',
	'/.hidden',
	'/../package.json',
	'/%2e%2e/package.json',
	'/build/../.git/config',
];

for (const p of FORBIDDEN) {
	test(`never exposes ${p}`, async () => {
		await withServer(async (base) => {
			const { status, body } = await get(base, p);
			assert.ok(status === 200 || status === 404 || status === 400, `unexpected ${status}`);
			for (const leaked of ['GIT-CONFIG', 'SECRET=1', '"leak"', 'SOURCE', 'HIDDEN-IN-BUILD', 'createApp']) {
				assert.ok(!body.includes(leaked), `${p} leaked ${leaked}`);
			}
		});
	});
}
