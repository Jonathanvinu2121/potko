// What the pages of the set-up share: how far it is and what is there already (server/src/routes/setup.js).
// Every call that saves a step answers with all of it again.
import { create } from 'zustand';
import { api } from '../lib/api';
import { useAuth } from './auth';

export const useSetup = create((set) => ({
  data: null,
  error: null,

  async load() {
    try {
      set({ data: await api('/setup'), error: null });
    } catch (error) {
      set({ error });
    }
  },

  // Resolves the answer, with what it says besides (added, skipped, cleared).
  async save(method, path, body) {
    const data = await api(`/setup${path}`, { method, body });
    set({ data, error: null });
    return data;
  },
}));

useAuth.subscribe((now, before) => before.user && !now.user && useSetup.setState({ data: null, error: null }));
