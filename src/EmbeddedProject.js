import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { MemoryRouter, Route, Switch } from 'react-router-dom';
import LinearProgress from '@material-ui/core/LinearProgress';
import Typography from '@material-ui/core/Typography';
import { DataContext } from './contexts/DataContext';
import PlainMacro from './PlainMacro';
import Macro from './Macro';
import VersionView from './VersionView';
import { versionClient } from './versionClient';
import { projectPath } from './saveConflict';

// B-038: one flat, Genjin or CTRL editor inside a box (a tab of B-039).
// - reads the project from openProjects, never from the paginated list;
// - has its own MemoryRouter, so "open version" and back stay in the box;
// - its save conflict is scoped to it: "Reload" remounts only this editor and
//   "Save as new" hands the copy to `onOpenProject({ id, path })`.
export default function EmbeddedProject({ projectId, active = true, onClose, onOpenProject, onDirtyChange, editorMode }) {
	const context = useContext(DataContext);
	const [mount, setMount] = useState(0);
	const [failed, setFailed] = useState(null);
	const openRef = useRef(onOpenProject);
	openRef.current = onOpenProject;

	// Stable per editor: the conflict remembers this object to know whose it is.
	const owner = useMemo(() => ({
		onReload: () => setMount((n) => n + 1),
		onOpenProject: (copy) => { if (openRef.current) openRef.current(copy); },
	}), []);

	const project = context.getOpenProject(projectId);

	useEffect(() => {
		if (project) return;
		context.getMacro({ id: projectId, error: (e) => setFailed((e && e.data && e.data.detail) || 'Could not open the project') });
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [projectId]);

	if (failed) return <Typography color="error" style={{ padding: 16 }}>{failed}</Typography>;
	if (!project || !project.macro) return <LinearProgress color="secondary" />;

	const ctrl = project.macro.protocol === 'CTRL';
	const draftPath = projectPath(project.macro, project.id);
	const versions = versionClient(context.libraryRequest);

	return (
		<MemoryRouter initialEntries={[draftPath]}>
			<Switch>
				<Route path="/project/flat/:id/v/:vid" render={(props) => (
					<VersionView key={`${project.id}:${props.match.params.vid}`}
						projectId={project.id} versionId={props.match.params.vid}
						client={versions}
						getBuild={context.getBuild}
						getRevision={() => context.getRevision(project.id)}
						reloadDraft={(done) => context.getMacro({ id: project.id, success: () => { setMount((n) => n + 1); done(); }, error: done })}
						navigate={(path) => props.history.push(path)} />
				)} />
				<Route render={(props) => (ctrl ? (
					<Macro key={mount} {...props}
						project={context.getOpenProject(projectId)}
						embedded active={active} conflictOwner={owner} onDirtyChange={onDirtyChange}
						saveMacro={context.saveMacro}
						getTask={context.getTask}
						getTasks={context.getTasks}
						getBuild={context.getBuild}
						isUserSuper={context.isUserSuper}
						getActionCode={context.getActionCode}
						getTemplateInfo={context.getTemplateInfo}
						getDoc={context.getDoc}
						editorMode={editorMode}
						addCollaborator={context.addCollaborator}
						removeCollaborator={context.removeCollaborator}
						getPublicTemplates={context.getPublicTemplates}
						libraryRequest={context.libraryRequest} />
				) : (
					<PlainMacro key={mount} {...props}
						project={context.getOpenProject(projectId)}
						embedded active={active} onClose={onClose} conflictOwner={owner} onDirtyChange={onDirtyChange}
						saveMacro={context.saveMacro}
						getBuild={context.getBuild}
						getTemplateInfo={context.getTemplateInfo}
						getPublicTemplates={context.getPublicTemplates}
						editorMode={editorMode}
						getDoc={context.getDoc}
						addCollaborator={context.addCollaborator}
						removeCollaborator={context.removeCollaborator}
						versions={versions}
						getRevision={() => context.getRevision(project.id)} />
				))} />
			</Switch>
		</MemoryRouter>
	);
}
