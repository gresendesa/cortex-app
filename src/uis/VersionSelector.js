// B-026: version selector, register dialog and manage drawer of the flat/Genjin editor.
import React, { useEffect, useState } from 'react';
import Button from '@material-ui/core/Button';
import Chip from '@material-ui/core/Chip';
import Dialog from '@material-ui/core/Dialog';
import DialogActions from '@material-ui/core/DialogActions';
import DialogContent from '@material-ui/core/DialogContent';
import DialogContentText from '@material-ui/core/DialogContentText';
import DialogTitle from '@material-ui/core/DialogTitle';
import Divider from '@material-ui/core/Divider';
import Drawer from '@material-ui/core/Drawer';
import IconButton from '@material-ui/core/IconButton';
import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemText from '@material-ui/core/ListItemText';
import Menu from '@material-ui/core/Menu';
import MenuItem from '@material-ui/core/MenuItem';
import TextField from '@material-ui/core/TextField';
import Typography from '@material-ui/core/Typography';
import ArrowDropDownIcon from '@material-ui/icons/ArrowDropDown';
import DeleteIcon from '@material-ui/icons/Delete';
import SaveIcon from '@material-ui/icons/Save';

import { isValidVersionName, VERSION_NAME_MAX, versionAuthorLabel } from '../versionClient';

function shortDate(value) {
	const date = new Date(value);
	return isNaN(date.getTime()) ? '' : date.toLocaleString();
}

// Button next to the project name: what is open (draft or a version) and the
// "draft differs from the default" indicator.
export function VersionSelector({ data, openVersionId = null, onOpen, onRegister, onManage }) {
	const [anchor, setAnchor] = useState(null);
	const versions = (data && data.versions) || [];
	const open = versions.find(v => String(v.id) === String(openVersionId));
	const differs = !!(data && data.draft && data.draft.differs_from_default);
	const close = () => setAnchor(null);
	const choose = (fn) => () => { close(); fn(); };

	return (
		<>
			<Button color="inherit" size="small" data-testid="version-selector"
				onClick={(e) => setAnchor(e.currentTarget)} endIcon={<ArrowDropDownIcon />}>
				{open ? open.name : 'Rascunho'}
				{!open && differs && (
					<Chip size="small" label="≠ padrão" data-testid="draft-differs"
						title="O rascunho difere da versão padrão: imports, públicos e Launch usam a padrão."
						style={{ marginLeft: 8, background: '#ffb300', color: '#000' }} />
				)}
			</Button>
			<Menu anchorEl={anchor} keepMounted={false} open={Boolean(anchor)} onClose={close}>
				<MenuItem selected={!open} onClick={choose(() => onOpen(null))}>
					<ListItemText primary="Rascunho" secondary={differs ? 'difere da padrão' : 'igual à padrão'} />
				</MenuItem>
				<Divider />
				{versions.map(v => (
					<MenuItem key={v.id} selected={open && open.id === v.id} onClick={choose(() => onOpen(v.id))}
						data-testid={`version-item-${v.id}`}>
						<ListItemText
							primary={`${v.is_default ? '★ ' : ''}${v.name}`}
							secondary={`${versionAuthorLabel(v)} · ${shortDate(v.created_at)}`} />
					</MenuItem>
				))}
				<Divider />
				<MenuItem onClick={choose(onRegister)}>Registrar versão do rascunho…</MenuItem>
				{data && data.can_manage && <MenuItem onClick={choose(onManage)}>Gerenciar versões…</MenuItem>}
			</Menu>
		</>
	);
}

