import axios from 'axios';

export const API_BASE_URL =
  import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

/**
 * Normalizes Axios errors into clear, understandable messages for
 * validation failures (400), missing resources (404), server errors (500),
 * timeouts, and unreachable network endpoints.
 */
export const extractApiError = (error, fallbackMessage = 'Something went wrong') => {
  if (error?.code === 'ECONNABORTED') {
    return 'Request timed out while waiting for the NoteNest server. Please try again.';
  }

  if (error?.response?.data?.message) {
    return error.response.data.message;
  }

  if (error?.code === 'ERR_NETWORK' || !error?.response) {
    return `Cannot reach NoteNest API at ${API_BASE_URL}. Ensure the Express backend and MongoDB are running.`;
  }

  const status = error.response.status;
  if (status >= 500) {
    return 'Server error occurred while processing your request. Please try again shortly.';
  }
  if (status === 404) {
    return 'Requested note could not be found.';
  }
  if (status >= 400) {
    return 'Invalid request. Please check your note details and try again.';
  }

  return error.message || fallbackMessage;
};

export const checkApiHealth = async () => {
  const { data } = await apiClient.get('/health');
  return data;
};

export const fetchNotes = async () => {
  const { data } = await apiClient.get('/notes');
  if (!Array.isArray(data?.data)) {
    throw new Error('Unexpected response format from GET /notes.');
  }
  return data.data;
};

export const createNote = async (payload) => {
  const { data } = await apiClient.post('/notes', payload);
  if (!data?.data?._id) {
    throw new Error('Unexpected response format from POST /notes.');
  }
  return data.data;
};

export const updateNote = async (id, payload) => {
  const { data } = await apiClient.put(`/notes/${id}`, payload);
  if (!data?.data?._id) {
    throw new Error('Unexpected response format from PUT /notes/:id.');
  }
  return data.data;
};

export const deleteNote = async (id) => {
  const { data } = await apiClient.delete(`/notes/${id}`);
  return data;
};

export default apiClient;
