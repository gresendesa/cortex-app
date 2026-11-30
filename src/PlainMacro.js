import React, { useRef, useState, useEffect } from 'react';
import { Box, Chip, Grid } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import Button from '@material-ui/core/Button';
import ListItemText from '@material-ui/core/ListItemText';
import ListItem from '@material-ui/core/ListItem';
import List from '@material-ui/core/List';
import Divider from '@material-ui/core/Divider';
import AppBar from '@material-ui/core/AppBar';
import Toolbar from '@material-ui/core/Toolbar';
import IconButton from '@material-ui/core/IconButton';
import Typography from '@material-ui/core/Typography';
import CloseIcon from '@material-ui/icons/Close';
import Slide from '@material-ui/core/Slide';
import ArrowBackIcon from '@material-ui/icons/ArrowBack';
import FormControl from '@material-ui/core/FormControl';
import InputLabel from '@material-ui/core/InputLabel';

import { useHistory } from 'react-router-dom';
import ButtonGroup from '@material-ui/core/ButtonGroup';
import IconTipButton from './uis/IconTipButton';
import SaveIcon from '@material-ui/icons/Save';
import { Icon } from 'semantic-ui-react';
import CodeIcon from '@material-ui/icons/Code';
import AccountTreeIcon from '@material-ui/icons/AccountTree';
import Indenter from './Indenter';
import { LinesGetter } from './Indenter';
import GenjinIndenter from './GenjinIndenter';
import DrawerHeader from './uis/DrawerHeader';
import TextField from '@material-ui/core/TextField';
import SettingsIcon from '@material-ui/icons/Settings';
import { Snackbar } from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import Select from '@material-ui/core/Select';

import SharingArea from './uis/SharingArea';

import FormatAlignRightIcon from '@material-ui/icons/FormatAlignRight';

//import { cortexMacroModCommands } from './data/CortexMacroModCommands';
import { plainCortexMacroModCommands } from './data/PlainCortexMacroModCommands';
import { withIndentedInsert } from './data/indentedCompletions';

import InfoButton from './uis/InfoButton';
import BackButton from './uis/BackButton';
import BuildPanel from './uis/BuildPanel';
import AddTemplateButton from './uis/AddTemplateButton';
import ChangeThemeButton from './uis/ChangeThemeButton';
import GenjinDocsButton from './uis/GenjinDocsButton';


import { onLoadAce, editorThemer } from './uis/utils';
import GenjinMode from './acemode/GenjinMode';

import AceEditor from "react-ace";
import './aceResolver';
import "ace-builds/src-noconflict/ext-searchbox";
import "ace-builds/src-noconflict/mode-javascript";

import "ace-builds/src-noconflict/theme-ambiance";
import "ace-builds/src-noconflict/theme-chaos";
import "ace-builds/src-noconflict/theme-chrome";
import "ace-builds/src-noconflict/theme-clouds";
import "ace-builds/src-noconflict/theme-clouds_midnight";
import "ace-builds/src-noconflict/theme-cobalt";
import "ace-builds/src-noconflict/theme-dawn";
import "ace-builds/src-noconflict/theme-dracula";
import "ace-builds/src-noconflict/theme-dreamweaver";
import "ace-builds/src-noconflict/theme-eclipse";
import "ace-builds/src-noconflict/theme-github";
import "ace-builds/src-noconflict/theme-gob";
import "ace-builds/src-noconflict/theme-gruvbox";
import "ace-builds/src-noconflict/theme-idle_fingers";
import "ace-builds/src-noconflict/theme-iplastic";
import "ace-builds/src-noconflict/theme-katzenmilch";
import "ace-builds/src-noconflict/theme-kr_theme";
import "ace-builds/src-noconflict/theme-kuroir";
import "ace-builds/src-noconflict/theme-merbivore";
import "ace-builds/src-noconflict/theme-merbivore_soft";
import "ace-builds/src-noconflict/theme-mono_industrial";
import "ace-builds/src-noconflict/theme-monokai";
import "ace-builds/src-noconflict/theme-nord_dark";
import "ace-builds/src-noconflict/theme-pastel_on_dark";
import "ace-builds/src-noconflict/theme-solarized_dark";
import "ace-builds/src-noconflict/theme-solarized_light";
import "ace-builds/src-noconflict/theme-sqlserver";
import "ace-builds/src-noconflict/theme-terminal";
import "ace-builds/src-noconflict/theme-textmate";
import "ace-builds/src-noconflict/theme-tomorrow";
import "ace-builds/src-noconflict/theme-tomorrow_night";
import "ace-builds/src-noconflict/theme-tomorrow_night_blue";
import "ace-builds/src-noconflict/theme-tomorrow_night_bright";
import "ace-builds/src-noconflict/theme-tomorrow_night_eighties";
import "ace-builds/src-noconflict/theme-twilight";
import "ace-builds/src-noconflict/theme-vibrant_ink";
import "ace-builds/src-noconflict/theme-xcode";

