import axios from 'axios';

class Server {

	constructor({ token=null }){
		this.token = token
	}

	getConnection(){
		
		//const url= window.location.href.split('/')[2] === 'localhost' ? 'http://localhost:8000/cortex' : 'https://www.macrosoft.website/cortex';
		const url= window.location.hostname.includes('localhost') ? 'http://localhost:8000/cortex' : 'https://www.macrosoft.website/cortex';

		const instance = axios.create({
			baseURL: url
		});


		instance.defaults.headers.post['Content-Type'] = 'application/json';


		if (this.token!==null){
			instance.defaults.headers.common['Authorization'] = `Token ${this.token}`;
		}

		return instance;

	}

	getAgentConnection(){
		const url = window.location.hostname.includes('localhost') ? 'http://localhost:8000/agent' : 'https://www.macrosoft.website/agent';
		const instance = axios.create({ baseURL: url });
		instance.defaults.headers.post['Content-Type'] = 'application/json';
		if (this.token !== null) {
			instance.defaults.headers.common['Authorization'] = `Token ${this.token}`;
		}
		return instance;
	}

	getAgentKeys({ success, error }) {
		this.getAgentConnection().get('/keys').then(r => success(r.data)).catch(e => error(e.response || e));
	}

	createAgentKey({ name, expiresInDays, scopes, success, error }) {
		this.getAgentConnection().post('/keys', {
			name,
			expires_in_days: expiresInDays,
			scopes
		}).then(r => success(r.data)).catch(e => error(e.response || e));
	}

	revokeAgentKey({ id, success, error }) {
		this.getAgentConnection().post(`/keys/${id}/revoke`, {}).then(r => success(r.data)).catch(e => error(e.response || e));
	}

	rotateAgentKey({ id, expiresInDays, success, error }) {
		this.getAgentConnection().post(`/keys/${id}/rotate`, { expires_in_days: expiresInDays }).then(r => success(r.data)).catch(e => error(e.response || e));
	}

	auth({ username, password, success, error }) {

		const conn = this.getConnection({});

		conn.post('/login', {'username': username, 'password': password}).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})
	
	}

	getCsKey({ username, password, success, error }) {

		const conn = this.getConnection({});

		conn.post('/cs_key', {'username': username, 'password': password}).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})
	
	}

	getMacrosOLD({ success, error }) {

		const conn = this.getConnection();

		conn.get('/project/getlist').then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})

	}

	getMacros({ success, error, page=1, page_size=10, q='' }) {

		const conn = this.getConnection();

		const params = { page, page_size };
		if (q) params.q = q;

		conn.get('/projects', { params }).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})

	}

	getMacro({ id, success, error }) {

		const conn = this.getConnection();

		conn.get(`/project/${id}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})

	}

	getTemplates({ success, error }) {

		const conn = this.getConnection();

		conn.get('/templates').then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})

	}


	getPublicTemplates({ success, error }) {

		const conn = this.getConnection();

		conn.get('/templates/public').then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})

	}

	// B-029: granular library/template API. error() receives { status, data, message }.
	libraryRequest({ method, path, data, success, error }) {

		const conn = this.getConnection();

		conn.request({ method, url: path, data }).then(r => {
			success(r.data)
		}).catch(function(e) {
			const response = e.response || {};
			error({
				status: response.status || 0,
				data: response.data || {},
				message: (response.data && response.data.detail) || e.message,
			});
		})

	}

	createMacro({ macro, genjin=null, success, error }) {

		const conn = this.getConnection();

		const body = { macro };
		if (genjin !== null) body.genjin = genjin;

		conn.post('/project/create', body).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})
	
	}

	deleteMacro({ id, success, error }) {

		const conn = this.getConnection();

		conn.delete(`/project/delete/${id}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			error(e.response);
		})
	
	}

	duplicateMacro({ id, success, error }) {

		const conn = this.getConnection();

		conn.post(`/project/${id}/duplicate`).then(r => {
			success(r.data);
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		});

	}

	// B-028: every save carries the revision the editor loaded. The second
	// argument of `error` is { status, data } so callers can detect 409/428.
	updateMacro({ id, macro, genjin=null, launch, expectedRevision=null, overwriteRevision=null, success, error }) {

		const conn = this.getConnection();

		const body = { launch, macro };
		if (genjin !== null) body.genjin = genjin;
		if (expectedRevision) body.expected_revision = expectedRevision;
		if (overwriteRevision) body.overwrite_revision = overwriteRevision;

		conn.put(`/project/save/${id}`, body).then(r => {
			success(r.data)
		}).catch(function(e) {
			const response = e.response ? { status: e.response.status, data: e.response.data || {} } : null;
			const detail = response && response.data && response.data.detail ? response.data.detail : e.message;
			error(detail, response);
		})
	}

	getTask({ dev, project, task, success, error }) {

		const conn = this.getConnection();

		conn.get(`/task/getinfo/${dev}/${project}/${task}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getTasks({ dev, project, success, error }) {

		const conn = this.getConnection();

		conn.get(`/tasks/${dev}/${project}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getBuild({ id, stage=null, version=null, success, error }) {

		const conn = this.getConnection();

		// B-026: `version` compiles a read-only version instead of the draft.
		const params = [stage ? `stage=${stage}` : null, version ? `version=${version}` : null].filter(Boolean);
		const url = `/project/build/get/${id}${params.length ? `?${params.join('&')}` : ''}`;
		conn.get(url).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	buildLocalCode({ macro, success, error }) {

		const conn = this.getConnection();

		conn.post(`/project/buildlocalcode`, macro).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getTemplateInfo({ library, name, project_id, success, error }) {

		const conn = this.getConnection();

		var url = `template/details/${library}/${name}`;
		if(project_id!==null){
			url = `template/details/${library}/${name}/${project_id}`;
		}

		conn.get(url).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getDoc({ source, type, target, success, error }) {

		const conn = this.getConnection();

		conn.get(`doc/${source}/${type}/${target}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getTriggerBuild({ id, name, project_id, task_name, section, success, error }) {

		const conn = this.getConnection();

		conn.get(`/trigger/build/get/${id}/${name}/project/${project_id}/task/${task_name}/section/${section}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	addCollaborator({ project_id, username, success, error }) {
		const conn = this.getConnection();

		conn.post(`/project/${project_id}/collaborator/${username}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	removeCollaborator({ project_id, username, success, error }) {
		const conn = this.getConnection();

		conn.delete(`/project/${project_id}/collaborator/${username}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	removeCollaborator({ project_id, username, success, error }) {
		const conn = this.getConnection();

		conn.delete(`/project/${project_id}/collaborator/${username}`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

	getCollaborators({ project_id, success, error }) {
		const conn = this.getConnection();

		conn.delete(`/project/${project_id}/collaborators`).then(r => {
			success(r.data)
		}).catch(function(e) {
			try {
				error(e.response.data.detail);
			} catch {
				error(e.message);
			}
		})
	}

}

export default Server;
