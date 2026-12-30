// The parts of the menu an order is chosen from that the phone and the tablet share.
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Press } from '../theme/motion';
import { plural } from '../lib/format';
import { categoryGlyph } from '../lib/categoryIcon';
import { ALL } from '../lib/useWaiterMenu';
import { Txt } from './Txt';
import { Mark } from './Glyph';
import { Count } from './Rows';
import { Picture } from './Picture';
import { ArrowDot, CodeChip, Wash } from './Kit';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Choices, SwitchRow } from './Forms';

// A category on the menu's first page: its drawing or photo, how many of its dishes are in the order,
// its name, its dishes and its code.
export function CategoryCard({ category: c, dishes, inOrder, onPress, style }) {
  const t = useTheme();
  return (
    <Press
      scale={0.98}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${c.name}, ${plural(dishes, 'dish', 'dishes')}${inOrder > 0 ? `, ${inOrder} in order` : ''}`}
      style={[{ flex: 1, minHeight: 100, justifyContent: 'space-between', gap: 2, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 20, overflow: 'hidden', backgroundColor: t.c.card }, t.edge, t.outline, style]}
    >
      <Wash />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View>
          {c.image_id ? (
            <Picture imageId={c.image_id} icon="silverware-fork-knife" tone="primary" size={36} radius={10} />
          ) : (
            <View style={{ width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.primary }}>
              <Mark name={categoryGlyph(c.name)} size={20} color="onPrimary" />
            </View>
          )}
          {inOrder > 0 ? (
            <View style={{ position: 'absolute', right: -7, top: -7 }}>
              <Count value={inOrder} small />
            </View>
          ) : null}
        </View>
        <ArrowDot size={32} />
      </View>
      <View style={{ gap: 3 }}>
        <Txt size={14} weight={600} numberOfLines={2}>
          {c.name}
        </Txt>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Txt size={13} weight={500} color="textMid" tabular>
            {plural(dishes, 'dish', 'dishes')}
          </Txt>
          <CodeChip code={c.code ?? c.prefix} tone="peach" />
        </View>
      </View>
    </Press>
  );
}

// Veg or not, and only what can be ordered now. menu is the page's useWaiterMenu().
export function MenuFilter({ menu, visible, onClose }) {
  const { filter, setFilter, filters, shown } = menu;
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="Filter dishes"
      width={440}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Clear" variant="secondary" disabled={!filters} onPress={() => setFilter(ALL)} style={{ flex: 1 }} />
          <Button title={`Show ${plural(shown.length, 'dish', 'dishes')}`} onPress={onClose} style={{ flex: 2 }} />
        </View>
      }
    >
      <Choices
        label="Type"
        options={[{ value: 'all', label: 'All' }, { value: 'veg', label: 'Veg' }, { value: 'non', label: 'Non-veg' }]}
        value={filter.veg}
        onChange={(veg) => setFilter((f) => ({ ...f, veg }))}
      />
      <SwitchRow plain title="Available now" text="Leaves out dishes that are unavailable" value={filter.ready} onChange={(ready) => setFilter((f) => ({ ...f, ready }))} />
    </BottomSheet>
  );
}