import "ace-builds/src-noconflict/ext-language_tools";

import FormControlLabel from '@material-ui/core/FormControlLabel';
import Switch from '@material-ui/core/Switch';
import Drawer from '@material-ui/core/Drawer';

import EditIcon from '@material-ui/icons/Edit';

import EditorFrame, { embeddedEditorArea, useAceName } from './uis/EditorFrame';
import { ConfirmDialog, ManageVersionsDrawer, RegisterVersionDialog, VersionSelector } from './uis/VersionSelector';
import { editorFields, isDraftDirty, launchPlan, suggestedVersionName, versionErrorMessage, versionPath } from './versionClient';

const useStyles = makeStyles((theme) => ({
  appBar: {
    position: 'relative',
    background: '#00352c',
  },
  appBarGenjin: {
    position: 'relative',
    background: '#1a237e',
  },
  title: {
    marginLeft: theme.spacing(2),
    flex: 1,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap'
  },
  actionButton: {
    marginLeft: theme.spacing(0.05),
  },
  containerEditor: {
    backgroundColor: '#2f3129',
    height:'100vh',
    display: 'flex',
    flexDirection: 'column',
  },
  containerEditorEmbedded: {
    backgroundColor: '#2f3129',
    display: 'flex',
    flexDirection: 'column',
    ...embeddedEditorArea,
  },
  editor: {
    flex: 1,
    overflow: 'hidden',
  },
  events: {
    backgroundColor: 'inherit',
  },
  toolBar: {
    backgroundColor: 'gray',
  },
  breadCrumb: {
    marginRight: theme.spacing(1),
  },
  formControl: {
    paddingTop: '8px',
    fontSize: '5px'
  }
}));


const Transition = React.forwardRef(function Transition(props, ref) {
  return <Slide direction="up" ref={ref} {...props} />;
});

