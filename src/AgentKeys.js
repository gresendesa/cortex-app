import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, Grid, Snackbar, TextField, Typography
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import MuiAlert from '@material-ui/lab/Alert';
import FileCopyIcon from '@material-ui/icons/FileCopy';
import DeleteForeverIcon from '@material-ui/icons/DeleteForever';
import AutorenewIcon from '@material-ui/icons/Autorenew';
import Server from './server';

const MCP_ENDPOINT = 'https://mcp.macrosoft.website/mcp';
const KEYS_PER_PAGE = 3;
// Marcados por padrão numa chave nova.
export const DEFAULT_SCOPES = [
  'projects:read', 'projects:write', 'projects:build', 'projects:collaborators:add',
  'projects:publish', 'libraries:read', 'public-resources:read', 'genjin-docs:read',
  'collections:read', 'collections:write'
];
// B-027 (SPR-2026-15): opt-in, nunca adicionados a chaves existentes.
export const OPT_IN_SCOPES = {
  'projects:versions:default': 'Lets the agent change which version of your projects is the default (imports, public use, Launch and publish). Owner projects only.',
};
const ACTIVE_SCOPES = [...DEFAULT_SCOPES, ...Object.keys(OPT_IN_SCOPES)];
const defaultServerFactory = value => new Server({ token: value });

