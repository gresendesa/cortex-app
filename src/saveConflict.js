// B-028: pure helpers for the editor save conflict flow.

export const REVISION_CONFLICT = 409;
export const REVISION_REQUIRED = 428;

export function isRevisionConflict(response) {
	return !!response && (response.status === REVISION_CONFLICT || response.status === REVISION_REQUIRED);
}

export function copyName(name) {
	return `${name || 'project'}-copy`;
}

export function projectPath(macro, id) {
	return macro && macro.protocol === 'CTRL' ? `/project/${id}` : `/project/flat/${id}`;
}

// S15: rotas dos editores (strings JS: em atributo JSX a barra de `\\d` não
// é processada e a rota não casava com nenhum id).
export const PROJECT_ROUTES = {
	genjin: '/project/genjin/:id(\\d+)',
	flat: '/project/flat/:id(\\d+)',
	ctrl: '/project/:id(\\d+)',
};

// S15: um projeto aberto pela URL do outro editor (flat × ctrl) vai para a rota certa.
export function wrongEditor(project, ctrlRoute) {
	if (!project || !project.macro) return false;
	return (project.macro.protocol === 'CTRL') !== ctrlRoute;
}

export function confirmationMatches(typed, projectName) {
	return typeof typed === 'string' && typeof projectName === 'string' && projectName.length > 0 && typed === projectName;
}

// Applies a successful save to the cached project entry without mutating it.
export function applySavedProject(macros, id, { macro, genjin, revision }) {
	return macros.map(m => {
		if (String(m.id) !== String(id)) return m;
		const next = { ...m, macro, date: Date.now() / 1000 };
		if (genjin !== null && genjin !== undefined) next.genjin = genjin;
		if (revision) next.revision = revision;
		return next;
	});
}

export function formatModifiedAt(value) {
	if (!value) return 'an unknown time';
	const date = new Date(value);
	return isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}
