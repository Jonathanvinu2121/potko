import { Children, Fragment } from 'react';
import { View } from 'react-native';
import { useTheme, Surface } from '../theme';

// A white block on the page, with room inside.
export function Card({ children, style, tone }) {
  const t = useTheme();
  return (
    <Surface.Provider value="card">
      <View style={[{ backgroundColor: t.c[tone ?? 'card'], borderRadius: t.radius.card, padding: t.d.pad }, t.lift, t.outline, style]}>{children}</View>
    </Surface.Provider>
  );
}

// A white block of rows with a fine line between them.
//   inset  where the line starts (16, or past the tile at the left of the rows)
//   tone   the colour of the block ('successTint' for a banner)
export function Group({ children, inset = 16, style, tone }) {
  const t = useTheme();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <Surface.Provider value="card">
      <View style={[{ backgroundColor: t.c[tone ?? 'card'], borderRadius: t.radius.card, overflow: 'hidden' }, tone ? null : t.lift, t.outline, style]}>
        {rows.map((row, index) => (
          <Fragment key={row.key ?? index}>
            {index > 0 ? <View style={{ height: t.hair, marginLeft: inset, marginRight: 16, backgroundColor: t.c.line }} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
    </Surface.Provider>
  );
}

// The dashed line across a bill, between its dishes and its totals. (Android draws dashes only on a
// border of all four sides, so a dashed box is drawn and all but its top edge is hidden.)
export function Dash({ style }) {
  const t = useTheme();
  return (
    <View style={[{ height: 1, overflow: 'hidden', marginVertical: 12 }, style]}>
      <View style={{ height: 6, marginHorizontal: -2, borderWidth: 1, borderStyle: 'dashed', borderColor: t.c.dashed }} />
    </View>
  );
}