const useStyles = makeStyles(theme => ({
  page: {
    boxSizing: 'border-box',
    left: '50%',
    maxWidth: 1040,
    position: 'relative',
    transform: 'translateX(-50%)',
    width: 'calc(100vw - 48px)',
    color: '#f4f7fb',
    [theme.breakpoints.down('xs')]: { width: 'calc(100vw - 24px)' },
  },
  hero: {
    marginBottom: theme.spacing(3),
    maxWidth: 720,
  },
  eyebrow: {
    color: '#8fa9ff',
    fontSize: '0.72rem',
    fontWeight: 700,
    letterSpacing: '0.14em',
    marginBottom: theme.spacing(0.75),
    textTransform: 'uppercase',
  },
  title: {
    fontSize: '2.25rem',
    fontWeight: 600,
    letterSpacing: '-0.025em',
    lineHeight: 1.15,
    [theme.breakpoints.down('xs')]: { fontSize: '1.8rem' },
  },
  muted: { color: '#b8c3d3' },
  surface: {
    backgroundColor: '#151f31',
    borderColor: '#34445e',
    boxShadow: '0 12px 32px rgba(0, 0, 0, 0.18)',
  },
  formContent: {
    padding: theme.spacing(3),
    '&:last-child': { paddingBottom: theme.spacing(3) },
    [theme.breakpoints.down('xs')]: {
      padding: theme.spacing(2),
      '&:last-child': { paddingBottom: theme.spacing(2) },
    },
  },
  sectionTitle: { fontSize: '1.15rem', fontWeight: 600 },
  formGrid: { marginTop: theme.spacing(0.5) },
  field: {
    '& .MuiInputBase-root': { minHeight: 52 },
    '& .MuiInputBase-input': { fontSize: '0.95rem' },
    '& .MuiInputLabel-root': { fontSize: '0.92rem' },
  },
  generate: { fontWeight: 700, minHeight: 52, width: '100%' },
  scopeHeading: { fontSize: '0.85rem', fontWeight: 600, marginBottom: theme.spacing(1) },
  scopeGrid: {
    display: 'grid',
    gap: theme.spacing(1),
    gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
    [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
    [theme.breakpoints.down('xs')]: { gridTemplateColumns: '1fr' },
  },
  scopeOption: {
    backgroundColor: '#111a29',
    border: '1px solid #31415a',
    borderRadius: theme.shape.borderRadius,
    margin: 0,
    minHeight: 42,
    paddingRight: theme.spacing(1),
    '& .MuiFormControlLabel-label': {
      fontFamily: 'monospace',
      fontSize: '0.76rem',
      lineHeight: 1.25,
      overflowWrap: 'anywhere',
    },
  },
  safetyNote: { display: 'block', fontSize: '0.75rem', lineHeight: 1.55, marginTop: theme.spacing(1.5) },
  listHeading: {
    alignItems: 'baseline',
    display: 'flex',
    justifyContent: 'space-between',
    marginBottom: theme.spacing(1.25),
    marginTop: theme.spacing(3.5),
  },
  keyCard: { marginBottom: theme.spacing(1.25) },
  keyContent: {
    padding: theme.spacing(2),
    '&:last-child': { paddingBottom: theme.spacing(2) },
  },
  keyHeader: {
    alignItems: 'center',
    display: 'flex',
    gap: theme.spacing(1),
    justifyContent: 'space-between',
    [theme.breakpoints.down('xs')]: { alignItems: 'flex-start', flexDirection: 'column' },
  },
  keyIdentity: { alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: theme.spacing(1), minWidth: 0 },
  keyName: { fontSize: '1rem', fontWeight: 600, overflowWrap: 'anywhere' },
  activeChip: { backgroundColor: '#174b3a', color: '#b9f4d8' },
  inactiveChip: { backgroundColor: '#4a4232', color: '#f2dfb5' },
  actions: {
    display: 'flex',
    flexShrink: 0,
    gap: theme.spacing(0.25),
    '& > *': { whiteSpace: 'nowrap' },
  },
  keyFacts: {
    display: 'grid',
    gap: theme.spacing(1, 2),
    gridTemplateColumns: '1.1fr 1fr 1fr 1fr',
    marginTop: theme.spacing(1.25),
    [theme.breakpoints.down('sm')]: { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' },
    [theme.breakpoints.down('xs')]: { gridTemplateColumns: '1fr' },
  },
  factLabel: {
    color: '#8997aa',
    display: 'block',
    fontSize: '0.65rem',
    fontWeight: 700,
    letterSpacing: '0.08em',
    textTransform: 'uppercase',
  },
  factValue: { color: '#dce3ed', fontSize: '0.78rem', overflowWrap: 'anywhere' },
  scopes: { display: 'flex', flexWrap: 'wrap', gap: theme.spacing(0.5), marginTop: theme.spacing(1.25) },
  scope: { fontFamily: 'monospace', fontSize: '0.68rem', height: 23 },
  pagination: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(0.5),
    justifyContent: 'center',
    marginTop: theme.spacing(2),
  },
  configSection: { marginTop: theme.spacing(4) },
  endpoint: { color: '#dce3ed', fontSize: '0.85rem', overflowWrap: 'anywhere' },
  config: {
    backgroundColor: '#101827',
    border: '1px solid #34445e',
    borderRadius: theme.shape.borderRadius,
    color: '#f4f7fb',
    fontSize: '0.75rem',
    lineHeight: 1.55,
    marginBottom: theme.spacing(1),
  },
}));

function formatDate(value) {
  if (!value) return 'Never';
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

export default function AgentKeys({ token, serverFactory = defaultServerFactory }) {
  const classes = useStyles();
  const api = useMemo(() => serverFactory(token), [serverFactory, token]);
  const [keys, setKeys] = useState([]);
  const [name, setName] = useState('My MCP client');
  const [days, setDays] = useState(90);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState(null);
  const [message, setMessage] = useState(null);
  const [page, setPage] = useState(1);
  const [scopes, setScopes] = useState(DEFAULT_SCOPES);

  const loadKeys = useCallback(() => {
    setLoading(true);
    api.getAgentKeys({
      success: response => { setKeys(response.credentials || []); setLoading(false); },
      error: () => { setMessage({ severity: 'error', text: 'Could not load MCP keys.' }); setLoading(false); }
    });
  }, [api]);

  useEffect(() => { loadKeys(); }, [loadKeys]);

  const totalPages = Math.max(1, Math.ceil(keys.length / KEYS_PER_PAGE));
  const visibleKeys = keys.slice((page - 1) * KEYS_PER_PAGE, page * KEYS_PER_PAGE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const createKey = () => {
    setCreating(true);
    api.createAgentKey({
      name: name.trim(),
      expiresInDays: Number(days),
      scopes,
      success: response => {
        setSecret(response.token);
        setKeys(current => [{ ...response, token: undefined }, ...current]);
        setPage(1);
        setCreating(false);
      },
      error: response => {
        const detail = response && response.data && response.data.detail;
        setMessage({ severity: 'error', text: typeof detail === 'string' ? detail : 'Could not create the MCP key.' });
        setCreating(false);
      }
    });
  };

  const revokeKey = item => {
    if (!window.confirm(`Revoke MCP key “${item.name}”? Clients using it will immediately lose access.`)) return;
    api.revokeAgentKey({
      id: item.id,
      success: response => {
        setKeys(current => current.map(key => key.id === item.id ? { ...key, active: false, revoked_at: response.revoked_at } : key));
        setMessage({ severity: 'success', text: 'MCP key revoked.' });
      },
      error: () => setMessage({ severity: 'error', text: 'Could not revoke the MCP key.' })
    });
  };

  const rotateKey = item => {
    if (!window.confirm(`Rotate MCP key “${item.name}”? The current token will be revoked immediately.`)) return;
    api.rotateAgentKey({
      id: item.id,
      expiresInDays: Number(days),
      success: response => {
        setKeys(current => [{ ...response, token: undefined }, ...current.map(key => key.id === item.id ? { ...key, active: false, revoked_at: new Date().toISOString() } : key)]);
        setPage(1);
        setSecret(response.token);
      },
      error: () => setMessage({ severity: 'error', text: 'Could not rotate the MCP key.' })
    });
  };

  const copyText = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage({ severity: 'success', text: `${label} copied.` });
    } catch (_) {
      setMessage({ severity: 'error', text: 'Clipboard access was denied by the browser.' });
    }
  };

  const downloadSecret = () => {
    const blob = new Blob([`ROCKET_MCP_TOKEN=${secret}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'rocket-mcp-token.env';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const clientConfig = `{
  "mcpServers": {
    "rocket": {
      "type": "http",
      "url": "${MCP_ENDPOINT}",
      "headers": { "Authorization": "Bearer \${ROCKET_MCP_TOKEN}" }
    }
  }
}`;

  return (
    <Box py={3} className={classes.page}>
      <Box className={classes.hero}>
        <Typography className={classes.eyebrow}>Rocket integrations</Typography>
        <Typography component="h1" className={classes.title} gutterBottom>MCP access</Typography>
        <Typography className={classes.muted}>
          Create credentials for AI clients with versioned project editing and optional static builds. Rocket never stores or displays the complete token again.
        </Typography>
      </Box>

      <Card variant="outlined" className={classes.surface}>
        <CardContent className={classes.formContent}>
          <Typography className={classes.sectionTitle}>Create a key</Typography>
          <Grid container spacing={2} alignItems="stretch" className={classes.formGrid}>
            <Grid item xs={12} md={7} className={classes.field}>
              <TextField fullWidth required variant="outlined" label="Client name" value={name} InputLabelProps={{ shrink: true }} inputProps={{ maxLength: 128 }} onChange={event => setName(event.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6} md={2} className={classes.field}>
              <TextField fullWidth required variant="outlined" type="number" label="Valid for days" value={days} InputLabelProps={{ shrink: true }} inputProps={{ min: 1, max: 365 }} onChange={event => setDays(event.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Button fullWidth color="primary" variant="contained" className={classes.generate} disabled={creating || !name.trim() || days < 1 || days > 365 || scopes.length === 0} onClick={createKey}>
                {creating ? <CircularProgress size={22} /> : 'Generate'}
              </Button>
            </Grid>
          </Grid>
          <Box mt={2}>
            <Typography className={classes.scopeHeading}>Allowed capabilities</Typography>
            <Box className={classes.scopeGrid}>
              {ACTIVE_SCOPES.map(scope => <FormControlLabel className={classes.scopeOption} key={scope} title={OPT_IN_SCOPES[scope] || undefined} control={<Checkbox size="small" color="primary" inputProps={{ 'aria-label': scope }} checked={scopes.includes(scope)} onChange={() => setScopes(current => current.includes(scope) ? current.filter(value => value !== scope) : [...current, scope])} />} label={scope} />)}
            </Box>
            {Object.entries(OPT_IN_SCOPES).map(([scope, help]) => <Typography key={scope} variant="caption" className={`${classes.muted} ${classes.safetyNote}`}><code>{scope}</code> is off by default: {help} Existing keys never gain it; create a new key to grant it.</Typography>)}
          </Box>
          <Typography variant="caption" className={`${classes.muted} ${classes.safetyNote}`}>Project edits and publishes use exact revisions and audit records. No delete, collaborator removal, library write, or execution capability is granted.</Typography>
        </CardContent>
      </Card>

      <Box className={classes.listHeading}>
        <Typography className={classes.sectionTitle}>Your keys</Typography>
        {!loading && <Typography variant="caption" className={classes.muted}>{keys.length} total</Typography>}
      </Box>
      {loading ? <CircularProgress aria-label="Loading MCP keys" /> : keys.length === 0 ? <Typography className={classes.muted}>No MCP keys yet.</Typography> : visibleKeys.map(item => (
        <Card key={item.id} variant="outlined" className={`${classes.surface} ${classes.keyCard}`}>
          <CardContent className={classes.keyContent}>
            <Box className={classes.keyHeader}>
              <Box className={classes.keyIdentity}>
                <Typography className={classes.keyName}>{item.name}</Typography>
                <Chip size="small" className={item.active ? classes.activeChip : classes.inactiveChip} label={item.active ? 'Active' : 'Revoked or expired'} />
              </Box>
              <Box className={classes.actions}>
                <Button size="small" startIcon={<AutorenewIcon />} disabled={!item.active} onClick={() => rotateKey(item)}>Rotate</Button>
                <Button size="small" color="secondary" startIcon={<DeleteForeverIcon />} disabled={!item.active} onClick={() => revokeKey(item)}>Revoke</Button>
              </Box>
            </Box>
            <Box className={classes.keyFacts}>
              <Box><span className={classes.factLabel}>Prefix</span><code className={classes.factValue}>{item.prefix}</code></Box>
              <Box><span className={classes.factLabel}>Created</span><span className={classes.factValue}>{formatDate(item.created_at)}</span></Box>
              <Box><span className={classes.factLabel}>Expires</span><span className={classes.factValue}>{formatDate(item.expires_at)}</span></Box>
              <Box><span className={classes.factLabel}>Last used</span><span className={classes.factValue}>{formatDate(item.last_used_at)}</span></Box>
            </Box>
            {(item.scopes || []).length > 0 && <Box className={classes.scopes}>{item.scopes.map(scope => <Chip key={scope} label={scope} size="small" className={classes.scope} />)}</Box>}
          </CardContent>
        </Card>
      ))}
      {!loading && keys.length > KEYS_PER_PAGE && (
        <Box className={classes.pagination} aria-label="MCP key pagination">
          <Button size="small" variant="outlined" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <Typography variant="body2" className={classes.muted}>Page {page} of {totalPages} · {keys.length} keys</Typography>
          <Button size="small" variant="outlined" disabled={page === totalPages} onClick={() => setPage(page + 1)}>Next</Button>
        </Box>
      )}

      <Box className={classes.configSection}>
        <Typography className={classes.sectionTitle}>Configure an MCP client safely</Typography>
        <Typography paragraph className={classes.muted}>Store the token in the client environment as <code>ROCKET_MCP_TOKEN</code>. Do not paste it into a command line, source file, chat, or client configuration.</Typography>
        <Typography variant="body2" className={classes.endpoint}>Production endpoint: <code>{MCP_ENDPOINT}</code></Typography>
        <Box component="pre" p={1.5} overflow="auto" className={classes.config} aria-label="MCP client configuration">{clientConfig}</Box>
        <Button size="small" startIcon={<FileCopyIcon />} onClick={() => copyText(clientConfig, 'Configuration')}>Copy configuration</Button>
      </Box>

      <Dialog open={Boolean(secret)} onClose={() => {}} aria-labelledby="one-time-secret-title" disableEscapeKeyDown>
        <DialogTitle id="one-time-secret-title">Copy this token now</DialogTitle>
        <DialogContent>
          <MuiAlert severity="warning">This is the only time Rocket will show the complete token. Store it in a secret manager or protected environment file.</MuiAlert>
          <Box component="pre" p={2} mt={2} overflow="auto" bgcolor="background.paper" data-testid="one-time-secret">{secret}</Box>
          <Button startIcon={<FileCopyIcon />} onClick={() => copyText(secret, 'Token')}>Copy token</Button>
          <Button onClick={downloadSecret}>Download .env file</Button>
        </DialogContent>
        <DialogActions>
          <Button color="primary" variant="contained" onClick={() => setSecret(null)}>I stored it securely</Button>
        </DialogActions>
      </Dialog>

      <Snackbar open={Boolean(message)} autoHideDuration={3500} onClose={() => setMessage(null)}>
        {message ? <MuiAlert elevation={6} variant="filled" severity={message.severity}>{message.text}</MuiAlert> : undefined}
      </Snackbar>
    </Box>
  );
}
