import React, { useEffect, useState } from 'react';
import { withStyles } from '@material-ui/core/styles';
import MuiAccordion from '@material-ui/core/Accordion';
import MuiAccordionSummary from '@material-ui/core/AccordionSummary';
import MuiAccordionDetails from '@material-ui/core/AccordionDetails';
import Typography from '@material-ui/core/Typography';
import { makeStyles } from '@material-ui/core/styles';
import Grid from '@material-ui/core/Grid';
import { Box } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import IconButton from '@material-ui/core/IconButton';
import DeleteButton from './DeleteButton';

import NamespaceCreateDialog from './NamespaceCreateDialog';
import TemplateCreateDialog from './TemplateCreateDialog';
import NamespaceEditDialog from './NamespaceEditDialog';
import TemplateEditor from './TemplateEditor';
import { isValidName as libraryNameIsValid } from '../libraryClient';
import { deepOrange, green, blueGrey, indigo } from '@material-ui/core/colors';

import List from '@material-ui/core/List';
import ListItem from '@material-ui/core/ListItem';
import ListItemAvatar from '@material-ui/core/ListItemAvatar';
import ListItemIcon from '@material-ui/core/ListItemIcon';
import ListItemSecondaryAction from '@material-ui/core/ListItemSecondaryAction';
import ListItemText from '@material-ui/core/ListItemText';

import Avatar from '@material-ui/core/Avatar';
import FolderIcon from '@material-ui/icons/Folder';
import DeleteIcon from '@material-ui/icons/Delete';
import CodeIcon from '@material-ui/icons/Code';
import ArrowUpwardIcon from '@material-ui/icons/ArrowUpward';

import BottomNavigation from '@material-ui/core/BottomNavigation';
import BottomNavigationAction from '@material-ui/core/BottomNavigationAction';
import EditIcon from '@material-ui/icons/Edit';

import { Snackbar } from '@material-ui/core';
import MuiAlert from '@material-ui/lab/Alert';
import LinearProgress from '@material-ui/core/LinearProgress';
import { Alert, AlertTitle } from '@material-ui/lab';

import AssignmentIcon from '@material-ui/icons/Assignment';

const Accordion = withStyles({
  root: {
    border: '1px solid rgba(0, 0, 0, .125)',
    boxShadow: 'none',
    '&:not(:last-child)': {
      borderBottom: 0,
    },
    '&:before': {
      display: 'none',
    },
    '&$expanded': {
      margin: 'auto',
    },
  },
  expanded: {},
})(MuiAccordion);

const AccordionSummary = withStyles({
  root: {
    backgroundColor: 'rgba(0, 0, 0, .03)',
    borderBottom: '1px solid rgba(0, 0, 0, .125)',
    marginBottom: -1,
    minHeight: 56,
    '&$expanded': {
      minHeight: 56,
    },
  },
  content: {
    '&$expanded': {
      margin: '12px 0',
    },
  },
  expanded: {},
})(MuiAccordionSummary);

const TemplateList = withStyles((theme) => {
  return {
      root: {
        width: '100%',
        backgroundColor: theme.palette.background.paper,
    }
  }
})(List);

const useStyles = makeStyles((theme) => ({
  avatarTemplate: {
    width: theme.spacing(4),
    height: theme.spacing(4),
    color: theme.palette.getContrastText(blueGrey[500]),
    backgroundColor: blueGrey[500],
  },

  avatarNewTemplate: {
    width: theme.spacing(4),
    height: theme.spacing(4),
    color: theme.palette.getContrastText(deepOrange[500]),
    backgroundColor: deepOrange[500],
  },

  avatarNamespace: {
    width: theme.spacing(4),
    height: theme.spacing(4),
    color: blueGrey[500],
  },

}));

const AccordionDetails = withStyles((theme) => ({
  root: {
    padding: theme.spacing(1),
  },
}))(MuiAccordionDetails);

