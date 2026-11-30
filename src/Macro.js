import React from 'react';
import TasksSection from './uis/TasksSection';
import DependenciesSection from './uis/DependenciesSection';
import TaskCreateDialog from './uis/TaskCreateDialog';
import TaskEditDialog from './uis/TaskEditDialog';
import { DataContext } from './contexts/DataContext';
import { Typography, Box, Grid, IconButton } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import SaveIcon from '@material-ui/icons/Save';
import { foo } from './mock/processes';
import { macroModel } from './mock/models';
import { Snackbar } from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import SettingsIcon from '@material-ui/icons/Settings';
import MacroSettings from './uis/MacroSettings';
import { Icon } from 'semantic-ui-react';
import LinearProgress from '@material-ui/core/LinearProgress';
import CodeIcon from '@material-ui/icons/Code';
import BuildPanel from './uis/BuildPanel';
import translateTriggerGroup from './uis/utils';
import { editorThemer } from './uis/utils';
import HistoryIcon from '@material-ui/icons/History';
import CtrlVersions from './CtrlVersions';
import { versionClient } from './versionClient';

const EmbeddedPage = ({ children }) => (
	<div data-testid="embedded-editor" style={{ height: '100%', overflowY: 'auto', padding: '0 16px' }}>{children}</div>
);


class Macro extends React.Component {

	state = {
		'openCreateDialog': false,
		'popUpAlert': false,
		'alertMessage': '',
		'focus': {'task':null, 'group':null, 'trigger':null},
		'openConfig': false,
		'devName': 'Federal',
		'deployLoading': false,
		'openBuild': false,
		'buildName': null,
		'build': '',
		'isUserSuper': false,
		'openVersions': false,
	}

	UNSAFE_componentWillMount(){
		this.setState({ 'project': this.props.project, ...this.props.project.macro });
		this.savedModel = null;
		this.reportedDirty = false;
	}

	// B-039 (decision 10): pending while macroModel(state) differs from the last
	// saved model. The first model built from the loaded project is the baseline.
	modelKey = (state = this.state) => JSON.stringify(macroModel(state))

	componentDidMount(){
		this.savedModel = this.modelKey();
	}

	componentDidUpdate(){
		if (!this.props.onDirtyChange || this.savedModel === null) return;
		const dirty = this.modelKey() !== this.savedModel;
		if (dirty !== this.reportedDirty) {
			this.reportedDirty = dirty;
			this.props.onDirtyChange(dirty);
		}
	}

	constructor(){
		super();
		this.listRef = React.createRef();
		this.pageY = null;
	}

	deleteTask = (id) => {
		var tasks = this.state.tasks.filter(task => {
			return task.id !== id;
		});
		this.setState({'tasks':tasks});
	}

	deleteDependencie = (id) => {
		var dependencies = this.state.dependencies.filter(dependencie => {
			return dependencie.id !== id;
		});
		this.setState({'dependencies':dependencies});
	}

	setFocus = ({ task=null, group=null, trigger=null}) => {
		this.setState({'focus': {task, group, trigger}});
	}

	setOpenConfig = (bool) => { 
		this.setState({'openConfig': bool }); 
	}

	getFocus = () => {
		return this.state.focus;
	}

	handleNameChange = (e) => {
		this.setState({'name': e.target.value});
	}

	handlePNameChange = (e) => {
		this.setState({'pname': e.target.value});
	}

	handleDescriptionChange = (e) => {
		this.setState({'description': e.target.value});
	}

	handleEntrypointChange = (e) => {
		this.setState({'entrypoint': e.target.value});
	}

	pushTask = (task) => {
		this.setState({'tasks': [...this.state.tasks, task]})
	}

	pushDependencie = (dependencie) => {
		if(dependencie instanceof Array){
			this.setState({'dependencies': [...this.state.dependencies, ...dependencie]})
		} else {
			this.setState({'dependencies': [...this.state.dependencies, dependencie]})
		}
	}

	hasTask = (task, except=false) => {
		if (except) {
			var filtered_tasks = this.state.tasks.filter(t => t.id !== task.id);
			var result = (filtered_tasks.some(e => e.name == task.name) || filtered_tasks.some(e => e.id == task.id))
		} else {
			var result = (this.state.tasks.some(e => e.name == task.name) || this.state.tasks.some(e => e.id == task.id))
		}
		return result;
	}

	hasDependencie = (dependencie) => {
		const result = (this.state.dependencies.some(e => e.taskName == dependencie.taskName) || this.state.dependencies.some(e => e.id == dependencie.id))
		return result;
	}

	deleteTask = (id, callback) => {
		var tasks = this.state.tasks.filter(task => {
			return task.id != id;
		});
		this.setState({'tasks':tasks}, callback);
	}

	moveTaskUp = (task) => {
		let copyTasks = Object.assign([], this.state.tasks);
		const indice = copyTasks.findIndex(t => {
			return t.id == task.id
		});
		if (indice>0){
			let aboveTask = copyTasks[indice-1];
			copyTasks[indice-1] = task;
			copyTasks[indice] = aboveTask;
			this.setState({'tasks': copyTasks});
		}
	}

