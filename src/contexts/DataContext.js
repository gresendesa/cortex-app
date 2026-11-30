import React, { createContext, Component } from 'react';
import Server from '../server';
import SaveConflictDialog from '../uis/SaveConflictDialog';
import {
	applySavedOpenProject, applySavedProject, conflictBelongsTo, copyName, isRevisionConflict, projectPath,
} from '../saveConflict';

export const DataContext = createContext();

class DataContextProvider extends Component {
	
	state = {
		'macros': [],
		// B-038: full projects loaded by getMacro, by id. Separate from the
		// paginated list (macros), so paging or searching never swaps the
		// project of an open editor.
		'openProjects': {},
		'token': null,
		'username': null,
		'processing': false,
		'isUserSuper': false,
		'totalRecords': 0,
		'pagination': { page: 1, page_size: 10, total: 0, total_pages: 1, has_previous: false, has_next: false },
		'searchQuery': '',
		'saveConflict': null,
		'saveConflictBusy': false
	}

	version = {
		'number': '1.29',
		'release_date': '25 May 2026',
		'short': 'Genjin compiler; search performance enhancements'
	}

	setToken = (token) => {

		if ((token == 'null') || (token == null)){
			localStorage.removeItem('cortex-token');
			this.setState({'token': null});
		} else {
			localStorage.setItem('cortex-token', token);
			this.setState({'token': token}, () => this.fetchMacros({}));
		}	
	}

	setUsername = (username) => {
		if ((username == 'null') || (username == null)){
			localStorage.removeItem('cortex-username');
			this.setState({'username': null});
		} else {
			localStorage.setItem('cortex-username', username);
			this.setState({'username': username});
		}
	}

	setIsUserSuper = (isSuper) => {
		if ((isSuper == 'null') || (isSuper == null)){
			localStorage.removeItem('cortex-is-user-super');
			this.setState({'isUserSuper': false});
		} else {
			localStorage.setItem('cortex-is-user-super', isSuper);
			this.setState({'isUserSuper': isSuper});
		}
	}

	fetchMacros = ({ page=1, page_size=10, q='', success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			this.setState({'processing': true});
			const onOk = (response) => {
				this.setState({
					'macros': response.projects,
					'totalRecords': response.pagination ? response.pagination.total : 0,
					'pagination': response.pagination || this.state.pagination,
					'searchQuery': q
				});
				success(response);
				this.setIsUserSuper(response.super);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getMacros({ success: onOk, error: onIssue, page, page_size, q })
		} else {
			error("sem token");
		}
	}

	addMacro = ({ macro, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				this.fetchMacros({});
				success(response);
			}
			server.createMacro({ macro, success:onOk, error })
		} else {
			error("sem token");
		}
	}

	getMacro = ({ id, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			this.setState({'processing': true});
			const server = this.serverFactory(this.state.token);
			const onOk = (response) => {
				// B-038: functional update; two editors loading at once must not
				// overwrite each other's entry.
				this.setState(state => {
					//remove a versão antiga da macro
					let found = false;
					var macros = state.macros.map(m => {
						if(String(m.id) !== String(id)){
							return m
						}
						found = true;
						return response.project
					})
					//se projeto não estava na lista (fora da 1ª página), adiciona
					if (!found) {
						macros = [response.project, ...macros];
					}
					return {'macros': macros, 'openProjects': { ...state.openProjects, [String(id)]: response.project }};
				}, () => {
					success(response);
					this.setState({'processing': false});
				})
			}
			server.getMacro({ id,success:onOk, error })
		} else {
			error("sem token");
		}
	}

