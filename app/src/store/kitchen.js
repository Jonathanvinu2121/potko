import { create } from 'zustand';

// Which section of the kitchen board is open: new, preparing or done. Kept here rather than on the
// page, so the bar at the bottom can open a section from any kitchen page.
export const useKitchenView = create((set) => ({
  section: 'new',
  show: (section) => set({ section }),
}));
