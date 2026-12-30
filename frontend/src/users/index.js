import React, { useState } from 'react';
import {
  BulkDeleteButton,
  Button,
  Create,
  CreateButton,
  Datagrid,
  DateField,
  DeleteButton,
  Edit,
  EditButton,
  EmailField,
  FilterButton,
  FunctionField,
  List,
  ListButton,
  PasswordInput,
  SaveButton,
  SearchInput,
  SelectInput,
  Show,
  ShowButton,
  SimpleForm,
  SimpleList,
  SimpleShowLayout,
  TextField,
  TextInput,
  Title,
  Toolbar,
  TopToolbar,
  downloadCSV,
  email,
  maxLength,
  minLength,
  required,
  useCreatePath,
  useDataProvider,
  useGetIdentity,
  useListContext,
  useNotify,
  usePermissions,
  useRecordContext,
} from 'react-admin';
import { Alert, Box, Button as MuiButton, Chip, Link, Typography, useMediaQuery } from '@mui/material';
import DownloadIcon from '@mui/icons-material/DownloadOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { tints } from '../theme';
import { BulkUploadButton } from './BulkUploadButton';

// Choices, also used to label and colour the chips

const JOB_ROLES = [
  { id: 'manager', name: 'Manager', tint: tints.violet },
  { id: 'developer', name: 'Developer', tint: tints.teal },
];
const STATUSES = [
  { id: 'active', name: 'Active', tint: tints.green },
  { id: 'inactive', name: 'Inactive', tint: tints.grey },
];
const ACCOUNT_ROLES = [
  { id: 'admin', name: 'Admin', tint: tints.blue },
  { id: 'corporate_admin', name: 'Corporate admin', tint: tints.amber },
  { id: 'end_user', name: 'End user', tint: tints.grey },
];

const ChoiceChip = ({ source, choices }) => {
  const record = useRecordContext();
  const choice = choices.find(({ id }) => id === record?.[source]);
  return choice ? <Chip size="small" label={choice.name} sx={choice.tint} /> : (
    <Typography component="span" variant="body2" color="text.secondary">Not set</Typography>
  );
};

// Validation: quick feedback only, the backend has the final say

const validateName = [required(), minLength(2), maxLength(100)];
const validateEmail = [required(), email(), maxLength(254)];
const validatePassword = [
  maxLength(500),
  (value) => (value && value.trim() !== value ? 'Must not start or end with a space' : undefined),
];

// Transforms for saving

// This role may send the job role and nothing else
export const onlyJobRole = ({ role }) => ({ role });

// A form that has been open for a while must not write its old values over somebody else's changes
export const onlyChanges = (data, { previousData }) =>
  Object.fromEntries(Object.entries(data).filter(([key, value]) => value !== previousData?.[key]));

// When a session ends during a save or delete, signing out cancels the request with an error that has
// no message. react-admin would announce that as "Server communication error", over the real reason.
const useErrorNotification = () => {
  const notify = useNotify();
  return { onError: (error) => error?.message && notify(error.message, { type: 'error' }) };
};

// List

const filters = [
  <SearchInput source="search" placeholder="Search name or email" alwaysOn />,
  <SelectInput source="role" label="Job role" choices={JOB_ROLES} />,
  <SelectInput source="status" choices={STATUSES} />,
  <SelectInput source="account_role" choices={ACCOUNT_ROLES} />,
];

const ExportButton = () => {
  const { filterValues, sort } = useListContext();
  const [exporting, setExporting] = useState(false);
  const dataProvider = useDataProvider();
  const notify = useNotify();

  const handleExport = async () => {
    setExporting(true);
    try {
      const csv = await dataProvider.exportUsers({ filter: filterValues, sort });
      if (typeof csv === 'string') {
        // not a string when signed out
        downloadCSV(`\ufeff${csv}`, 'users_export'); // Excel needs the byte order mark to read UTF-8
      }
    } catch (error) {
      notify(error.message, { type: 'error' });
    } finally {
      setExporting(false);
    }
  };

  return <Button label="Export" onClick={handleExport} disabled={exporting}><DownloadIcon /></Button>;
};

