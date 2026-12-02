// True for pages shown above a bottom tab bar. The bar already keeps clear of the phone's gesture
// area, so a page above it must not leave that room a second time.
import { createContext } from 'react';

export const AboveTabBar = createContext(false);

// True for pages beside the rail of a tablet, which carries the logo itself.
export const BesideRail = createContext(false);
