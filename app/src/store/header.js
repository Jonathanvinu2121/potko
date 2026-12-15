import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'potko.header.open';

// Whether the header is open (a second row with the restaurant's name, where this person works and
// the connection) or compact (one row). The chevron under the header turns it; the choice is kept on
// this device for every page.
export const useHeader = create((set) => ({
  open: false,
  toggle() {
    set((s) => {
      const open = !s.open;
      AsyncStorage.setItem(KEY, open ? '1' : '0').catch(() => {});
      return { open };
    });
  },
}));

AsyncStorage.getItem(KEY)
  .then((value) => {
    if (value === '1') useHeader.setState({ open: true });
  })
  .catch(() => {});