const ListActions = () => {
  const { permissions = {} } = usePermissions();
  return (
    <TopToolbar>
      <FilterButton />
      {permissions.canExport && <ExportButton />}
      {permissions.canImport && <BulkUploadButton />}
      {permissions.canCreate && <CreateButton variant="contained" />}
    </TopToolbar>
  );
};

// A real link, so that rows can also be opened with the keyboard
const NameLink = () => {
  const record = useRecordContext();
  const createPath = useCreatePath();
  return (
    <Link
      component={RouterLink}
      to={createPath({ resource: 'users', type: 'show', id: record.id })}
      onClick={(e) => e.stopPropagation()}
      color="text.primary"
      fontWeight={600}
      underline="hover"
    >
      {record.name}
    </Link>
  );
};

// Without this, react-admin says "No results found" when the list could not be loaded.
// Rows that are already on screen stay when a later refresh fails.
const ListContent = ({ children }) => {
  const { data, error, refetch } = useListContext();
  if (!error || data) return children;
  return (
    <Alert
      severity="error"
      action={<MuiButton color="inherit" size="small" onClick={() => refetch()}>Try again</MuiButton>}
    >
      {error.message}
    </Alert>
  );
};

export const UserList = () => {
  const { permissions = {} } = usePermissions();
  const { identity } = useGetIdentity();
  const mutationOptions = useErrorNotification();
  const isSmall = useMediaQuery((theme) => theme.breakpoints.down('md'));
  const isWide = useMediaQuery((theme) => theme.breakpoints.up('lg'));

  return (
    <List filters={filters} actions={<ListActions />} sort={{ field: 'created_at', order: 'DESC' }} empty={false}>
      <ListContent>
        {isSmall ? (
          <SimpleList
            linkType="show"
            primaryText={(record) => record.name}
            secondaryText={(record) => record.email}
            tertiaryText={() => <ChoiceChip source="status" choices={STATUSES} />}
          />
        ) : (
          <Datagrid
            rowClick="show"
            bulkActionButtons={permissions.canDelete ? <BulkDeleteButton mutationOptions={mutationOptions} /> : false}
            // react-admin passes undefined for rows selected on another page
            isRowSelectable={(record) => !identity || record?.id !== identity.id}
          >
            <FunctionField source="name" render={() => <NameLink />} />
            <EmailField
              source="email"
              onClick={(e) => e.stopPropagation()}
              color="text.secondary"
              underline="hover"
            />
            <FunctionField source="role" label="Job role" render={() => <ChoiceChip source="role" choices={JOB_ROLES} />} />
            <FunctionField source="status" render={() => <ChoiceChip source="status" choices={STATUSES} />} />
            <FunctionField
              source="account_role"
              render={() => <ChoiceChip source="account_role" choices={ACCOUNT_ROLES} />}
            />
            {isWide && <DateField source="created_at" />}
            {permissions.canEdit && <EditButton />}
          </Datagrid>
        )}
      </ListContent>
    </List>
  );
};

// Create and edit

const FormToolbar = () => (
  <Toolbar>
    <SaveButton />
  </Toolbar>
);

const NotAllowed = () => (
  <Box sx={{ mt: 3, maxWidth: 640 }}>
    <Title title="Not allowed" />
    <Alert severity="info" action={<ListButton label="Back to users" />}>
      You don't have permission to do this.
    </Alert>
  </Box>
);

const useIsSelf = () => {
  const record = useRecordContext();
  const { identity } = useGetIdentity();
  return !!record && record.id === identity?.id;
};

const NewPasswordInput = () => (
  <PasswordInput
    source="password"
    label="New password"
    validate={validatePassword}
    autoComplete="new-password"
    helperText={`Leave empty to keep the current password. ${
      useIsSelf() ? 'Changing it signs you out.' : 'Changing it signs this person out.'
    }`}
    fullWidth
  />
);

const AccessInputs = () => {
  const disabled = useIsSelf();
  return (
    <>
      <SelectInput
        source="status"
        choices={STATUSES}
        defaultValue="active"
        validate={required()}
        disabled={disabled}
        helperText="Inactive users cannot sign in"
        fullWidth
      />
      <SelectInput
        source="account_role"
        choices={ACCOUNT_ROLES}
        defaultValue="end_user"
        validate={required()}
        disabled={disabled}
        helperText={disabled ? 'You cannot change your own status or account role' : 'Decides what this person may do here'}
        fullWidth
      />
    </>
  );
};