// Name + description dialog. Also used by the one-step Launch
// ("registrar versão, definir como padrão e lançar").
export function RegisterVersionDialog({ open, title = 'Registrar versão do rascunho', confirmLabel,
	dirty = false, busy = false, defaultName = '', explanation = null, onConfirm, onClose }) {
	const [name, setName] = useState(defaultName);
	const [description, setDescription] = useState('');
	useEffect(() => { if (open) { setName(defaultName); setDescription(''); } }, [open, defaultName]);
	const label = confirmLabel || (dirty ? 'Salvar e registrar' : 'Registrar');
	const valid = isValidVersionName(name);
	return (
		<Dialog open={!!open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
			<DialogTitle>{title}</DialogTitle>
			<DialogContent>
				{explanation && <DialogContentText>{explanation}</DialogContentText>}
				{dirty && (
					<DialogContentText data-testid="register-dirty">
						Há alterações não salvas: o rascunho será salvo antes de virar versão.
					</DialogContentText>
				)}
				<TextField autoFocus fullWidth margin="dense" label="Nome da versão" value={name}
					inputProps={{ maxLength: VERSION_NAME_MAX * 2, 'data-testid': 'version-name' }}
					onChange={(e) => setName(e.target.value)} />
				<TextField fullWidth margin="dense" label="Descrição (opcional)" multiline value={description}
					onChange={(e) => setDescription(e.target.value)} />
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} disabled={busy}>Cancelar</Button>
				<Button color="primary" variant="contained" disabled={busy || !valid} startIcon={<SaveIcon />}
					onClick={() => onConfirm({ name, description })}>
					{label}
				</Button>
			</DialogActions>
		</Dialog>
	);
}

// Owner-only drawer: description, rename, set as default and delete.
export function ManageVersionsDrawer({ open, data, busy = false, onUpdate, onDelete, onSetDefault, onClose }) {
	const [editing, setEditing] = useState({});
	const versions = (data && data.versions) || [];
	useEffect(() => {
		if (open) setEditing(Object.fromEntries(versions.map(v => [v.id, { name: v.name, description: v.description }])));
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, data]);
	const field = (id, key) => (editing[id] ? editing[id][key] : '');
	const set = (id, key) => (e) => setEditing({ ...editing, [id]: { ...editing[id], [key]: e.target.value } });
	return (
		<Drawer anchor="right" open={!!open} onClose={onClose}>
			<div style={{ width: 380, padding: 16 }}>
				<Typography variant="h6">Versões</Typography>
				<List>
					{versions.map(v => {
						const changed = editing[v.id] && (editing[v.id].name !== v.name || editing[v.id].description !== v.description);
						return (
							<ListItem key={v.id} divider style={{ display: 'block' }} data-testid={`manage-${v.id}`}>
								<TextField fullWidth margin="dense" label={v.is_default ? 'Nome (★ padrão)' : 'Nome'}
									value={field(v.id, 'name')} onChange={set(v.id, 'name')} />
								<TextField fullWidth margin="dense" label="Descrição" multiline
									value={field(v.id, 'description')} onChange={set(v.id, 'description')} />
								<Typography variant="caption">{versionAuthorLabel(v)} · {shortDate(v.created_at)}</Typography>
								<div style={{ textAlign: 'right' }}>
									<Button size="small" disabled={busy || !changed || !isValidVersionName(field(v.id, 'name'))}
										onClick={() => onUpdate(v, editing[v.id])}>Salvar</Button>
									{onSetDefault && !v.is_default && (
										<Button size="small" disabled={busy} data-testid={`set-default-${v.id}`}
											onClick={() => onSetDefault(v)}>Definir como padrão</Button>
									)}
									<IconButton size="small" disabled={busy || v.is_default} title={v.is_default
										? 'A versão padrão não pode ser excluída' : 'Excluir versão'}
										data-testid={`delete-${v.id}`} onClick={() => onDelete(v)}>
										<DeleteIcon fontSize="small" />
									</IconButton>
								</div>
							</ListItem>
						);
					})}
				</List>
			</div>
		</Drawer>
	);
}

// Generic confirmation (restore, unsaved changes, delete).
export function ConfirmDialog({ open, title, text, confirmLabel = 'Confirmar', busy = false, children, onConfirm, onClose }) {
	return (
		<Dialog open={!!open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
			<DialogTitle>{title}</DialogTitle>
			<DialogContent>
				{text && <DialogContentText>{text}</DialogContentText>}
				{children}
			</DialogContent>
			<DialogActions>
				<Button onClick={onClose} disabled={busy}>Cancelar</Button>
				<Button color="primary" variant="contained" disabled={busy} onClick={onConfirm}>{confirmLabel}</Button>
			</DialogActions>
		</Dialog>
	);
}
