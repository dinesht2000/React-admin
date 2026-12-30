import React, { useEffect, useRef, useState } from 'react';
import { Button as RaButton, useDataProvider, useNotify, useRefresh } from 'react-admin';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Typography,
  useMediaQuery,
} from '@mui/material';
import UploadIcon from '@mui/icons-material/UploadFileOutlined';

// Line 0 stands for the file as a whole
export const summarize = ({ total_rows, users_created, errors }) => {
  if (errors[0]?.row === 0) return `No users were created. ${errors[0].errors.join('. ')}`;
  const failed = errors.length ? `, ${errors.length} ${errors.length === 1 ? 'row' : 'rows'} failed` : '';
  return `${users_created} of ${total_rows} users created${failed}`;
};

export const BulkUploadButton = () => {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const dataProvider = useDataProvider();
  const refresh = useRefresh();
  const notify = useNotify();
  // The browser's Back button can leave this page while an upload runs
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const fullScreen = useMediaQuery((theme) => theme.breakpoints.down('sm'));

  const reset = () => {
    setFile(null);
    setResults(null);
    setError(null);
  };

  const handleOpen = () => {
    reset();
    setOpen(true);
  };

  // An upload cannot be cancelled once sent, so the dialog stays until its result is known
  const handleClose = () => {
    if (!uploading) setOpen(false);
  };

  const handleUpload = async () => {
    setError(null);
    setUploading(true);
    try {
      const data = await dataProvider.uploadUsers(file);
      if (!data.errors) return; // the session ended and the user is being signed out
      if (mounted.current) setResults(data);
      else notify(summarize(data), { type: data.errors.length ? 'warning' : 'success' });
    } catch (e) {
      if (mounted.current) setError(e.message);
      else notify(`Bulk upload: ${e.message}`, { type: 'error' });
    } finally {
      setUploading(false);
      refresh(); // also after an error: some rows may have been created
    }
  };

  return (
    <>
      <RaButton label="Bulk upload" onClick={handleOpen}><UploadIcon /></RaButton>
      <Dialog
        open={open}
        onClose={handleClose}
        fullScreen={fullScreen}
        fullWidth
        maxWidth="sm"
        aria-labelledby="bulk-upload-title"
      >
        <DialogTitle id="bulk-upload-title">Bulk upload users</DialogTitle>
        <DialogContent>
          {results ? <UploadResults results={results} /> : (
            <>
              <Typography id="bulk-upload-help" variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Choose a CSV file with the columns name, email and password. The columns role, status and
                account_role are optional. At most 500 rows per file.
              </Typography>
              <Box
                component="input"
                type="file"
                accept=".csv"
                aria-label="CSV file"
                aria-describedby="bulk-upload-help"
                disabled={uploading}
                onChange={(e) => {
                  setFile(e.target.files[0] || null);
                  setError(null);
                }}
                sx={{
                  display: 'block',
                  width: '100%',
                  boxSizing: 'border-box',
                  p: 2,
                  typography: 'body2',
                  color: 'text.primary',
                  border: '1px dashed',
                  borderColor: 'primary.main',
                  borderRadius: 1,
                  backgroundColor: 'background.default',
                  '&::file-selector-button': {
                    font: 'inherit',
                    fontWeight: 600,
                    color: 'primary.main',
                    backgroundColor: 'background.paper',
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    marginRight: '12px',
                    cursor: 'pointer',
                  },
                }}
              />
            </>
          )}
          {uploading && <LinearProgress aria-label="Uploading" sx={{ mt: 2 }} />}
          {error && <Alert severity="error" sx={{ mt: 2, overflowWrap: 'anywhere' }}>{error}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {results ? (
            <>
              <Button onClick={reset}>Upload another file</Button>
              <Button variant="contained" onClick={handleClose} autoFocus>Done</Button>
            </>
          ) : (
            <>
              <Button onClick={handleClose} disabled={uploading}>Cancel</Button>
              <Button variant="contained" onClick={handleUpload} disabled={!file || uploading}>
                {uploading ? 'Uploading…' : 'Upload'}
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </>
  );
};

const UploadResults = ({ results }) => (
  <>
    <Alert
      severity={results.errors.length === 0 ? 'success' : results.users_created > 0 ? 'warning' : 'error'}
      sx={{ overflowWrap: 'anywhere' }}
    >
      {summarize(results)}
    </Alert>
    {results.errors[0]?.row > 0 && (
      <Box component="ul" sx={{ listStyle: 'none', p: 0, m: 0, mt: 1, overflowWrap: 'anywhere' }}>
        {results.errors.map(({ row, errors: messages }) => (
          <Box component="li" key={row} sx={{ py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" fontWeight={600}>Line {row}</Typography>
            {messages.map((message) => (
              <Typography key={message} variant="body2" color="text.secondary">{message}</Typography>
            ))}
          </Box>
        ))}
      </Box>
    )}
  </>
);
