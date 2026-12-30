import React, { useState } from 'react';
import { useLogin } from 'react-admin';
import { Alert, Box, Button, Card, TextField, Typography } from '@mui/material';
import PeopleIcon from '@mui/icons-material/PeopleOutlined';

const LoginPage = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const login = useLogin();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login({ username, password });
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  return (
    <Box
      component="main"
      sx={{
        minHeight: '100vh',
        boxSizing: 'border-box',
        p: 2,
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(#DCEBFF, #F5F9FF 60%)',
      }}
    >
      <Card sx={{ width: '100%', maxWidth: 400, boxSizing: 'border-box', p: { xs: 3, sm: 4 } }}>
        <PeopleIcon color="primary" sx={{ fontSize: 40 }} />
        <Typography variant="h4" component="h1" sx={{ mt: 1 }}>User Admin</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>Sign in to manage users</Typography>
        <form onSubmit={handleSubmit}>
          {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            size="medium"
            required
            fullWidth
            autoFocus
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            size="medium"
            required
            fullWidth
          />
          <Button type="submit" variant="contained" size="large" fullWidth disabled={loading} sx={{ mt: 2 }}>
            {loading ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </Card>
    </Box>
  );
};

export default LoginPage;
