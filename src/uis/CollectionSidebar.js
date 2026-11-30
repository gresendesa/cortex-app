import React, { useState } from 'react';
import { DragDropContext, Draggable, Droppable } from 'react-beautiful-dnd';
import { makeStyles } from '@material-ui/core/styles';
import IconButton from '@material-ui/core/IconButton';
import Menu from '@material-ui/core/Menu';
import MenuItem from '@material-ui/core/MenuItem';
import Tooltip from '@material-ui/core/Tooltip';
import AddIcon from '@material-ui/icons/Add';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import AccountTreeOutlinedIcon from '@material-ui/icons/AccountTreeOutlined';
import BlockIcon from '@material-ui/icons/Block';
import ChevronLeftIcon from '@material-ui/icons/ChevronLeft';
import ChevronRightIcon from '@material-ui/icons/ChevronRight';
import DescriptionOutlinedIcon from '@material-ui/icons/DescriptionOutlined';
import ExtensionOutlinedIcon from '@material-ui/icons/ExtensionOutlined';
import FlashOnOutlinedIcon from '@material-ui/icons/FlashOnOutlined';
import LinkOffIcon from '@material-ui/icons/LinkOff';
import MoreHorizIcon from '@material-ui/icons/MoreHoriz';
import { kindLabel } from '../collectionClient';
import { itemKey } from '../workspace';

export const SIDEBAR_WIDTH = 260;
export const SIDEBAR_COLLAPSED_WIDTH = 36;