export const UserCreate = () => {
  const { permissions, isLoading } = usePermissions();
  const mutationOptions = useErrorNotification();
  if (isLoading) return null;
  if (!permissions?.canCreate) return <NotAllowed />;

  return (
    <Create
      title="Create user"
      redirect="show"
      mutationOptions={mutationOptions}
      actions={<TopToolbar><ListButton /></TopToolbar>}
      sx={{ maxWidth: 640 }}
    >
      <SimpleForm toolbar={<FormToolbar />}>
        <TextInput source="name" validate={validateName} fullWidth />
        <TextInput source="email" type="email" validate={validateEmail} fullWidth />
        <PasswordInput
          source="password"
          validate={[required(), ...validatePassword]}
          autoComplete="new-password"
          fullWidth
        />
        <SelectInput source="role" label="Job role" choices={JOB_ROLES} emptyText="Not set" fullWidth />
        <AccessInputs />
      </SimpleForm>
    </Create>
  );
};

const Identity = () => {
  const record = useRecordContext();
  return record ? (
    <Box sx={{ mb: 1, overflowWrap: 'anywhere' }}>
      <Typography variant="h4" component="h2">{record.name}</Typography>
      <Typography color="text.secondary">{record.email}</Typography>
    </Box>
  ) : null;
};

const RecordActions = ({ children }) => {
  const { permissions = {} } = usePermissions();
  const { identity } = useGetIdentity();
  const record = useRecordContext();
  const mutationOptions = useErrorNotification();
  return (
    <TopToolbar>
      <ListButton />
      {children}
      {permissions.canDelete && record && identity && record.id !== identity.id && (
        // Set here because it would otherwise follow the edit form, which is not undoable
        <DeleteButton mutationMode="undoable" mutationOptions={mutationOptions} />
      )}
    </TopToolbar>
  );
};

export const UserEdit = () => {
  const { permissions, isLoading } = usePermissions();
  const mutationOptions = useErrorNotification();
  if (isLoading) return null;
  if (!permissions?.canEdit) return <NotAllowed />;
  const { canEditAllFields } = permissions;

  return (
    <Edit
      title="Edit user"
      actions={<RecordActions><ShowButton /></RecordActions>}
      mutationMode="pessimistic"
      mutationOptions={mutationOptions}
      transform={canEditAllFields ? onlyChanges : onlyJobRole}
      sx={{ maxWidth: 640 }}
    >
      <SimpleForm toolbar={<FormToolbar />}>
        <Identity />
        {canEditAllFields && (
          <>
            <TextInput source="name" validate={validateName} fullWidth />
            <TextInput source="email" type="email" validate={validateEmail} fullWidth />
            <NewPasswordInput />
          </>
        )}
        <SelectInput source="role" label="Job role" choices={JOB_ROLES} emptyText="Not set" fullWidth />
        {canEditAllFields && <AccessInputs />}
      </SimpleForm>
    </Edit>
  );
};

// Show

export const UserShow = () => {
  const { permissions = {} } = usePermissions();
  return (
    <Show
      title="User details"
      actions={<RecordActions>{permissions.canEdit && <EditButton />}</RecordActions>}
      sx={{ maxWidth: 640 }}
    >
      <SimpleShowLayout sx={{ p: 3 }}>
        <FunctionField label={false} render={() => <Identity />} />
        <FunctionField label="Status" render={() => <ChoiceChip source="status" choices={STATUSES} />} />
        <FunctionField label="Job role" render={() => <ChoiceChip source="role" choices={JOB_ROLES} />} />
        <FunctionField label="Account role" render={() => <ChoiceChip source="account_role" choices={ACCOUNT_ROLES} />} />
        <DateField source="created_at" showTime />
        <DateField source="updated_at" showTime />
        <TextField source="id" label="ID" sx={{ overflowWrap: 'anywhere' }} />
      </SimpleShowLayout>
    </Show>
  );
};
