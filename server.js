// server.js
//
// Serves only the compiled React bundle. Never serve the application root:
// it would expose .git, sources and local configuration (B-030).

const express = require('express');
const path = require('path');

function createApp(buildDir = path.join(__dirname, 'build')) {
	const app = express();
	const indexFile = path.join(buildDir, 'index.html');

	app.disable('x-powered-by');

	app.get('/ping', function (req, res) {
		return res.send('pong');
	});

	app.use(express.static(buildDir, { dotfiles: 'ignore', index: false }));

	// SPA fallback: any other GET receives index.html, never a file outside build/.
	app.get('/*', function (req, res) {
		res.sendFile(indexFile);
	});

	return app;
}

if (require.main === module) {
	const port = process.env.PORT || 80;
	createApp().listen(port);
}

module.exports = { createApp };
