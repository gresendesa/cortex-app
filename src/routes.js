import React, { Fragment } from 'react';
import { Router, Route, Switch, Redirect } from 'react-router-dom';
import history from './history';
import ButtonAppBar from './components/NavBar';
import { Container, Typography } from '@material-ui/core';
import Macro from './Macro';

import Loader from './Loader';

import Projects from './Projects';
import Templates from './Templates';
import Login from './components/Login';
import PlainMacro from './PlainMacro';
import PublicEditor from './PublicEditor';
import Footer from './uis/Footer';
import CSKeyGenerator from './uis/CSKeyGenerator';
import TemplateForm from './uis/TemplateForm';
import AgentKeys from './AgentKeys';
import Collections from './Collections';
import CollectionWorkspace from './CollectionWorkspace';
import VersionView from './VersionView';
import { versionClient } from './versionClient';
import { DataContext } from './contexts/DataContext';
import LinearProgress from '@material-ui/core/LinearProgress';

import AceEditor from 'react-ace';
import MacroModHighlight from './acemode/MacroMod.js'

import 'ace-builds/src-noconflict/theme-github';
import { plainMacroModel } from './mock/models';
import { PROJECT_ROUTES, projectPath, wrongEditor } from './saveConflict';

export default function Routes({ context }) {

	const editorMode = new MacroModHighlight();

	return(

		<DataContext.Consumer>{(context) => {

			return(
				<Router history={history}>
					<ButtonAppBar logged={context.token !== null} setToken={context.setToken} username={context.username} version={context.version} />
					<Switch>
					{/* B-039 (decision 5): the collection workspace takes the full width below the menu. */}
					{context.token !== null && (
						<Route exact path={'/collections/:id(\\d+)'} render={(props) => (
							<Fragment>
								{context.processing && <LinearProgress color="secondary" />}
								<CollectionWorkspace key={props.match.params.id} collectionId={props.match.params.id}
									libraryRequest={context.libraryRequest}
									getPublicTemplates={context.getPublicTemplates}
									getTemplateInfo={context.getTemplateInfo}
									getDoc={context.getDoc}
									editorMode={editorMode}
									navigate={(path) => props.history.push(path)} />
							</Fragment>
						)} />
					)}
					<Route render={() => (
					<Fragment>
					<Container maxWidth="sm">

						{context.processing && <LinearProgress color="secondary" />}
						{
							context.token !== null ?
							<Switch>

								<Route path="/project/flat/:id/v/:vid" render={(props) => {
									// B-026: versão somente leitura. O rascunho é recarregado depois de uma restauração.
									const id = props.match.params.id;
									return (
										<VersionView key={`${id}:${props.match.params.vid}`}
											projectId={id} versionId={props.match.params.vid}
											client={versionClient(context.libraryRequest)}
											getBuild={context.getBuild}
											getRevision={() => context.getRevision(id)}
											reloadDraft={(done) => context.getMacro({ id, success: done, error: done })}
											navigate={(path) => props.history.push(path)} />
									)
								}} />

								<Route path={PROJECT_ROUTES.genjin} render={(props) => (
									// Genjin usa o editor flat.
									<Redirect to={`/project/flat/${props.match.params.id}`} />
								)} />

								<Route path={PROJECT_ROUTES.flat} render={(props) => {
									
									//const macro = context.macros.some
									const project = context.macros.find(m => m.id == props.match.params.id)
									//document.title = `Rocket · ${project.macro.name}`
									if (wrongEditor(project, false)) return <Redirect to={projectPath(project.macro, project.id)} />

									return (


										(project) ? (
											((project.macro) && (project.macro.type)) ?
											<PlainMacro {...props} 
												project={project} 
												saveMacro={context.saveMacro} 
												getBuild={context.getBuild}
												getTemplateInfo={context.getTemplateInfo}
												getPublicTemplates={context.getPublicTemplates}
												editorMode={editorMode} 
												getDoc={context.getDoc}
												addCollaborator={context.addCollaborator}
												removeCollaborator={context.removeCollaborator}
												versions={versionClient(context.libraryRequest)}
												getRevision={() => context.getRevision(project.id)}
											/>
											 :
											 <Loader {...props} 
												getMacro={context.getMacro}
											/>
										)
										: <Loader {...props} getMacro={context.getMacro} />
									
									)
								}} />

								<Route exact path={PROJECT_ROUTES.ctrl} render={(props) => {

									//const macro = context.macros.some
									const project = context.macros.find(m => m.id == props.match.params.id)
									//document.title = `Rocket · ${project.macro.name}`
									if (wrongEditor(project, true)) return <Redirect to={projectPath(project.macro, project.id)} />

									return (
										(project) ? (
											((project.macro) && (project.macro.tasks)) ?
											<Macro {...props} 
												project={project} 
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
												libraryRequest={context.libraryRequest}
											 />
											 :
											 <Loader {...props} 
												getMacro={context.getMacro}
											/>
										)
										: <Loader {...props} getMacro={context.getMacro} />
									)

									}}
								/>

								<Route path="/project" render={() => (
									<Typography variant="h6" data-testid="route-not-found" style={{ marginTop: '2rem', textAlign: 'center', color: '#888' }}>
										Página não encontrada.
									</Typography>
								)} />

								<Route exact path="/libs" render={(props) => {
									document.title = `Rocket`
									return (
									<Templates {...props} 
										getTemplates={context.getTemplates} 
										libraryRequest={context.libraryRequest}
										component={Templates}
										getTemplateInfo={context.getTemplateInfo}
										getPublicTemplates={context.getPublicTemplates}
										getDoc={context.getDoc}
										editorMode={editorMode}
									/>)
								}} />

								<Route exact path="/collections" render={(props) => {
									document.title = `Rocket · Collections`
									return (<Collections libraryRequest={context.libraryRequest}
										navigate={(path) => props.history.push(path)} />)
								}} />

								<Route exact path="/mcp-keys" render={(props) => {
									document.title = `Rocket · MCP access`
									return (<AgentKeys {...props} token={context.token} />)
								}} />

								<Route 
									exact path="/cskey" 
									render={(props) => {
										document.title = `Rocket`
										return (<CSKeyGenerator {...props} setToken={context.setToken} setUsername={context.setUsername} setIsUserSuper={context.setIsUserSuper} /> )
									}} />

								<Route render={(props) => {
									document.title = `Rocket`
									return (<Projects {...props} 
										addMacro={context.addMacro} 
										delMacro={context.delMacro}
										macros={context.macros} 
										fetchMacros={context.fetchMacros}
										duplicateMacro={context.duplicateMacro}
										totalRecords={context.totalRecords}
										pagination={context.pagination}
										searchQuery={context.searchQuery}
										isUserSuper={context.isUserSuper} 
										setIsUserSuper={context.setIsUserSuper}
										username={context.username}
									/>)
								}} />
							</Switch>
							:
							<Switch>
								<Route 
									exact path="/cskey" 
									render={(props) => {
										document.title = `Rocket`
										return (<CSKeyGenerator {...props} setToken={context.setToken} setUsername={context.setUsername} setIsUserSuper={context.setIsUserSuper} /> )
									}} />
								<Route 
									exact path="/login" 
									render={(props) => {
										document.title = `Rocket`
										return (<Login {...props} setToken={context.setToken} setUsername={context.setUsername} setIsUserSuper={context.setIsUserSuper} /> )
									}} />
								<Route 
									render={(props) => {
										//const macro = context.macros.some
										var project = JSON.parse(localStorage.getItem('localMacro'));
										if(project === null){
											project = {
												id: 'mymacro',
												macro: plainMacroModel({ name: 'mymacro', csid: 'NA', description: 'this is a local macro' })
											}
										}
										//component={PublicEditor}
	
										return (

											<PublicEditor {...props} 
												project={project} 
												saveMacro={context.saveLocalMacro} 
												getBuild={context.buildLocalCode}
												getTemplateInfo={context.getTemplateInfo}
												getPublicTemplates={context.getPublicTemplates}
												editorMode={editorMode} 
												getDoc={context.getDoc}
												//addCollaborator={context.addCollaborator}
												//removeCollaborator={context.removeCollaborator}
											/>
										
										)
									}}
									
								/>
							</Switch>
								
						}
						
					</Container>
					<Footer version={context.version} />
					</Fragment>
					)} />
					</Switch>
				</Router>
			)
		}}
		</DataContext.Consumer>
		
		
	);
}
//<BottomBar />