	delMacro = ({ id, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				this.fetchMacros({});
				success(response);
			}
			server.deleteMacro({ id, success:onOk, error })
		} else {
			error("sem token");
		}
	}

	serverFactory = (token) => new Server({ token })

	navigateTo = (url) => { window.location.assign(url); }

	reloadPage = () => { window.location.reload(); }

	findCachedProject = (id) => this.state.openProjects[String(id)]
		|| this.state.macros.find(m => String(m.id) === String(id)) || null

	getOpenProject = (id) => this.state.openProjects[String(id)] || null

	// B-028: every save sends the revision the editor loaded. The cached entry
	// only changes after the server confirms the save, and its revision comes
	// from the save response, never from a later refetch.
	// B-038: `owner` ({ onReload, onOpenProject }) is given by an embedded editor;
	// its save conflict is resolved inside that editor, never by reloading the page.
	saveMacro = ({ id, macro, genjin=null, launch=false, success=()=>{}, error=()=>{}, overwriteRevision=null, owner=null }) => {
		if(this.state.token===null){
			error("sem token");
			return;
		}
		const server = this.serverFactory(this.state.token);
		const cached = this.findCachedProject(id);
		const expectedRevision = cached && cached.revision ? cached.revision : null;

		const markSaved = (revision) => {
			this.setState(state => ({
				'macros': applySavedProject(state.macros, id, { macro, genjin, revision }),
				'openProjects': applySavedOpenProject(state.openProjects, id, { macro, genjin, revision })
			}));
		}

		const onOk = (response) => {
			markSaved(response && response.revision);
			this.setState(state => (conflictBelongsTo(state.saveConflict, id, owner)
				? {'saveConflict': null, 'saveConflictBusy': false} : null));
			success(response);
		}

		const onIssue = (detail, response) => {
			if (isRevisionConflict(response)) {
				this.setState({
					'saveConflictBusy': false,
					'saveConflict': { id, macro, genjin, launch, success, error, owner, status: response.status, data: response.data }
				});
				error(response.status === 409 ? 'Not saved: this project changed' : 'Not saved: reload required');
				return;
			}
			// Saved but not launched (CloudScript error): the save did happen.
			if (response && response.data && response.data.revision) {
				markSaved(response.data.revision);
			}
			this.setState({'saveConflictBusy': false});
			error(detail);
		}

		server.updateMacro({ id, macro, genjin, launch, expectedRevision, overwriteRevision, success:onOk, error:onIssue });
	}

	// B-026: a version restore or a one-step Launch that saved the draft returns the new revision.
	markRevision = (id, revision) => {
		if (!revision) return;
		this.setState(state => ({
			'macros': state.macros.map(m => (String(m.id) === String(id) ? { ...m, revision } : m)),
			'openProjects': state.openProjects[String(id)]
				? { ...state.openProjects, [String(id)]: { ...state.openProjects[String(id)], revision } }
				: state.openProjects
		}));
	}

	overwriteAfterConflict = () => {
		const conflict = this.state.saveConflict;
		if (!conflict || !conflict.data || !conflict.data.current_revision) return;
		this.setState({'saveConflictBusy': true});
		const { id, macro, genjin, launch, success, error, owner } = conflict;
		this.saveMacro({ id, macro, genjin, launch, success, error, owner, overwriteRevision: conflict.data.current_revision });
	}

	saveAsNewAfterConflict = () => {
		const conflict = this.state.saveConflict;
		if (!conflict || this.state.token===null) return;
		const cached = this.findCachedProject(conflict.id);
		const genjin = conflict.genjin !== null && conflict.genjin !== undefined
			? conflict.genjin
			: (cached ? cached.genjin === true : false);
		const macro = { ...conflict.macro, name: copyName(conflict.macro.name) };
		this.setState({'saveConflictBusy': true});
		const server = this.serverFactory(this.state.token);
		server.createMacro({
			macro,
			genjin,
			success: (response) => {
				this.setState({'saveConflict': null, 'saveConflictBusy': false});
				const path = projectPath(macro, response.pk);
				if (conflict.owner && conflict.owner.onOpenProject) conflict.owner.onOpenProject({ id: response.pk, path });
				else this.navigateTo(path);
			},
			error: (response) => {
				this.setState({'saveConflictBusy': false});
				conflict.error((response && response.data && response.data.detail) || 'Could not create the copy');
			}
		});
	}

	// Embedded: reloads only that project and lets its editor remount; otherwise the page.
	reloadAfterConflict = () => {
		const conflict = this.state.saveConflict;
		if (conflict && conflict.owner && conflict.owner.onReload) {
			this.setState({'saveConflict': null, 'saveConflictBusy': false});
			this.getMacro({ id: conflict.id, success: () => conflict.owner.onReload(), error: () => conflict.owner.onReload() });
			return;
		}
		this.setState({'saveConflict': null}, this.reloadPage);
	}

	closeSaveConflict = () => {
		this.setState({'saveConflict': null, 'saveConflictBusy': false});
	}

	saveLocalMacro = ({ id, macro, launch=false, success=()=>{}, error=()=>{} }) => {
	
		const onOk = (response) => {
			//this.fetchMacros({});
			const sucss = (res) => {
				
			}
			const err = () => {
				
			}	
			//this.getMacro({ id, sucss, err })
			success(response);
		}

		localStorage.setItem('localMacro', JSON.stringify({
			id: id,
			macro: macro
		}));
		onOk('Saved')

	}

	getTask = ({ dev, project, task, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getTask({ dev, project, task, success:onOk, error:onIssue })
		} else {
			error("sem token");
		}
	}

	getTasks = ({ dev, project, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getTasks({ dev, project, success:onOk, error:onIssue })
		} else {
			error("sem token");
		}
	}

	getBuild = ({ id, stage=null, version=null, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.getBuild({ id, stage, version, success, error })
		} else {
			error("sem token");
		}
	}

	buildLocalCode = ({ macro, success=()=>{}, error=()=>{} }) => {
		//if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.buildLocalCode({ macro, success, error })
		/*} else {
			error("sem token");
		}*/
	}

	getActionCode = ({ id, name, project_id, task_name, section, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.getTriggerBuild({ id, name, project_id, task_name, section, success, error })
		} else {
			error("sem token");
		}
	}

	getTemplateInfo = ({ library, name, project_id=null, success=()=>{}, error=()=>{} }) => {

		//if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getTemplateInfo({ library, name, project_id, success: onOk, error: onIssue })
		/*} else {
			error("sem token");
		}*/
	}

	getTemplates = ({ success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getTemplates({ success: onOk, error: onIssue })
		} else {
			error("sem token");
		}
	}

	getPublicTemplates = ({ success=()=>{}, error=()=>{} }) => {

		//if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getPublicTemplates({ success: onOk, error: onIssue })
		/*} else {
			error("sem token");
		}*/
	}

	getDoc = ({ source, type, target, success=()=>{}, error=()=>{} }) => {
		//if(this.state.token!==null){
			this.setState({'processing': true});
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				success(response);
				this.setState({'processing': false});
			}
			const onIssue = (response) => {
				error(response);
				this.setState({'processing': false});
			}
			server.getDoc({ source, type, target, success: onOk, error: onIssue })
		/*} else {
			error("sem token");
		}*/
	}

	libraryRequest = ({ method, path, data, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.libraryRequest({ method, path, data, success, error })
		} else {
			error({ status: 0, data: {}, message: "sem token" });
		}
	}

	addCollaborator = ({ project_id, username, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.addCollaborator({ project_id, username, success, error })
		} else {
			error("sem token");
		}
	}

	removeCollaborator = ({ project_id, username, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.removeCollaborator({ project_id, username, success, error })
		} else {
			error("sem token");
		}
	}

	getCollaborators = ({ project_id, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			server.getCollaborators({ project_id, success, error })
		} else {
			error("sem token");
		}
	}

	duplicateMacro = ({ id, success=()=>{}, error=()=>{} }) => {
		if(this.state.token!==null){
			const server = new Server({ token: this.state.token });
			const onOk = (response) => {
				this.fetchMacros({});
				success(response);
			}
			server.duplicateMacro({ id, success: onOk, error })
		} else {
			error("sem token");
		}
	}

	UNSAFE_componentWillMount(){
		this.setToken(localStorage.getItem('cortex-token'));
		this.setUsername(localStorage.getItem('cortex-username'));	
		//this.setIsUserSuper(localStorage.getItem('cortex-is-user-super'));
	}

	render() {
		return (
			<DataContext.Provider value={{
											...this.state, 
											setToken: this.setToken,
											setUsername: this.setUsername,
											isUserSuper: this.state.isUserSuper,
											fetchMacros: this.fetchMacros,
											getMacro: this.getMacro,
											getOpenProject: this.getOpenProject,
											addMacro: this.addMacro,
											delMacro: this.delMacro,
											saveMacro: this.saveMacro,
											saveLocalMacro: this.saveLocalMacro,
											getTask: this.getTask,
											getTasks: this.getTasks,
											processing: this.state.processing,
											getTemplateInfo: this.getTemplateInfo,
											getPublicTemplates: this.getPublicTemplates,
											getDoc: this.getDoc,
											getBuild: this.getBuild,
											buildLocalCode: this.buildLocalCode,
											getActionCode: this.getActionCode,
											getTemplates: this.getTemplates,
											libraryRequest: this.libraryRequest,
											setIsUserSuper: this.setIsUserSuper,
											version: this.version,
											addCollaborator: this.addCollaborator,
											removeCollaborator: this.removeCollaborator,
											getCollaborators: this.getCollaborators,
											duplicateMacro: this.duplicateMacro,
											// B-026: draft revision the editor is looking at.
											getRevision: (id) => { const cached = this.findCachedProject(id); return cached ? cached.revision : null; },
											markRevision: this.markRevision

										}}>
				{this.props.children}
				<SaveConflictDialog
					conflict={this.state.saveConflict}
					busy={this.state.saveConflictBusy}
					onOverwrite={this.overwriteAfterConflict}
					onSaveAsNew={this.saveAsNewAfterConflict}
					onReload={this.reloadAfterConflict}
					onClose={this.closeSaveConflict}
				/>
			</DataContext.Provider>
		);
	}
}

export default DataContextProvider;