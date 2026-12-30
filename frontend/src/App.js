import React from 'react';
import { Admin, Layout, Resource } from 'react-admin';
import PeopleIcon from '@mui/icons-material/PeopleOutlined';
import { authProvider } from './authProvider';
import { dataProvider } from './dataProvider';
import { UserList, UserCreate, UserEdit, UserShow } from './users';
import LoginPage from './LoginPage';
import { theme } from './theme';

const AppLayout = (props) => <Layout {...props} appBarAlwaysOn />;

const App = () => (
  <Admin
    title="User Admin"
    theme={theme}
    layout={AppLayout}
    authProvider={authProvider}
    dataProvider={dataProvider}
    loginPage={LoginPage}
  >
    <Resource
      name="users"
      icon={PeopleIcon}
      recordRepresentation="name"
      list={UserList}
      create={UserCreate}
      edit={UserEdit}
      show={UserShow}
    />
  </Admin>
);

export default App;
