import React, { useRef } from 'react';
import Dialog from '@material-ui/core/Dialog';

// B-038 (decision 7): the frame of an editor. Not embedded, it is exactly the
// full screen Dialog the editors always used (same props). Embedded, the same
// content goes in a box that fills its parent (a tab), so several editors can
// live on one page. Inner dialogs (BuildPanel, TriggerForm, versions...) keep
// opening full screen over everything (decision 8).
export default function EditorFrame({ embedded = false, dialogProps, children }) {
	if (!embedded) return <Dialog fullScreen {...dialogProps}>{children}</Dialog>;
	return (
		<div data-testid="embedded-editor" style={{
			height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative',
		}}>
			{children}
		</div>
	);
}

// Height of the code area: the page height in the Dialog, the rest of the box when embedded.
export const embeddedEditorArea = {
	height: 'auto',
	flex: 1,
	minHeight: 0,
};

let instances = 0;

// Ace sets the div id from `name`. Full screen keeps the old name; embedded
// editors get one per instance, so two editors never share an id.
export function useAceName(embedded, prefix) {
	const id = useRef(null);
	if (id.current === null) { instances += 1; id.current = instances; }
	return embedded ? `${prefix}-${id.current}` : 'UNIQUE_ID_OF_DIV';
}
