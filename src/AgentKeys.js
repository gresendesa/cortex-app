import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, Grid, Snackbar, TextField, Typography
} from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import FileCopyIcon from '@material-ui/icons/FileCopy';
import DeleteForeverIcon from '@material-ui/icons/DeleteForever';
import AutorenewIcon from '@material-ui/icons/Autorenew';
import Server from './server';

const MCP_ENDPOINT = 'http://127.0.0.1:8010/mcp';
const defaultServerFactory = value => new Server({ token: value });

function formatDate(value) {
  if (!value) return 'Never';
  return new Date(value).toLocaleString();
}

export default function AgentKeys({ token, serverFactory = defaultServerFactory }) {
  const api = useMemo(() => serverFactory(token), [serverFactory, token]);
  const [keys, setKeys] = useState([]);
  const [name, setName] = useState('My MCP client');
  const [days, setDays] = useState(90);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState(null);
  const [message, setMessage] = useState(null);

  const loadKeys = useCallback(() => {
    setLoading(true);
    api.getAgentKeys({
      success: response => { setKeys(response.credentials || []); setLoading(false); },
      error: () => { setMessage({ severity: 'error', text: 'Could not load MCP keys.' }); setLoading(false); }
    });
  }, [api]);

  useEffect(() => { loadKeys(); }, [loadKeys]);

  const createKey = () => {
    setCreating(true);
    api.createAgentKey({
      name: name.trim(),
      expiresInDays: Number(days),
      success: response => {
        setSecret(response.token);
        setKeys(current => [{ ...response, token: undefined }, ...current]);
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
    <Box py={4}>
      <Typography component="h1" variant="h4" gutterBottom>MCP access</Typography>
      <Typography color="textSecondary" paragraph>
        Create credentials for AI clients with versioned project editing and optional static builds. Rocket never stores or displays the complete token again.
      </Typography>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6">Create a key</Typography>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={7}>
              <TextField fullWidth required label="Client name" value={name} inputProps={{ maxLength: 128 }} onChange={event => setName(event.target.value)} />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField fullWidth required type="number" label="Valid for days" value={days} inputProps={{ min: 1, max: 365 }} onChange={event => setDays(event.target.value)} />
            </Grid>
            <Grid item xs={12} sm={2}>
              <Button fullWidth color="primary" variant="contained" disabled={creating || !name.trim() || days < 1 || days > 365} onClick={createKey}>
                {creating ? <CircularProgress size={22} /> : 'Generate'}
              </Button>
            </Grid>
          </Grid>
          <Box mt={2}>
            {['projects:read', 'projects:write', 'projects:build', 'libraries:read', 'public-resources:read', 'genjin-docs:read'].map(scope => <Chip key={scope} label={scope} size="small" style={{ margin: 3 }} />)}
          </Box>
          <Typography variant="caption" color="textSecondary">Project edits use revisions and snapshots. No delete, collaborator change, publish, CloudScript communication, or execution capability is granted.</Typography>
        </CardContent>
      </Card>

      <Box mt={4} mb={1}><Typography variant="h6">Your keys</Typography></Box>
      {loading ? <CircularProgress aria-label="Loading MCP keys" /> : keys.length === 0 ? <Typography>No MCP keys yet.</Typography> : keys.map(item => (
        <Card key={item.id} variant="outlined" style={{ marginBottom: 12 }}>
          <CardContent>
            <Grid container justifyContent="space-between" alignItems="center" spacing={1}>
              <Grid item xs={12} sm={8}>
                <Typography variant="subtitle1">{item.name} {!item.active && <Chip size="small" label="Revoked or expired" />}</Typography>
                <Typography variant="body2">Prefix: <code>{item.prefix}</code></Typography>
                <Typography variant="caption" display="block">Created {formatDate(item.created_at)} · Expires {formatDate(item.expires_at)} · Last used {formatDate(item.last_used_at)}</Typography>
              </Grid>
              <Grid item>
                <Button startIcon={<AutorenewIcon />} disabled={!item.active} onClick={() => rotateKey(item)}>Rotate</Button>
                <Button color="secondary" startIcon={<DeleteForeverIcon />} disabled={!item.active} onClick={() => revokeKey(item)}>Revoke</Button>
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      ))}

      <Box mt={4}>
        <Typography variant="h6">Configure an MCP client safely</Typography>
        <Typography paragraph>Store the token in the client environment as <code>ROCKET_MCP_TOKEN</code>. Do not paste it into a command line, source file, chat, or client configuration.</Typography>
        <Typography variant="body2">Current local endpoint: <code>{MCP_ENDPOINT}</code></Typography>
        <Box component="pre" p={2} overflow="auto" bgcolor="background.paper" aria-label="MCP client configuration">{clientConfig}</Box>
        <Button startIcon={<FileCopyIcon />} onClick={() => copyText(clientConfig, 'Configuration')}>Copy configuration</Button>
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
