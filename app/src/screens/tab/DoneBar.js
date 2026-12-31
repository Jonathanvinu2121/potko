// What was just done to tables, told in a bar under a tablet's floor plan, with its Undo (boards
// TabTableTransferDone, TabTableMergeDone and TabTableSplitDone).
//   note  what store/floorNote holds
import { View } from 'react-native';
import { useTheme } from '../../theme';
import { takeBack } from '../../store/floorNote';
import { Enter, Press } from '../../theme/motion';
import { Glyph } from '../../components/Glyph';
import { Txt } from '../../components/Txt';

export function DoneBar({ note }) {
  const t = useTheme();
  const sub = note.sub ?? note.more;
  return (
    <Enter key={note.at} from="below" style={{ marginTop: 12 }}>
      <View
        accessibilityLiveRegion="polite"
        role="status"
        style={[
          { height: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingLeft: 18, paddingRight: 10, borderRadius: 20, borderWidth: 1, borderColor: t.c.cardLine, backgroundColor: t.c.card },
          t.name === 'light' ? { boxShadow: `0px 8px 24px ${t.c.lift}` } : null,
          t.outline,
        ]}
      >
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.c.success }}>
          <Glyph name="check" size={15} color="onSolid" stroke={2.8} />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Txt size={16} weight={600} numberOfLines={1}>
            {note.text}
          </Txt>
          {sub ? (
            <Txt size={13} weight={500} color="textSecondary" tabular numberOfLines={1}>
              {sub}
            </Txt>
          ) : null}
        </View>
        {note.undo ? (
          <Press onPress={takeBack} accessibilityRole="button" accessibilityLabel={`Undo: ${note.text}`} style={({ pressed }) => [{ height: 48, paddingHorizontal: 18, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? t.c.primaryLine : t.c.primaryTint }, t.outline]}>
            <Txt size={15} weight={600} color="orangeInk">
              Undo
            </Txt>
          </Press>
        ) : null}
      </View>
    </Enter>
  );
}
