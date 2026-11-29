import React, { Fragment } from 'react';
import TemplateSection from './uis/TemplateSection';
import SaveConflictDialog from './uis/SaveConflictDialog';
import { Snackbar } from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import {
	errorMessage, libraryClient, moveUpIds, removeById, replaceById, sortByIds, templateSummary,
} from './libraryClient';
import { REVISION_CONFLICT, REVISION_REQUIRED } from './saveConflict';

// B-029: each operation is a granular request. Saving a template sends only that
// template with the revision it was loaded with; a 409/428 opens the conflict dialog.
class Templates extends React.Component {

	state = {
		namespaces: [],
		alert: {},
		conflict: null,
		conflictBusy: false,
	}

	client = libraryClient(this.props.libraryRequest)

	showError = (error) => {
		this.setState({ alert: { message: errorMessage(error), severity: 'error', popUp: true } });
	}

	load = () => {
		return this.client.list().then(
			(response) => this.setState({ namespaces: response.libraries }),
			this.showError,
		);
	}

	componentDidMount() {
		this.load();
	}

	setLibrary = (library) => {
		this.setState(({ namespaces }) => ({ namespaces: replaceById(namespaces, library) }));
	}

	setTemplates = (libraryId, update) => {
		this.setState(({ namespaces }) => ({
			namespaces: namespaces.map(n => (n.id === libraryId ? { ...n, templates: update(n.templates) } : n)),
		}));
	}

	// A stale list (order_conflict, 404 after a delete elsewhere) is fixed by reloading it.
	failAndReload = (error) => {
		this.showError(error);
		if (error && (error.status === REVISION_CONFLICT || error.status === 404)) this.load();
		return false;
	}

	// ------------------------------------------------------------------ libraries
	createLibrary = ({ name, description }) => this.client.createLibrary({ name, description }).then(
		({ library }) => { this.setState(({ namespaces }) => ({ namespaces: [...namespaces, library] })); return true; },
		this.failAndReload,
	)

	updateLibrary = (library, changes) => this.client.updateLibrary(library, changes).then(
		(response) => { this.setLibrary(response.library); return true; },
		this.failAndReload,
	)

	deleteLibrary = (library) => this.client.deleteLibrary(library).then(
		() => { this.setState(({ namespaces }) => ({ namespaces: removeById(namespaces, library.id) })); return true; },
		this.failAndReload,
	)

	moveLibraryUp = (library) => {
		const ids = moveUpIds(this.state.namespaces, library.id);
		if (!ids) return Promise.resolve(false);
		return this.client.reorderLibraries(ids).then(
			() => { this.setState(({ namespaces }) => ({ namespaces: sortByIds(namespaces, ids) })); return true; },
			this.failAndReload,
		);
	}

	// ------------------------------------------------------------------ templates
	createTemplate = (library, { name, description }) => this.client.createTemplate(library.id, { name, description }).then(
		({ template }) => { this.setTemplates(library.id, (list) => [...list, templateSummary(template)]); return true; },
		this.failAndReload,
	)

	loadTemplate = (library, template) => this.client.getTemplate(library.id, template.id).then(
		(response) => response.template,
		(error) => { this.failAndReload(error); return null; },
	)

	deleteTemplate = (library, template) => this.client.deleteTemplate(library.id, template).then(
		() => { this.setTemplates(library.id, (list) => removeById(list, template.id)); return true; },
		this.failAndReload,
	)

	moveTemplateUp = (library, template) => {
		const ids = moveUpIds(library.templates, template.id);
		if (!ids) return Promise.resolve(false);
		return this.client.reorderTemplates(library.id, ids).then(
			() => { this.setTemplates(library.id, (list) => sortByIds(list, ids)); return true; },
			this.failAndReload,
		);
	}

	// Resolves with the saved template, or null when not saved (conflict dialog opened).
	// `onResolved(template)` is called later if the conflict is resolved by overwrite or reload.
	saveTemplate = (library, draft, onResolved = () => {}) => this.client.saveTemplate(library.id, draft).then(
		(response) => { this.applySaved(library.id, response.template); return response.template; },
		(error) => {
			if (error && (error.status === REVISION_CONFLICT || error.status === REVISION_REQUIRED) && error.data
				&& (error.data.code === 'revision_conflict' || error.data.code === 'revision_required')) {
				this.setState({ conflict: {
					kind: 'template', status: error.status, data: error.data, name: draft.name,
					libraryId: library.id, draft, onResolved,
				} });
			} else {
				this.showError(error);
			}
			return null;
		},
	)

	applySaved = (libraryId, template) => {
		this.setTemplates(libraryId, (list) => replaceById(list, templateSummary(template)));
	}

	overwriteConflict = () => {
		const { conflict } = this.state;
		this.setState({ conflictBusy: true });
		return this.client.saveTemplate(conflict.libraryId, conflict.draft, { overwrite: conflict.data.current_revision }).then(
			(response) => {
				this.applySaved(conflict.libraryId, response.template);
				this.setState({ conflict: null, conflictBusy: false });
				conflict.onResolved(response.template);
			},
			(error) => {
				if (error && error.status === REVISION_CONFLICT && error.data && error.data.current_revision) {
					// Changed again meanwhile: keep the dialog, bound to the newest revision.
					this.setState({ conflict: { ...conflict, data: error.data }, conflictBusy: false });
				} else {
					this.setState({ conflictBusy: false });
					this.showError(error);
				}
			},
		);
	}

	reloadConflict = () => {
		const { conflict } = this.state;
		this.setState({ conflict: null });
		this.load();
		return this.client.getTemplate(conflict.libraryId, conflict.draft.id).then(
			(response) => conflict.onResolved(response.template),
			this.showError,
		);
	}

	templatesHook = () => ({
		createLibrary: this.createLibrary,
		updateLibrary: this.updateLibrary,
		deleteLibrary: this.deleteLibrary,
		moveLibraryUp: this.moveLibraryUp,
		createTemplate: this.createTemplate,
		loadTemplate: this.loadTemplate,
		saveTemplate: this.saveTemplate,
		deleteTemplate: this.deleteTemplate,
		moveTemplateUp: this.moveTemplateUp,
	})

	render(){

		return (
			<Fragment>
				<TemplateSection
					namespaces={this.state.namespaces}
					templatesHook={this.templatesHook}
					editorMode={this.props.editorMode}
					getTemplateInfo={this.props.getTemplateInfo}
					getDoc={this.props.getDoc}
					getPublicTemplates={this.props.getPublicTemplates}
				 />
				<SaveConflictDialog
					conflict={this.state.conflict}
					busy={this.state.conflictBusy}
					onOverwrite={this.overwriteConflict}
					onReload={this.reloadConflict}
					onClose={() => this.setState({ conflict: null })}
				/>
				<Snackbar open={this.state.alert.popUp} autoHideDuration={4000} onClose={() => this.setState({alert: {...this.state.alert, popUp: false}})} >
					<MuiAlert elevation={6} variant="filled" severity={this.state.alert.severity}>
						{this.state.alert.message}
					</MuiAlert>
				</Snackbar>
			</Fragment>
		)

	}

}

export default Templates;
