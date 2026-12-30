// True for pages shown above a bottom tab bar. The bar already keeps clear of the phone's gesture
// area, so a page above it must not leave that room a second time.
import { createContext } from 'react';
import { Platform } from 'react-native';

export const AboveTabBar = createContext(false);

// True for pages beside the rail of a tablet, which carries the logo itself.
export const BesideRail = createContext(false);

// Where Back leads from one section to another. In a browser it shows the page that was on the screen before,
// whichever section that was (the default skipped it, and after "Dashboard" it left the app). Android's own
// Back goes to the first section and then leaves, as in other apps.
export const backBehavior = Platform.OS === 'web' ? 'fullHistory' : 'firstRoute';
