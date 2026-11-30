import React, { useEffect, useState } from 'react';
import AceEditor from 'react-ace';
import Chip from '@material-ui/core/Chip';
import LinearProgress from '@material-ui/core/LinearProgress';
import Typography from '@material-ui/core/Typography';
import ReactHtmlParser from 'react-html-parser';
import { templateInfoArgs } from './collectionClient';
import { errorMessage } from './libraryClient';
import { useAceName } from './uis/EditorFrame';
import { editorThemer } from './uis/utils';

// B-039 (decision 8): a public project or template of someone else in a tab.
// It shows what an import reads (the default version of a project), with the
// code in a read only Ace and no way to save.
export default function ReadOnlyElement({ importPath, getTemplateInfo, editorMode }) {
	const [detail, setDetail] = useState(null);
	const [failed, setFailed] = useState(null);
	const aceName = useAceName(true, 'readonly');

	useEffect(() => {
		const args = templateInfoArgs(importPath);
		if (!args) { setFailed('This element cannot be read'); return; }
		getTemplateInfo({
			...args,
			success: (message) => setDetail((message && message.detail) || {}),
			error: (message) => setFailed(errorMessage(message)),
		});
	// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [importPath]);

	if (failed) return <Typography color="error" style={{ padding: 16 }}>{failed}</Typography>;
	if (!detail) return <LinearProgress color="secondary" />;

	return (
		<div data-testid="readonly-element" style={{ height: '100%', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
			<div style={{ padding: '8px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
				<Typography variant="subtitle1" component="div">
					{detail.library ? `${detail.library} • ` : ''}{detail.name}
					<Chip size="small" label="read only" style={{ marginLeft: 8 }} />
				</Typography>
				<Typography variant="caption" component="div" style={{ opacity: 0.7 }}>by {detail.dev}</Typography>
				<Typography variant="body2" component="div" style={{ whiteSpace: 'pre-line', marginTop: 4, maxHeight: 120, overflowY: 'auto' }}>
					{detail.description ? ReactHtmlParser(detail.description) : 'No description provided'}
				</Typography>
			</div>
			<div style={{ flex: 1, minHeight: 0 }}>
				<AceEditor
					onLoad={(editor) => {
						editor.setOptions({ fontFamily: 'Monospace', fontSize: '12pt' });
						if (editorMode) editor.getSession().setMode(editorMode);
					}}
					mode="javascript"
					theme={editorThemer().loadTheme('template')}
					value={detail.code || ''}
					name={aceName}
					editorProps={{ $blockScrolling: true }}
					readOnly
					showPrintMargin={false}
					width="100%"
					height="100%"
				/>
			</div>
		</div>
	);
}