const TemplateItem = ({ index, template, namespace, moveUp, deleteTemplate, ops, showAlert, getTemplateInfo, editorMode, getDoc, getPublicTemplates }) => {

  const classes = useStyles();
  const [open, setOpen] = useState(false);
  // B-029: the summary has no code; the editor works on the template loaded
  // from the server, with the revision it was loaded with.
  const [loaded, setLoaded] = useState(null);

  const handleClick = () => {
    ops.loadTemplate(namespace, template).then((full) => {
      if (full) {
        setLoaded(full);
        setOpen(true);
      }
    });
  }

  const saveTemplate = (draft, _save, callback=()=>{}) => {
    ops.saveTemplate(namespace, { ...loaded, ...draft }, (resolved) => setLoaded(resolved)).then((saved) => {
      if (saved) {
        setLoaded(saved);
        callback(true);
      } else {
        callback(false, 'Not saved');
      }
    });
  }

  return (
    <div>
      <ListItem button onClick={handleClick} >
        <ListItemAvatar>
          <Avatar className={classes.avatarTemplate}>
            <AssignmentIcon fontSize='small' />
          </Avatar>
        </ListItemAvatar>
        <ListItemText
          primary={template.name}
          
        />
        <ListItemSecondaryAction>

          {
            index>0 ?
            <IconButton edge="end" aria-label="move-up" onClick={() => moveUp(template)}>
              <ArrowUpwardIcon size="small" />
            </IconButton>
            :
            ""
          }
        
          <DeleteButton type='trigger' confirmString={template.name} confirmLabel='template' callback={() => deleteTemplate(template)} />

        </ListItemSecondaryAction>
      </ListItem>
      {loaded && <TemplateEditor
        open={open} 
        setOpen={setOpen} 
        template={loaded}
        namespace={namespace} 
        saveTemplate={saveTemplate}
        showAlert={showAlert} 
        editorMode={editorMode}
        getTemplateInfo={getTemplateInfo}
        getDoc={getDoc}
        getPublicTemplates={getPublicTemplates}
      />}
    </div>
  )

}

const TemplatePanel = ({ index, namespace, expanded, setExpanded, handleChange, namespaceHook, getTemplateInfo, getDoc, editorMode, getPublicTemplates }) => {


  const classes = useStyles();
  const toggleExpanded = () => {
    if ((expanded!==index) || (expanded==null)) {
      setExpanded(index);
    } else {
      setExpanded(null);
    }
  }

  const [open, setOpen] = useState(false);

  const { deleteNamespace, moveNamespaceUp, editNamespace, isValidName, showAlert, ops } = namespaceHook();

  const createTemplate = ({ name, description }) => {
    if(!isValidName(name)){
      showAlert({message:"Invalid name!"});
      return false;
    }
    if(namespace.templates.some(t => t.name === name)){
      showAlert({message:"This template name is already taken!"});
      return false;
    }
    ops.createTemplate(namespace, { name, description });
    return true;
  }

  const moveUp = (template) => ops.moveTemplateUp(namespace, template);

  const deleteTemplate = (template) => ops.deleteTemplate(namespace, template);

  return (

    <Accordion square expanded={expanded == index}>
      <AccordionSummary aria-controls="panel1d-content" id="panel1d-header" onClick={toggleExpanded}>
        
        <Grid
          container
          direction="row"
          justifyContent="flex-start"
          alignItems="center"
          spacing={1}
        >

          <Grid item>
            <FolderIcon className={classes.avatarNamespace} />
          </Grid>

          <Grid item>
            <Typography>{namespace.name}</Typography>
          </Grid>

        </Grid>
            
        
      </AccordionSummary>
      <AccordionDetails>
        

        <Grid
            container
            direction="column"
            justifyContent="center"
            alignItems="stretch"
          >
          <Grid item>
            
            <TemplateList>
              { 

                namespace.templates.map((template, i) => {
                  return (
                    <TemplateItem 
                      key={template.id}
                      index={i} 
                      namespace={namespace} 
                      template={template} 
                      moveUp={moveUp} 
                      deleteTemplate={deleteTemplate} 
                      ops={ops}
                      showAlert={showAlert} 
                      editorMode={editorMode}
                      getTemplateInfo={getTemplateInfo}
                      getDoc={getDoc}
                      getPublicTemplates={getPublicTemplates}
                    />
                  )
                })

              }

              <ListItem button onClick={() => setOpen(true)}>
                <ListItemAvatar>
                  <Avatar className={classes.avatarNewTemplate}>
                    <AddIcon  />
                  </Avatar>
                </ListItemAvatar>
                <ListItemText
                  primary="New template"
                />
              </ListItem>

            </TemplateList>
            <TemplateCreateDialog open={open} setOpen={setOpen} namespace={namespace} createTemplate={createTemplate} />


          </Grid>
          <Grid item>
            <BottomNavigation >
              {
                index>0 ?
                <BottomNavigationAction label="Move Up" onClick={() => moveNamespaceUp(namespace)} icon={<ArrowUpwardIcon />} />
                : ""
              }
              <BottomNavigationAction label="Edit" onClick={() => editNamespace(namespace)} icon={<EditIcon />} />
              <DeleteButton type='task' confirmString={namespace.name} confirmLabel='library' callback={() => deleteNamespace(namespace)} />
            </BottomNavigation>
          </Grid>
        </Grid>

      </AccordionDetails>
    </Accordion>

  )
}