	editTask = (task) => {
		const copyTasks = Object.assign([], this.state.tasks);
		const indice = copyTasks.findIndex(t => {
			return t.id == task.id
		});
		copyTasks[indice]=task;
		this.setState({'tasks': copyTasks});
	}

	showAlert = (message, severity) => {
		this.setState({'alertMessage': message, 'alertSeverity': severity}, () => {
			this.setState({'popUpAlert':true});
		});
	}

	toggleTaskStatus = (task) => {

		const disabled_tasks = this.state.disabled_tasks

		if(disabled_tasks == undefined){
			//console.log('adicionando pela primeira vez')
			this.setState({'disabled_tasks': [task.name]})
		} else 
		
		if(!disabled_tasks.includes(task.name)){
			//console.log('adicionando')
			this.setState({'disabled_tasks': this.state.disabled_tasks.concat(task.name)})
		} else {
			//console.log('removendo')
			this.setState({'disabled_tasks': this.state.disabled_tasks.filter(t => t != task.name)})
		}
	}

	hookTask = () => {
		return {
			'open': this.state.openCreateDialog, //open flag
			'popUpAlert': this.state.popUpAlert, //open alert toast
			'focus': this.state.focus,
			'toggleCreateDialog': () => { this.setState({'openCreateDialog': !this.state.openCreateDialog }); }, //toggleDialog
			'toggleEditDialog': () => { this.setState({'openEditDialog': !this.state.openEditDialog }); }, //toggleDialog
			'togglePopUpAlert': () => { this.setState({'popUpAlert': !this.state.popUpAlert }); },
			'setOpenConfig': (bool) => { this.setOpenConfig(bool) },
			'pushTask': (task) => { this.pushTask(task) },
			'pushDependencie': (dependencie) => { this.pushDependencie(dependencie) },
			'hasTask': (task, except=false) => { return this.hasTask(task, except) },
			'hasDependencie': this.hasDependencie,
			'deleteTask': (id) => { this.deleteTask(id) },
			'deleteDependencie': this.deleteDependencie,
			'editTask': (task) => { this.editTask(task) },
			'alert': (message, severity="warning") => { this.showAlert(message, severity) },
			'setMacroState': (state, callback=() => {}) => {this.setState(state, callback)},
			'moveTaskUp': (task) => { this.moveTaskUp(task) },
			'setFocus': this.setFocus,
			'hasFocus': this.hasFocus,
			'getFocus': this.getFocus,
			'hasMacroUnsafe': () => { return this.state.unsafe!=null },
			'deployMacro': this.deployMacro,
			'getForeingTask': this.getForeingTask,
			'getForeingTasks': this.getForeingTasks,
			'getActionCode': this.getActionCode,
			'getTemplateInfo': this.props.getTemplateInfo,
			'getDoc': this.props.getDoc,
			'getPublicTemplates': this.props.getPublicTemplates,
			'toggleTaskStatus': this.toggleTaskStatus
		}
	}

	getForeingTask = ({ dev, project, task, success, error }) => {
		this.props.getTask({ dev, project, task, success, error });
	}

	getForeingTasks = ({ dev, project, success, error }) => {
		this.props.getTasks({ dev, project, success, error });
	}

	deployMacro = ({ launch, callback=()=>{} }) => {

		this.setState({'deployLoading': true});

		const macro = macroModel(this.state);
		const saved = JSON.stringify(macro);
		const success = (response) => {
			this.savedModel = saved;
			this.setState({'deployLoading': false}, () => {
				if (launch){
					this.showAlert(`Launched as ${macro.csid} (${response.project_bytes} bytes)`, "success");
				} else {
					this.showAlert("Saved", "success");
				}
				callback();
			});
		}
		const error = (response) => {
			this.setState({'deployLoading': false}, () => {
				this.showAlert(`${response}`, "error");
			});
			callback();
		}
		const id = this.state.project.id;

		// B-038: an embedded editor scopes its save conflict (conflictOwner).
		this.props.saveMacro({ id, macro, launch, success, error, owner: this.props.conflictOwner || null });
	}

	setOpenBuild = (value) => {
		this.setState({openBuild: value});
	} 

	getBuildCode = (id, callback=()=>{}) => {

		const success = (response) => {
			this.setState({'deployLoading': false}, () => {
				this.setState({'buildName': this.state.name}, () => {
					this.setState({'build': response.build}, () => {
						this.setState({'openBuild': true}, () => {
							callback(true);
						});
					})
				})
			});
		}
		const error = (response) => {
			this.setState({'deployLoading': false}, () => {
				this.showAlert(`${response}`, "warning");
				callback(false);
			});
		}

		this.setState({'deployLoading': true});
		this.props.getBuild({ id, success, error });
	}

	updateCollaborators = (collaborators, callback) => {
      let copyProject = Object.assign([], this.state.project);
      copyProject.collaborators = collaborators
      this.setState({'project': copyProject}, callback)
    }