// B-038: `embedded` puts the editor in its parent box instead of a full screen
// Dialog; `active` says whether it owns document.title; `onClose` is the back
// arrow when embedded; `conflictOwner` scopes its save conflict to this editor.
export function Editor({ project, saveMacro, getBuild, getTemplateInfo, getPublicTemplates, getDoc, alert, editorMode, addCollaborator, removeCollaborator, updateCollaborators, versions = null, getRevision = () => null,
  embedded = false, active = true, onClose = null, conflictOwner = null, onDirtyChange = null }) {
  const classes = useStyles();
  
  const [backline, setBackline] = useState(null);//Para o botão de voltar

  const [open, setOpen] = React.useState(true);

  const [openConfig, setOpenConfig] = useState(false);

  const [name, setName] = useState(project.macro.name);
  const [code, setCode] = useState(project.macro.code);
  const [csid, setCsid] = useState(project.macro.csid);
  const [isOnChat, setIsOnChat] = useState(project.macro.type == 'onChat');
  const [description, setDescription] = useState(project.macro.description); 
  const [processing, setProcessing] = useState(false);
  const [indentSwitch, setIndentSwitch] = useState(false);
  const [isPublic, setIsPublic] = useState(project.macro.public ? true : false);
  const [type, setType] = useState(project.macro.type)
  const [genjin, setGenjin] = useState(project.genjin === true);

  // B-026: versões nomeadas (flat/Genjin).
  const [versionsData, setVersionsData] = useState(null);
  const [savedFields, setSavedFields] = useState(editorFields(project.macro, project.genjin === true));
  const [registerOpen, setRegisterOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [launchDialog, setLaunchDialog] = useState(null); // 'register' | 'launch-default-warning'
  const [pendingOpen, setPendingOpen] = useState(undefined); // versão a abrir com alterações não salvas
  const [pendingDelete, setPendingDelete] = useState(null);
  const refreshVersions = () => {
    if (!versions) return Promise.resolve(null);
    return versions.list(project.id).then(data => { setVersionsData(data); return data; });
  };
  useEffect(() => {
    refreshVersions().catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.id]);
  const currentFields = () => editorFields({ name, code, csid, description, type, public: isPublic }, genjin);
  const dirty = isDraftDirty(savedFields, currentFields());

  // B-039 (decision 10): the workspace tab shows ● while the draft is not saved.
  const dirtyRef = useRef(onDirtyChange);
  dirtyRef.current = onDirtyChange;
  useEffect(() => {
    if (dirtyRef.current) dirtyRef.current(dirty);
  }, [dirty]);

  useEffect(() => {
    if(!active) return;
    if(!project) return;
    if(!project.macro) return;
    if(!project.macro.name) return;
    document.title = `Rocket · ${project.macro.name}`
  }, [project, active])

  const aceName = useAceName(embedded, `plainmacro-${project.id}`);

  const themeContext = 'plainmacro';
  const [theme, setTheme] = useState(editorThemer().loadTheme(themeContext));
  const updateTheme = (theme) => {
    editorThemer().updateTheme(themeContext, aceEditor.current.editor, theme)
  }

  const [infoButtonSubject, setInfoButtonSubject] = useState(null);
  const [backButton, setBackButton] = useState(null);
  const infoSourcesHook = () => {
    return {
      getTemplateInfo:getTemplateInfo,
      getDoc: getDoc
    }
  }

  const onChangeType = (e) => {
    const value = e.target.value;
    if(value.length>0){
      setType(value);
    }
  }

  const [build, setBuild] = useState({
    open: false,
    code: ''
  });

  const setBuildOpen = (bool) => {
    const copyBuild = Object.assign({},build);
    copyBuild.open = bool;
    setBuild(copyBuild)
  }

  const history = useHistory();

  const backProjects = (path) => {
      if (embedded) { if (onClose) onClose(); return; }
      history.push("/projects");
  }

  const handleClickOpen = () => {
    setOpen(true);
  };

  const handleIndent = (e) => {
    if (genjin) {
      const indenter = new GenjinIndenter();
      setCode(indenter.indent(code, indentSwitch ? '    ' : '  '));
      setIndentSwitch(!indentSwitch);
      return;
    }
    const lg = new LinesGetter(code);
    const lines = lg.getLines();
    const indenter = new Indenter(lines);

    var result = null;
    if(indentSwitch){
      result = indenter.indent('    ');
    } else {
      result = indenter.indent();
    }
    setCode(result);
    setIndentSwitch(!indentSwitch);
  }

  const handleHardIndent = (e) => {
    e.preventDefault();
    const lg = new LinesGetter(code);
    const lines = lg.getHardLines();
    const indenter = new Indenter(lines);

    var result = null;
    if(indentSwitch){
      result = indenter.indent('    ');
    } else {
      result = indenter.indent();
    }
    setCode(result);
    setIndentSwitch(!indentSwitch);
  }

  const handleClose = () => {
    setOpen(false);
  };

   const onConfigClose = () => {
    setOpenConfig(false);
  };

  const handleOpenConfig = () => {
    setOpenConfig(true);
  };

  const handleNameChange = (e) => {
    setName(e.target.value);
  };

  const handleCsidChange = (e) => {
    setCsid(e.target.value);
  };

  const handleTemplateCodeChange = (value) => {
    setCode(value);
  };

  const handleBuild = () => {
  	setProcessing(true);

    const success = (message) => {
    	setBuild({
    		open: true,
    		code: message.build
    	})
    	setProcessing(false);
    }

    const error = (message) => {
    	alert().show({message, severity: "error"});
    	setProcessing(false);
    }

    getBuild({ id: project.id, success, error });

  }

  const handleFlow = () => {
  	setProcessing(true);

    const success = (message) => {
    	setBuild({
    		open: true,
    		code: message.build
    	})
    	setProcessing(false);
    }

    const error = (message) => {
    	alert().show({message, severity: "error"});
    	setProcessing(false);
    }

    getBuild({ id: project.id, stage: 'genjin', success, error });

  }

  const handleAddTemplate = () => {
    //console.log("opa")
  }

  // Salva o rascunho; resolve com a resposta do servidor (B-028: com a nova revisão).
  const saveDraft = () => new Promise((resolve, reject) => {
    const copyMacro = Object.assign({}, project.macro);
    copyMacro.name = name;
    copyMacro.code = code;
    copyMacro.csid = csid;
    copyMacro.description = description;
    //copyMacro.type = isOnChat ? 'onChat' : 'Main';
    copyMacro.type = type;
    copyMacro.public = isPublic;

    if(copyMacro.name.match(/[^a-zA-Z0-9À-ÿ·•\_-]|^$/)){

      alert().show({message: "Project name should contain just [^a-zA-Z0-9À-ÿ·•\_-] chars", severity: "error"});
      reject(null);

    } else if (copyMacro.csid.match(/[^a-zA-Z0-9\_.-]|^$/)) {

      alert().show({message: "CloudScript id should contain just [^a-zA-Z0-9\_.-] chars", severity: "error"});
      reject(null);

    } else {

      setProcessing(true);

      const success = (messg) => {
        setSavedFields(editorFields(copyMacro, genjin));
        setProcessing(false);
        resolve(messg);
      }

      const error = (message) => {
        alert().show({message, severity: "error"});
        setProcessing(false);
        reject(message);
      }

      saveMacro({ id: project.id, macro: copyMacro, genjin, launch: false, success, error, owner: conflictOwner });

    }

  });

  const handleSave = () => {
    saveDraft().then(() => {
      alert().show({message: "Saved", severity: "success"});
      refreshVersions().catch(() => {});
    }).catch(() => {});
  }

  const versionFailure = (e) => { setProcessing(false); if (e) alert().show({message: versionErrorMessage(e), severity: "error"}); };

  const launchedMessage = (result) => {
    const target = type !== 'Main' ? `${csid} (${type})` : csid;
    const launched = result.version ? result.version.name : (versionsData && (versionsData.versions || []).find(v => v.is_default) || {}).name;
    return `Launched as ${target} (${result.project_bytes} bytes)${launched ? ` · versão ${launched}` : ''}`;
  };

  const launchDefault = () => {
    setProcessing(true);
    versions.launchDefault(project.id).then(result => {
      setProcessing(false);
      alert().show({message: launchedMessage(result), severity: "success"});
      refreshVersions().catch(() => {});
    }).catch(versionFailure);
  };

  // B-026 (decisão 8): o Launch publica a versão padrão. Save+Launch salva o
  // rascunho e então segue o fluxo: owner com rascunho diferente registra,
  // define como padrão e lança; collaborator lança a padrão atual com aviso.
  const handleLaunch = () => {
    if (!versions) return;
    const next = dirty ? saveDraft() : Promise.resolve(null);
    next.then(() => refreshVersions()).then(data => {
      const plan = launchPlan({ canManage: !!(data && data.can_manage), differsFromDefault: !!(data && data.draft.differs_from_default) });
      if (plan === 'launch') launchDefault();
      else setLaunchDialog(plan);
    }).catch(versionFailure);
  };

  const registerAndLaunch = ({ name: versionName, description: versionDescription }) => {
    setProcessing(true);
    versions.registerAndLaunch(project.id, { name: versionName, description: versionDescription, expectedRevision: getRevision() })
      .then(result => {
        setProcessing(false);
        setLaunchDialog(null);
        alert().show({message: launchedMessage(result), severity: "success"});
        refreshVersions().catch(() => {});
      }).catch(e => { versionFailure(e); refreshVersions().catch(() => {}); });
  };

  const registerVersion = ({ name: versionName, description: versionDescription }) => {
    const next = dirty ? saveDraft() : Promise.resolve(null);
    next.then(() => {
      setProcessing(true);
      return versions.create(project.id, { name: versionName, description: versionDescription, expectedRevision: getRevision() });
    }).then(() => {
      setProcessing(false);
      setRegisterOpen(false);
      alert().show({message: `Versão "${versionName}" registrada`, severity: "success"});
      refreshVersions().catch(() => {});
    }).catch(versionFailure);
  };

  const openVersion = (versionId) => {
    if (versionId === null) return;
    if (dirty) { setPendingOpen(versionId); return; }
    history.push(versionPath(project.id, versionId));
  };

  const updateVersion = (version, changes) => {
    setProcessing(true);
    versions.update(project.id, version.id, changes).then(() => {
      setProcessing(false);
      refreshVersions().catch(() => {});
    }).catch(versionFailure);
  };

  const setDefaultVersion = (version) => {
    setProcessing(true);
    versions.setDefault(project.id, version.id).then(() => {
      setProcessing(false);
      alert().show({message: `"${version.name}" agora é a versão padrão`, severity: "success"});
      refreshVersions().catch(() => {});
    }).catch(versionFailure);
  };

  const deleteVersion = () => {
    const version = pendingDelete;
    setProcessing(true);
    versions.remove(project.id, version.id).then(() => {
      setProcessing(false);
      setPendingDelete(null);
      alert().show({message: `Versão "${version.name}" excluída`, severity: "success"});
      refreshVersions().catch(() => {});
    }).catch(e => { setPendingDelete(null); versionFailure(e); });
  };

  var CortexCompleter = {
      getCompletions: function(editor, session, pos, prefix, callback) {
          var completions = withIndentedInsert(plainCortexMacroModCommands);
          callback(null, completions);
      }
  }

  const aceEditor = useRef()

  const addLineAtCurrentPosition = line => {
    if(aceEditor.current !== undefined){
      let editor = aceEditor.current.editor
      editor.session.insert(editor.getCursorPosition(), line)
    }
  }

  useEffect(() => {
    //console.log(aceEditor)
  }, [aceEditor])

  const effectiveEditorMode = genjin ? new GenjinMode() : editorMode;

  useEffect(() => {
    if (aceEditor.current !== undefined) {
      const mode = genjin ? new GenjinMode() : editorMode;
      aceEditor.current.editor.getSession().setMode(mode);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [genjin])

  const saveButtonRef = useRef(null);
  const kodeButtonRef = useRef(null);
  const launchButtonRef = useRef(null);
  const flowButtonRef = useRef(null);
  const editButtonRef = useRef(null);

  return (
    // B-039: embedded, every box down to EditorFrame needs a height, or Ace measures 0.
    <div style={embedded ? { height: '100%' } : undefined}>
      <EditorFrame embedded={embedded} dialogProps={{ open, TransitionComponent: Transition, onClose: (_, reason) => { if (reason === 'backdropClick') return; } }}>
        <AppBar className={genjin ? classes.appBarGenjin : classes.appBar}>
          <Toolbar>
            <IconButton edge="start" color="inherit" onClick={backProjects} aria-label="close">
              <ArrowBackIcon />
            </IconButton>
            <Typography variant="h6" className={classes.title}>
              {name}
            </Typography>

            {versions && (
              <VersionSelector data={versionsData} openVersionId={null} onOpen={openVersion}
                onRegister={() => setRegisterOpen(true)} onManage={() => setManageOpen(true)} />
            )}

            <Box className={classes.breadCrumb}>
              {csid}
            </Box>

            <ButtonGroup color="primary" aria-label="outlined primary button group">
              <IconTipButton edge="end" tip="Save CTRL+S" disabled={processing} color="inherit" reference={saveButtonRef} onClick={handleSave}>
                <SaveIcon />
              </IconTipButton>
              <IconTipButton edge="end" tip="See Kode CTRL+K" disabled={processing} color="inherit" reference={kodeButtonRef} onClick={() => {handleBuild()}}>
                <CodeIcon />
              </IconTipButton>
              {genjin && (
                <IconTipButton edge="end" tip="Flow CTRL+M" disabled={processing} color="inherit" reference={flowButtonRef} onClick={handleFlow}>
                  <AccountTreeIcon />
                </IconTipButton>
              )}
              <IconTipButton edge="end" tip={versionsData && versionsData.draft.differs_from_default
                  ? (versionsData.can_manage ? "Launch CTRL+L: registra o rascunho como versão padrão e lança" : "Launch CTRL+L: lança a versão padrão (o rascunho não vai)")
                  : "Launch CTRL+L (versão padrão)"} disabled={processing || !versions} color="inherit" reference={launchButtonRef} onClick={handleLaunch}>
                <Icon name='rocket' size='small' />
              </IconTipButton>
            </ButtonGroup>

          </Toolbar>
        </AppBar>
        

        <Grid container>
          <Grid 
            item container
            direction="row"
            justifyContent="space-between"
            alignItems="center"
            sm={12}> 
            
            <Grid item>
              <IconTipButton edge="start" tip="Indent code" color="inherit" onContextMenu={handleHardIndent} onClick={handleIndent} onDoubleClick={handleIndent} className={classes.actionButton} aria-label="close">
                <FormatAlignRightIcon />
              </IconTipButton>

              <AddTemplateButton getPublicTemplates={getPublicTemplates} addLine={addLineAtCurrentPosition} successAlert={(message) =>  alert().show({message, severity: "success"})}/>

              <ChangeThemeButton context={themeContext} theme={theme} setTheme={updateTheme} />
              {genjin && <GenjinDocsButton />}

              <BackButton backline={backline} setBackline={setBackline} aceEditor={aceEditor} />

              <InfoButton editorMode={editorMode} subject={infoButtonSubject} sourcesHook={infoSourcesHook} project={project} error_alert={(message) =>  alert().show({message, severity: "error"})}/>

            </Grid>

            <Grid item>
              <Box>
                <IconButton ref={editButtonRef} onClick={handleOpenConfig}>
                  <SettingsIcon fontSize="small"/>
                </IconButton>
              </Box>
            </Grid>

          </Grid>
        </Grid>

        <Grid
            container
            direction="row"
            justifyContent="center"
            alignItems="stretch"
            className={embedded ? classes.containerEditorEmbedded : classes.containerEditor}
          >

          <Grid item xs={12} className={classes.editor}>

            <AceEditor 
              onLoad={ onLoadAce({ editorMode: effectiveEditorMode, setInfoButtonSubject, completer: CortexCompleter, setBackline }) }
              mode="javascript"
              theme={theme}
              value={code}
              ref={aceEditor}
              onChange={handleTemplateCodeChange}
              name={aceName}
              editorProps={{ $blockScrolling: true }}
              fontSize={20}
              tabSize={2}
              width="100%"
              height="100%"
              showPrintMargin={false}
              commands={[
                {   
                  name: 'save', 
                  bindKey: {win: 'Ctrl-S', mac: 'Command-S'}, 
                  exec: () => {saveButtonRef.current.click()} 
                },
                {   
                  name: 'launch', 
                  bindKey: {win: 'Ctrl-L', mac: 'Command-L'}, 
                  exec: () => {launchButtonRef.current.click()} 
                },
                {   
                  name: 'kode', 
                  bindKey: {win: 'Ctrl-K', mac: 'Command-K'}, 
                  exec: () => {kodeButtonRef.current.click()}
                },
                {   
                  name: 'flow', 
                  bindKey: {win: 'Ctrl-M', mac: 'Command-M'}, 
                  exec: () => {if (genjin && flowButtonRef.current) flowButtonRef.current.click()}
                },
                {   
                  name: 'props', 
                  bindKey: {win: 'Ctrl-P', mac: 'Command-P'}, 
                  exec: () => {editButtonRef.current.click()}
                }
              ]}
              setOptions={{
                enableLiveAutocompletion: true,
                enableSnippets: true,
                animatedScroll: true
              }}
            />

            <Drawer anchor="right" open={openConfig} onClose={onConfigClose} >

              <DrawerHeader onClose={onConfigClose} />

              <List aria-label="main mailbox folders">
                <ListItem>
                  <TextField fullWidth margin="dense" value={name} small="small" onChange={handleNameChange} label="Project name" variant="outlined" />  
                </ListItem>
                <ListItem>
                  <TextField fullWidth margin="dense" value={csid} small="small" onChange={handleCsidChange} label="CloudScript id" variant="outlined" />  
                </ListItem>
                <ListItem>
                  <TextField
                    margin="dense"
                    id="name"
                    label="Description"
                    type="text"
                    value={description}
                    onChange={(e) => {setDescription(e.target.value)}}
                    fullWidth
                    multiline
                    variant="outlined"
                    inputProps={{ className: classes.textarea }}
                  />
                </ListItem>

                <ListItem>
                  <FormControl variant="outlined" className={classes.formControl} fullWidth>
                    <InputLabel htmlFor="macro-type">Type</InputLabel>
                    <Select
                      native
                      value={type}
                      onChange={onChangeType}
                      label="Type"
                      margin="dense"
                      inputProps={{
                        name: 'type',
                        id: 'macro-type' 
                      }}
                    >
                      <option value={'Main'}>default</option>
                      <option value={'onChat'}>onChat</option>
                      <option value={'onWhitelist'}>onWhitelist</option>
                      <option aria-label="None" value="" />
                      <option value={'onArmourChange'}>onArmourChange</option>
                      <option value={'onArmourDurabilityChange'}>onArmourDurabilityChange</option>
                      <option value={'onAutoCraftingComplete'}>onAutoCraftingComplete</option>
                      <option value={'onConfigChange'}>onConfigChange</option>
                      <option value={'onDeath'}>onDeath</option>
                      <option value={'onFoodChange'}>onFoodChange</option>
                      <option value={'onHealthChange'}>onHealthChange</option>
                      <option value={'onInventorySlotChange'}>onInventorySlotChange</option>
                      <option value={'onItemDurabilityChange'}>onItemDurabilityChange</option>
                      <option value={'onJoinGame'}>onJoinGame</option>
                      <option value={'onLevelChange'}>onLevelChange</option>
                      <option value={'onModeChange'}>onModeChange</option>
                      <option value={'onOxygenChange'}>onOxygenChange</option>
                      <option value={'onPickupItem'}>onPickupItem</option>
                      <option value={'onPlayerJoined'}>onPlayerJoined</option>
                      <option value={'onPotionEffect'}>onPotionEffect</option>
                      <option value={'onRespawn'}>onRespawn</option>
                      <option value={'onSendChatMessage'}>onSendChatMessage</option>
                      <option value={'onShowGui'}>onShowGui</option>
                      <option value={'onWeatherChange'}>onWeatherChange</option>
                      <option value={'onWebSocketMessage'}>onWebSocketMessage</option>
                      <option value={'onWorldChange'}>onWorldChange</option>
                      <option value={'onXPChange'}>onXPChange</option>
                    </Select>
                  </FormControl>
                </ListItem>

                <ListItem>
                  <SharingArea project={project} addCollaborator={addCollaborator} removeCollaborator={removeCollaborator} updateCollaborators={updateCollaborators} alert={alert} />
                </ListItem>

                <ListItem>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={isPublic}
                        onChange={() => {setIsPublic(!isPublic)}}
                        color="primary"
                      />
                    }
                    fullWidth
                    label="Public"
                  />
                </ListItem>

                <ListItem>
                  <FormControlLabel
                    control={
                      <Switch
                        checked={genjin}
                        onChange={() => {setGenjin(!genjin)}}
                        color="primary"
                      />
                    }
                    fullWidth
                    label="Genjin"
                  />
                </ListItem>

              </List>

            </Drawer>

          </Grid>

        </Grid>


      </EditorFrame>

      <BuildPanel editorMode={editorMode} open={build.open} setOpen={setBuildOpen} code={build.code} projectName={name} theme={theme} />

      <RegisterVersionDialog open={registerOpen} dirty={dirty} busy={processing} defaultName={suggestedVersionName()}
        onConfirm={registerVersion} onClose={() => setRegisterOpen(false)} />
      <RegisterVersionDialog open={launchDialog === 'register'} busy={processing} defaultName={suggestedVersionName()}
        title="Registrar versão, definir como padrão e lançar"
        explanation="O rascunho difere da versão padrão. Ele vira uma versão nova, passa a ser a padrão (imports, públicos e Launch) e é lançado."
        confirmLabel="Registrar e lançar" onConfirm={registerAndLaunch} onClose={() => setLaunchDialog(null)} />
      <ConfirmDialog open={launchDialog === 'launch-default-warning'} busy={processing} title="Lançar a versão padrão?"
        text="O rascunho difere da versão padrão e não vai no Launch. Só o dono do projeto pode registrar o rascunho como nova padrão."
        confirmLabel="Lançar a padrão" onConfirm={() => { setLaunchDialog(null); launchDefault(); }} onClose={() => setLaunchDialog(null)} />
      <ConfirmDialog open={pendingOpen !== undefined} title="Alterações não salvas"
        text="Abrir a versão descarta as alterações não salvas do rascunho."
        confirmLabel="Descartar e abrir" onConfirm={() => { const target = pendingOpen; setPendingOpen(undefined); history.push(versionPath(project.id, target)); }}
        onClose={() => setPendingOpen(undefined)} />
      <ConfirmDialog open={!!pendingDelete} busy={processing} title={pendingDelete ? `Excluir a versão "${pendingDelete.name}"?` : ''}
        text="A versão some da lista; o nome fica livre para outra versão." confirmLabel="Excluir"
        onConfirm={deleteVersion} onClose={() => setPendingDelete(null)} />
      <ManageVersionsDrawer open={manageOpen} data={versionsData} busy={processing}
        onUpdate={updateVersion} onDelete={(version) => setPendingDelete(version)} onSetDefault={setDefaultVersion}
        onClose={() => setManageOpen(false)} />

      
    </div>
  );
}

class PlainMacro extends React.Component {

  state = {
    alert: {
      popUp: false,
      severity: null,
      message: null
    },
    project: this.props.project
  }

  render(){

    const updateCollaborators = (collaborators, callback) => {
      let copyProject = Object.assign([], this.state.project);
      copyProject.collaborators = collaborators
      this.setState({'project': copyProject}, callback)
    }

		const alertHook = () => {
			return ({ 
				show: ({ message, severity }) => {
					this.setState({
						alert: {
							popUp: true,
							severity: severity,
							message: message
						}
					})
				},
				close: () => {
					this.setState({
						alert: {
							popUp: false
						}
					})
				}
			})
		}

		return (
			<div style={this.props.embedded ? { height: '100%' } : undefined}>
				<Editor 
					project={this.state.project} 
					saveMacro={this.props.saveMacro} 
					getBuild={this.props.getBuild} 
          getTemplateInfo={this.props.getTemplateInfo} 
          getPublicTemplates={this.props.getPublicTemplates}
          getDoc={this.props.getDoc}
					alert={alertHook}
          editorMode={this.props.editorMode}
          addCollaborator={this.props.addCollaborator}
          removeCollaborator={this.props.removeCollaborator}
          getCollaborators={this.props.getCollaborators}
          updateCollaborators={updateCollaborators}
          versions={this.props.versions}
          getRevision={this.props.getRevision}
          embedded={this.props.embedded}
          active={this.props.active}
          onClose={this.props.onClose}
          conflictOwner={this.props.conflictOwner}
          onDirtyChange={this.props.onDirtyChange}
				/>
				<Snackbar open={this.state.alert.popUp} autoHideDuration={4000} onClose={alertHook().close} >
					<MuiAlert elevation={6} variant="filled" severity={this.state.alert.severity}>
					{this.state.alert.message}
					</MuiAlert>
				</Snackbar>
			</div>
		);

	}

}
export default PlainMacro;