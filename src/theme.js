// The app theme (dark). Shared by index.js and tests.
import { createTheme } from '@material-ui/core/styles';

const theme = createTheme({
	typography: {
		fontSize: 21,
	},
	palette: {
		type: 'dark',
		background: {
			default: '#06090f',
			paper: '#182235',
		},
		text: {
			primary: '#f4f7fb',
			secondary: '#c3ccd9',
		},
	},
});

export default theme;
