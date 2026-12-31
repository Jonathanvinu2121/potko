import { useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '../../../src/theme';
import { Press } from '../../../src/theme/motion';
import { AREA_KINDS, areasProblem, firstTable, newArea, startAreas } from '../../../src/lib/setup';
import { plural } from '../../../src/lib/format';
import { useSetup } from '../../../src/store/setup';
import { Amount, Block, StepPage, useStepDraft, useWide } from '../../../src/components/SetupPage';
import { AddLine, Chips } from '../../../src/components/DeskForm';
import { TextField } from '../../../src/components/TextField';
import { TableArt } from '../../../src/components/TableGraphic';
import { Glyph } from '../../../src/components/Glyph';
import { Small, Txt } from '../../../src/components/Txt';

const from = (data) => ({ areas: startAreas(data) });

// Step 2: the dining areas, how many tables stand in each, and for how many people.
export default function TablesStep() {
  const { data, form, set, changed, begin } = useStepDraft(from);
  const save = useSetup((s) => s.save);
  const { areas } = form;
  const change = (i, changes) => set({ areas: areas.map((a, n) => (n === i ? { ...a, ...changes } : a)) });

  const onSave = async () => {
    const now = await save('PUT', '/tables', { areas: areas.map((a) => ({ ...a, id: a.id ?? undefined })) });
    begin(from(now));
    return now;
  };

  return (
    <StepPage
      step="tables"
      sub="Each area of your restaurant and the tables in it. Names, shapes and the floor plan can be changed later under More, Tables."
      changed={changed.length > 0}
      problem={areasProblem(areas)}
      note={plural(areas.reduce((n, a) => n + a.tables, 0), 'table')}
      onSave={onSave}
    >
      {areas.map((area, i) => (
        <Area key={area.id ?? `new-${i}`} area={area} first={data.numbered ? firstTable(areas, i) : null} onChange={(changes) => change(i, changes)} taken={areas.filter((_, n) => n !== i)} onRemove={areas.length > 1 ? () => set({ areas: areas.filter((_, n) => n !== i) }) : null} />
      ))}
      {areas.length < 12 ? <AddLine title="Add a dining area" onPress={() => set({ areas: [...areas, newArea(areas)] })} /> : null}
    </StepPage>
  );
}

//   first  the number of its first table; null: the tables have names of their own, or are in use
function Area({ area, first, taken, onChange, onRemove }) {
  const t = useTheme();
  const wide = useWide();
  // Another kind brings its usual name along, unless the area was given one of its own.
  const pick = (kind) => {
    const usual = !area.name.trim() || AREA_KINDS.some((k) => k.name === area.name.trim());
    const name = AREA_KINDS.find((k) => k.value === kind).name;
    onChange(usual && !taken.some((a) => a.name.trim().toLowerCase() === name.toLowerCase()) ? { kind, name } : { kind });
  };
  const name = area.name.trim() || 'this area';
  return (
    <Block>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
        <TextField label="Dining area" value={area.name} onChangeText={(text) => onChange({ name: text })} placeholder="e.g. Main Hall" autoCapitalize="words" maxLength={40} style={{ flex: 1 }} />
        {onRemove ? (
          <Press onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={({ pressed, hovered }) => [{ width: t.d.control, height: t.d.control, borderRadius: t.radius.control, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed || hovered ? t.c.errorTint : t.c.fill }, t.outline]}>
            <Glyph name="trash" size={19} color="errorText" />
          </Press>
        ) : null}
      </View>
      <Chips label={`Kind of ${name}`} options={AREA_KINDS} value={area.kind} onChange={pick} />
      <View style={{ flexDirection: 'row', gap: wide ? 32 : 14, maxWidth: 520 }}>
        <Amount label="Tables" value={area.tables} max={60} onChange={(tables) => onChange({ tables })} />
        <Amount label="Seats at a table" value={area.seats} min={1} max={50} onChange={(seats) => onChange({ seats })} />
      </View>
      <Tables count={area.tables} seats={area.seats} first={first} />
    </Block>
  );
}

// The tables as they will stand on the floor plan: one row of them, and how many more there are.
function Tables({ count, seats, first }) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const size = 66;
  const room = Math.max(1, Math.floor((width + 6) / (size + 6)));
  const shown = count > room ? room - 1 : count;
  const words = !count ? 'No tables here yet' : first === null ? `${plural(count, 'table')}. New ones get the next free numbers; the others keep their names.` : count === 1 ? `Table T${first}` : `Tables T${first} to T${first + count - 1}`;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ gap: 8 }}>
      {count && width ? (
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, borderRadius: t.radius.small }]}>
          {Array.from({ length: shown }, (_, i) => (
            <TableArt key={i} label={first === null ? '' : `T${first + i}`} seats={seats} width={size} />
          ))}
          {count > shown ? <Txt size={14} weight={600} color="textSecondary" tabular style={{ paddingHorizontal: 8 }}>+{count - shown}</Txt> : null}
        </View>
      ) : null}
      <Small tabular accessibilityLiveRegion="polite">{words}</Small>
    </View>
  );
}
