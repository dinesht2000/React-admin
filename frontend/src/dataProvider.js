import { fetchJson, fetchText } from './api/apiService';

// Converts react-admin's { pagination, sort, filter } to the backend's query string
export const buildQuery = ({ pagination, sort, filter }) => {
  const query = new URLSearchParams();
  if (pagination) {
    query.set('page', pagination.page);
    query.set('page_size', pagination.perPage);
  }
  if (sort?.field) {
    query.set('sort_field', sort.field);
    query.set('sort_order', sort.order === 'DESC' ? 'desc' : 'asc');
  }
  Object.entries(filter || {}).forEach(([key, value]) => {
    if (value != null && value !== '') query.set(key, value);
  });
  return query.toString();
};

// Like Promise.all, but fails only once every request is done, so that a refresh shows the final state
const allSettled = async (promises) => {
  const failed = (await Promise.allSettled(promises)).find(({ status }) => status === 'rejected');
  if (failed) throw failed.reason;
};

// Errors are passed on as they are: react-admin needs their status and field errors.
export const dataProvider = {
  getList: async (resource, params) => {
    const { items, total } = await fetchJson(`/${resource}?${buildQuery(params)}`);
    return { data: items, total };
  },

  getOne: async (resource, { id }) => ({ data: await fetchJson(`/${resource}/${id}`) }),

  getMany: async (resource, { ids }) => ({
    data: await Promise.all(ids.map((id) => fetchJson(`/${resource}/${id}`))),
  }),

  getManyReference: (resource, { target, id, filter, ...params }) =>
    dataProvider.getList(resource, { ...params, filter: { ...filter, [target]: id } }),

  create: async (resource, { data }) => ({
    data: await fetchJson(`/${resource}`, { method: 'POST', body: JSON.stringify(data) }),
  }),

  update: async (resource, { id, data }) => ({
    data: await fetchJson(`/${resource}/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  }),

  updateMany: async (resource, { ids, data }) => {
    await allSettled(ids.map((id) => dataProvider.update(resource, { id, data })));
    return { data: ids };
  },

  delete: async (resource, { id }) => {
    await fetchJson(`/${resource}/${id}`, { method: 'DELETE' });
    return { data: { id } };
  },

  deleteMany: async (resource, { ids }) => {
    await allSettled(ids.map((id) => dataProvider.delete(resource, { id })));
    return { data: ids };
  },

  // Custom methods. Called through useDataProvider(), they get the same session handling.

  // Resolves to the CSV text
  exportUsers: (params) => fetchText(`/users/export-csv?${buildQuery(params)}`),

  // Resolves to { total_rows, users_created, errors: [{ row, errors }] }
  uploadUsers: (file) => {
    const body = new FormData();
    body.append('file', file);
    return fetchJson('/users/upload-csv', { method: 'POST', body });
  },
};
