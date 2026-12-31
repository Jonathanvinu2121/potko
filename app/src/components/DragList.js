import { useRef, useState } from 'react';
import { Animated, PanResponder, View, useWindowDimensions } from 'react-native';
import { useTheme, Surface } from '../theme';
import { Icon } from './Icon';
import { inOrder, movedTo } from '../lib/dragOrder';

// A white block of rows that are put in order by dragging the ⠿ handle at their left. Only the
// handle starts a drag, so the rest of the row still taps and scrolls normally. While a row is
// dragged the rows it passes slide out of its way; letting go saves the new order. The rows stay as they
// were dropped while the server is told; if it refuses, they go back.
// Screen readers get "move up" and "move down" actions on the handle instead of dragging.
//   data       the rows, top to bottom
//   keyOf      row => a unique key
//   renderRow  (row, handle) => the row; place `handle` where the ⠿ goes
//   onReorder  (rows in their new order) => a promise that is done when `data` is up to date (or nothing)
//   inset      where the fine line between two rows starts
//   cards      each row is a card of its own (renderRow draws it), `cards` points apart
//   footer     a last row that is not dragged ("Add Portion")
export function DragList({ data, keyOf, renderRow, onReorder, inset = 100, footer, disabled, cards }) {
  const t = useTheme();
  const [drag, setDrag] = useState(null); // { from, to } while a row is being dragged
  const line = useWindowDimensions().width < 350 ? Math.min(inset, 42) : inset; // a very narrow phone has no pictures
  const dy = useRef(new Animated.Value(0)).current;
  const heights = useRef({});
  const [dropped, setDropped] = useState(null); // the keys in the order they were dropped in, until the server has answered
  const drops = useRef(0);
  const rows = dropped ? inOrder(data, keyOf, dropped) : data;
  // What a drag reads: its responders are made once (below), so they must not keep an old list or callback.
  const live = useRef({ from: -1, to: -1 });
  live.current = { ...live.current, data: rows, disabled, onReorder };

  const step = () => {
    const values = Object.values(heights.current);
    return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 64;
  };
  const finish = (from, to) => {
    const { data: before, onReorder: save } = live.current;
    live.current = { ...live.current, from: -1, to: -1 };
    dy.setValue(0);
    setDrag(null);
    if (to === from || from < 0) return;
    const after = movedTo(before, from, to);
    const drop = (drops.current += 1);
    const done = () => drop === drops.current && setDropped(null); // another row may have been dropped since
    setDropped(after.map(keyOf));
    Promise.resolve(save(after)).then(done, done);
  };

  // One responder per position, made once: a drag keeps working while the list re-renders around it.
  const made = useRef({});
  const responder = (index) =>
    made.current[index] ??= PanResponder.create({
      onStartShouldSetPanResponder: () => !live.current.disabled,
      onMoveShouldSetPanResponder: () => !live.current.disabled,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        live.current = { ...live.current, from: index, to: index };
        setDrag({ from: index, to: index });
      },
      onPanResponderMove: (_, g) => {
        dy.setValue(g.dy);
        const count = live.current.data.length;
        const to = Math.max(0, Math.min(count - 1, live.current.from + Math.round(g.dy / step())));
        if (to !== live.current.to) {
          live.current.to = to;
          setDrag({ from: live.current.from, to });
        }
      },
      onPanResponderRelease: () => finish(live.current.from, live.current.to),
      onPanResponderTerminate: () => finish(live.current.from, live.current.from),
    });

  // How far a row that is not being dragged moves to make room.
  const shift = (index) => {
    if (!drag || index === drag.from) return 0;
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -step();
    if (drag.from > drag.to && index < drag.from && index >= drag.to) return step();
    return 0;
  };

  return (
    <Surface.Provider value="card">
      <View style={cards ? null : [{ borderRadius: t.radius.card, backgroundColor: t.c.card, paddingVertical: 2 }, t.lift, t.outline]}>
        {rows.map((row, index) => {
          const dragging = drag?.from === index;
          const handle = (
            <View
              {...responder(index).panHandlers}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel="Drag to change the order"
              accessibilityActions={[{ name: 'increment', label: 'Move down' }, { name: 'decrement', label: 'Move up' }]}
              onAccessibilityAction={(e) => {
                const to = e.nativeEvent.actionName === 'increment' ? index + 1 : index - 1;
                if (to >= 0 && to < rows.length) {
                  live.current = { ...live.current, from: index, to };
                  finish(index, to);
                }
              }}
              hitSlop={6}
              style={{ width: 34, minHeight: 44, alignItems: 'center', justifyContent: 'center', cursor: disabled ? 'auto' : 'grab' }}
            >
              <Icon name="drag-vertical" size={22} color={disabled ? 'off' : 'textSecondary'} />
            </View>
          );
          return (
            <Animated.View
              key={keyOf(row)}
              onLayout={(e) => { heights.current[keyOf(row)] = e.nativeEvent.layout.height; }}
              style={[
                { zIndex: dragging ? 10 : 0, transform: [{ translateY: dragging ? dy : shift(index) }] },
                cards ? { paddingBottom: index < rows.length - 1 ? cards : 0 } : dragging ? { backgroundColor: t.c.card, borderRadius: t.radius.card, ...t.float } : null,
              ]}
            >
              {index > 0 && !dragging && !cards ? <View style={{ height: t.hair, marginLeft: line, marginRight: 16, backgroundColor: drag ? 'transparent' : t.c.line }} /> : null}
              {renderRow(row, handle)}
            </Animated.View>
          );
        })}
        {footer ? (
          <>
            {rows.length > 0 ? <View style={{ height: t.hair, marginHorizontal: 16, backgroundColor: t.c.line }} /> : null}
            {footer}
          </>
        ) : null}
      </View>
    </Surface.Provider>
  );
}