const useStyles = makeStyles((theme) => ({
	root: {
		flexShrink: 0,
		display: 'flex',
		flexDirection: 'column',
		borderRight: `1px solid ${theme.palette.divider}`,
		backgroundColor: theme.palette.background.paper,
		minHeight: 0,
	},
	header: {
		display: 'flex',
		alignItems: 'center',
		height: 35,
		padding: '0 4px',
		fontSize: 11,
		fontWeight: 600,
		letterSpacing: '0.04em',
		textTransform: 'uppercase',
		flexShrink: 0,
	},
	title: { flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingLeft: 4 },
	list: { flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingBottom: 8 },
	actions: { visibility: 'hidden', display: 'flex', alignItems: 'center', flexShrink: 0 },
	row: {
		display: 'flex',
		alignItems: 'center',
		height: 22,
		lineHeight: '22px',
		padding: '0 4px 0 12px',
		fontSize: 13,
		cursor: 'pointer',
		userSelect: 'none',
		outline: 'none',
		border: '1px solid transparent',
		'&:hover': { backgroundColor: theme.palette.action.hover },
		'&:focus': { borderColor: theme.palette.secondary.main },
		'&:hover $actions, &:focus $actions, &:focus-within $actions': { visibility: 'visible' },
	},
	active: { backgroundColor: theme.palette.action.selected, '&:hover': { backgroundColor: theme.palette.action.selected } },
	dragging: { backgroundColor: theme.palette.action.selected, boxShadow: theme.shadows[4] },
	unavailable: { cursor: 'default', fontStyle: 'italic', opacity: 0.6 },
	icon: { fontSize: 16, marginRight: 6, flexShrink: 0 },
	name: { flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
	mark: { fontSize: 11, opacity: 0.7, marginLeft: 6, flexShrink: 0, whiteSpace: 'nowrap' },
	tiny: { padding: 2 },
	empty: { padding: '8px 12px', fontSize: 12, opacity: 0.7 },
}));

const KIND_ICONS = {
	flat: DescriptionOutlinedIcon,
	genjin: FlashOnOutlinedIcon,
	structured: AccountTreeOutlinedIcon,
	template: ExtensionOutlinedIcon,
};

export function ItemIcon({ item, className }) {
	if (!item || item.status !== 'available') return <BlockIcon className={className} titleAccess="Unavailable element" />;
	const kind = item.kind === 'template' ? 'template' : item.project_kind;
	const Icon = KIND_ICONS[kind] || DescriptionOutlinedIcon;
	return <Icon className={className} titleAccess={kindLabel(item)} data-testid={`icon-${item.item_id}-${kind}`} />;
}

// B-039 (decisions 6 and 7): the elements of the collection as a compact list,
// like the VS Code Explorer. Actions show on hover or focus; the context menu
// (right click or "...") has "Move up" as the keyboard alternative to dragging.
export default function CollectionSidebar({
	collection, activeKey, collapsed, onToggle, onBack, onAdd, onOpen, onUnlink, onMoveUp, onReorder,
}) {
	const classes = useStyles();
	const [menu, setMenu] = useState(null); // { item, anchor, position }
	const items = collection ? collection.items : [];

	if (collapsed) {
		return (
			<div className={classes.root} style={{ width: SIDEBAR_COLLAPSED_WIDTH }} data-testid="collection-sidebar">
				<Tooltip title="Show elements" placement="right">
					<IconButton size="small" aria-label="expand-sidebar" onClick={onToggle} style={{ margin: '4px auto' }}>
						<ChevronRightIcon fontSize="small" />
					</IconButton>
				</Tooltip>
			</div>
		);
	}

	const openMenu = (event, item, position = null) => {
		event.preventDefault();
		event.stopPropagation();
		setMenu({ item, anchor: position ? null : event.currentTarget, position });
	};
	const closeMenu = () => setMenu(null);
	const menuIndex = menu ? items.findIndex((i) => i.item_id === menu.item.item_id) : -1;

	const dragEnd = (result) => {
		if (!result.destination) return;
		onReorder(result.source.index, result.destination.index);
	};

	return (
		<div className={classes.root} style={{ width: SIDEBAR_WIDTH }} data-testid="collection-sidebar">
			<div className={classes.header}>
				<Tooltip title="Back to collections">
					<IconButton size="small" aria-label="back-to-collections" onClick={onBack} className={classes.tiny}>
						<ArrowBackIcon fontSize="small" />
					</IconButton>
				</Tooltip>
				<span className={classes.title} title={collection ? collection.description || collection.name : ''}>
					{collection ? collection.name : ''}
				</span>
				{collection && (
					<Tooltip title="Add projects and templates">
						<IconButton size="small" aria-label="add-elements" onClick={onAdd} className={classes.tiny}>
							<AddIcon fontSize="small" />
						</IconButton>
					</Tooltip>
				)}
				<Tooltip title="Hide elements">
					<IconButton size="small" aria-label="collapse-sidebar" onClick={onToggle} className={classes.tiny}>
						<ChevronLeftIcon fontSize="small" />
					</IconButton>
				</Tooltip>
			</div>

			{collection && items.length === 0 && (
				<div className={classes.empty}>This collection is empty. Use + to add projects and templates.</div>
			)}

			<DragDropContext onDragEnd={dragEnd}>
				<Droppable droppableId="collection-items">
					{(drop) => (
						<div ref={drop.innerRef} {...drop.droppableProps} className={classes.list} data-testid="collection-items">
							{items.map((item, index) => {
								const unavailable = item.status !== 'available';
								const key = itemKey(item);
								return (
									<Draggable key={item.item_id} draggableId={`item-${item.item_id}`} index={index}>
										{(drag, snapshot) => (
											<div ref={drag.innerRef} {...drag.draggableProps} {...drag.dragHandleProps}
												role="button" tabIndex={0} data-testid={`item-${item.item_id}`}
												aria-current={key && key === activeKey ? 'true' : undefined}
												className={[classes.row, unavailable && classes.unavailable,
													key && key === activeKey && classes.active, snapshot.isDragging && classes.dragging]
													.filter(Boolean).join(' ')}
												title={unavailable ? 'You can no longer open this element.' : item.import_path}
												onClick={() => { if (!unavailable) onOpen(item); }}
												onKeyDown={(event) => {
													if (event.key === 'Enter' && !unavailable) onOpen(item);
													if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
														const box = event.currentTarget.getBoundingClientRect();
														openMenu(event, item, { top: box.bottom, left: box.left + 24 });
													}
												}}
												onContextMenu={(event) => openMenu(event, item, { top: event.clientY, left: event.clientX })}>
												<ItemIcon item={item} className={classes.icon} />
												<span className={classes.name}>{unavailable ? 'Unavailable' : item.name}</span>
												{!unavailable && item.read_only && <span className={classes.mark}>read only</span>}
												{unavailable && <span className={classes.mark}>unavailable</span>}
												<span className={classes.actions}>
													<Tooltip title="Remove from collection">
														<IconButton size="small" className={classes.tiny} aria-label={`unlink-${item.item_id}`}
															onClick={(event) => { event.stopPropagation(); onUnlink(item); }}>
															<LinkOffIcon style={{ fontSize: 14 }} />
														</IconButton>
													</Tooltip>
													<IconButton size="small" className={classes.tiny} aria-label={`more-${item.item_id}`}
														onClick={(event) => openMenu(event, item)}>
														<MoreHorizIcon style={{ fontSize: 14 }} />
													</IconButton>
												</span>
											</div>
										)}
									</Draggable>
								);
							})}
							{drop.placeholder}
						</div>
					)}
				</Droppable>
			</DragDropContext>

			<Menu open={!!menu} onClose={closeMenu}
				anchorEl={menu && menu.anchor} anchorReference={menu && menu.position ? 'anchorPosition' : 'anchorEl'}
				anchorPosition={menu && menu.position ? menu.position : undefined}>
				{menu && menu.item.status === 'available' && (
					<MenuItem dense onClick={() => { closeMenu(); onOpen(menu.item); }}>Open</MenuItem>
				)}
				<MenuItem dense aria-label={menu ? `move-up-${menu.item.item_id}` : undefined} disabled={menuIndex <= 0}
					onClick={() => { const item = menu.item; closeMenu(); onMoveUp(item); }}>
					Move up
				</MenuItem>
				<MenuItem dense onClick={() => { const item = menu.item; closeMenu(); onUnlink(item); }}>
					Remove from collection
				</MenuItem>
			</Menu>
		</div>
	);
}