	getActionCode = ({ id, name, task_name, section, callback=()=>{} }) => {

		const success = (response) => {
			this.setState({'deployLoading': false}, () => {
				this.setState({'buildName': name + ` • ${task_name} • ${translateTriggerGroup(section)}`}, () => {
					this.setState({'build': response.build}, () => {
						this.setState({'openBuild': true}, () => {
							callback(true);
						});
					})
				});
			});
		}
		const error = (response) => {
			this.setState({'deployLoading': false}, () => {
				this.showAlert(`${response}`, "warning");
				callback(false);
			});
		}

		this.setState({'deployLoading': true});
		this.props.getActionCode({ id, name, project_id:this.state.project.id, task_name, section, success, error });
	}

	// B-027: versões ctrl são pontos de restauração do MCP; aqui só se navega.
	versions = () => {
		if (!this.versionApi) this.versionApi = versionClient(this.props.libraryRequest);
		return this.versionApi;
	}

	render(){

		var { open, toggleCreateDialog, togglePopUpAlert, toggleEditDialog, pushTask, hasTask, deleteTask, popUpAlert} = this.hookTask();

		const settings = {
			'name': this.state.name,
			'description': this.state.description,
			'pname': this.state.pname,
			'entrypoint': this.state.entrypoint,
			'endpoint': this.state.endpoint,
			'csid': this.state.csid,
			'unsafe': this.state.unsafe,
			'debug': this.state.debug,
			'production': this.state.production,
			'verbose': this.state.verbose
		}

		//this.setState({ 'isUserSuper': localStorage.getItem('cortex-is-user-super') });


		// B-038: embedded, the page content scrolls inside the parent box (a tab).
		const Frame = this.props.embedded ? EmbeddedPage : React.Fragment;

		return (
			<Frame>

				
				{this.state.deployLoading && <LinearProgress color="secondary" />}

				<Grid
					container
					direction="column"
					justifyContent="center"
					alignItems="stretch"
				>
					<Grid item>
						<Box mt={2} fontWeight="fontWeightMedium" fontFamily="Monospace" fontSize={18} color={'#f50052'}>
							{this.props.project.dev + ' • ' + this.state.name}
						</Box>
					</Grid>
					<Grid item>
						<IconButton aria-label="add task" onClick={() => {this.setOpenConfig(true)}}>
							<SettingsIcon fontSize="small" />
						</IconButton>
						<IconButton aria-label="add task" disabled={this.state.deployLoading} onClick={() => {this.deployMacro({ launch:false })}}>
							<SaveIcon fontSize="small" />
						</IconButton>
							<IconButton aria-label="add task" disabled={this.state.deployLoading} onClick={() => {this.getBuildCode(this.props.project.id)}}>
							<CodeIcon name='rocket' size='small' />
						</IconButton>
						<IconButton aria-label="add task" disabled={this.state.deployLoading} onClick={() => {this.deployMacro({ launch:true })}}>
							<Icon name='rocket' style={{color:'#357a38'}} size='small' />
						</IconButton>
						{this.props.libraryRequest && (
							<IconButton aria-label="Versões" title="Versões" onClick={() => {this.setState({'openVersions': true})}}>
								<HistoryIcon fontSize="small" />
							</IconButton>
						)}
					</Grid>
					

					<Grid item
						container
						direction="row"
						justifyContent="space-between"
						alignItems="center"
					>

						<Grid item>
							<Typography variant="h5" style={{color: '#357a38'}}>
								Tasks
							</Typography>
						</Grid>
						<Grid item>
							<Typography>
								<IconButton aria-label="add task" onClick={toggleCreateDialog}>
									<AddIcon fontSize="large" />
								</IconButton>
							</Typography>
						</Grid>

					</Grid>

				</Grid>

				<TasksSection project={this.state.project} disabledTasks={this.state.disabled_tasks} tasks={this.state.tasks} hasDependencies={this.state.dependencies.length} hookTask={this.hookTask} editorMode={this.props.editorMode}/>
				<TaskCreateDialog hookTask={this.hookTask}/>

				<DependenciesSection dependencies={this.state.dependencies} hookTask={this.hookTask} />

				<Snackbar open={popUpAlert} autoHideDuration={4000} onClose={togglePopUpAlert} >
					<MuiAlert elevation={6} variant="filled" severity={this.state.alertSeverity}>
						{this.state.alertMessage}
					</MuiAlert>
				</Snackbar>

				<BuildPanel open={this.state.openBuild} setOpen={this.setOpenBuild} code={this.state.build} projectName={this.state.buildName} editorMode={this.props.editorMode} theme={editorThemer().loadTheme('trigger')} />

				{this.props.libraryRequest && (
					<CtrlVersions open={this.state.openVersions} projectId={this.props.project.id} client={this.versions()}
						onClose={() => {this.setState({'openVersions': false})}} theme={editorThemer().loadTheme('trigger')} />
				)}

				<MacroSettings openConfig={this.state.openConfig} settings={settings} hookTask={this.hookTask} devName={this.state.devName} project={this.state.project} addCollaborator={this.props.addCollaborator} removeCollaborator={this.props.removeCollaborator} updateCollaborators={this.updateCollaborators} active={this.props.active !== false} />

			</Frame>

		);

	}

}

export default Macro;