export default function TemplateSection({ namespaces, templatesHook, getTemplateInfo, editorMode, getDoc, getPublicTemplates }) {

  const ops = templatesHook();
  const [expanded, setExpanded] = useState(null);
  const [open, setOpen] = useState(false);
  const [openEdit, setOpenEdit] = useState(false);
  const [editingNamespace, setEditingNamespace] = useState(false);
  const [popUpAlert, setPopUpAlert] = useState(false);
  const [alert, setAlert] = useState({ message:'', severity:'warning'});
  const processing = false;

  const handleChange = (panel) => (event, newExpanded) => {
    setExpanded(newExpanded ? panel : false);
  };

  const showAlert = ({ message, severity='warning' }) => {
    setAlert({
      message,
      severity
    });
    setPopUpAlert(true);
  } 

  const handleClick = () => {
    setOpen(true);
  }

  const isValidName = (name) => libraryNameIsValid(name);

  const nameTaken = (name, exceptId=null) => namespaces.some(n => n.name === name && n.id !== exceptId);

  // B-029: every change below is sent at once, alone; there is no "save all".
  const createNamespace = ({ name, description }) => {
    if(!isValidName(name)){
      showAlert({message: "Invalid name"});
      return false;
    }
    if(nameTaken(name)){
      showAlert({message: "Namespace already exists"});
      return false;
    }
    ops.createLibrary({ name, description });
    setOpen(false);
    return true;
  }

  // Called by NamespaceEditDialog with an edited copy (it keeps id and revision).
  const updateNamespace = (namespace) => {
    if(!isValidName(namespace.name)){
      showAlert({message: "Invalid name"});
      return false;
    }
    if(nameTaken(namespace.name, namespace.id)){
      showAlert({message: "Namespace already exists"});
      return false;
    }
    ops.updateLibrary(namespace, {
      name: namespace.name, description: namespace.description, visible: !!namespace.visible,
    });
    return true;
  }

  const editNamespace = (namespace) => {
    setEditingNamespace(namespace);
    setOpenEdit(true);
  }

  const moveNamespaceUp = (namespace) => {
    ops.moveLibraryUp(namespace).then((moved) => {
      if (moved) setExpanded(expanded-1);
    });
  }

  const handleDeleteNamespace = (namespace) => {
    ops.deleteLibrary(namespace);
    setExpanded(null);
  }

  const namespaceHook = () => {
    return {
      moveNamespaceUp,
      deleteNamespace: handleDeleteNamespace,
      editNamespace,
      showAlert,
      isValidName,
      ops,
    }
  }

  return (
    <div>
      {processing && <LinearProgress color="secondary" />}
      <Grid container
          direction="row"
          justifyContent="space-between"
          alignItems="center">
          
          <Grid item>
            <Box component="span" m={1}>
              <Typography variant="h5" color="secondary">
                My Libraries
              </Typography>
            </Box>
          </Grid>

          <Grid item>
            <Box component="span" m={1}>
              <Typography>
                <IconButton disabled={processing} onClick={handleClick} aria-label="add library" >
                  <AddIcon  />
                </IconButton>
              </Typography>
            </Box>

          </Grid>

        </Grid>

      {
        namespaces.length > 0 ?
        namespaces.map((namespace, i) => {
          return (
            <TemplatePanel 
              key={namespace.id}
              index={i} 
              namespace={namespace} 
              expanded={expanded} 
              setExpanded={setExpanded} 
              handleChange={handleChange}
              namespaceHook={namespaceHook}
              editorMode={editorMode}
              getTemplateInfo={getTemplateInfo}
              getDoc={getDoc}
              getPublicTemplates={getPublicTemplates}
            />
          )
        })
        :
        <Alert severity="info">
          <AlertTitle>No templates loaded</AlertTitle>
        </Alert>
      }
      <NamespaceCreateDialog open={open} setOpen={setOpen} createNamespace={createNamespace} />
      <NamespaceEditDialog open={openEdit} setOpen={setOpenEdit} namespace={editingNamespace} updateNamespace={updateNamespace} />
      <Snackbar open={popUpAlert} autoHideDuration={4000} onClose={() => setPopUpAlert(false)} >
        <MuiAlert elevation={6} variant="filled" severity={alert.severity}>
          {alert.message}
        </MuiAlert>
      </Snackbar>
    </div>
  );
}
