// The parts of a sheet's typing layout (boards 2b2 "Item sheet, keyboard open" and 7b2 "Request
// cancel, keyboard open"): what the sheet shows while the keyboard is up.
//   SheetField    a note field. At rest it is the grey row it always was; while the keyboard is up
//                 and this field has it, it opens out: a label row with a count (19/80), a box with
//                 a 2 px orange edge and a soft orange ring, a hint line, and quick-pick chips.
//   SheetSummary  one grey row that stands for the choices made above the field, with Edit, which
//                 puts the keyboard away so those choices come back.
//   WhileTyping / NotWhileTyping   show a part only in one of the two layouts.
// The text box is always the same element in the same place, so focus survives the change of
// layout (a browser would lose it if the field became a different element).
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useTheme, fonts } from '../theme';
import { useSheetTyping } from './BottomSheet';
import { hideKeyboard } from '../lib/keyboard';
import { Txt } from './Txt';
import { Glyph } from './Glyph';
import { Press } from '../theme/motion';

export function NotWhileTyping({ children }) {
  return useSheetTyping() ? null : children;
}

// The words of a list like "Peanuts, mild dairy", one by one, without empty ones.
const words = (value) =>
  value
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
const has = (value, word) => words(value).some((w) => w.toLowerCase() === word.toLowerCase());

//   icon, label     the drawing and the name of the field ("Allergy")
//   danger          the label is red (an allergy)
//   hint            the line under the open box
//   picks           quick-pick words; a tap adds the word to the field, or takes it out
//   onOpen(open)    told when the field opens out for typing, and when it folds again
export function SheetField({ icon, label, value, onChangeText, placeholder, maxLength, hint, picks, danger, onOpen }) {
  const t = useTheme();
  const typing = useSheetTyping();
  const [focused, setFocused] = useState(false);
  const open = typing && focused;
  useEffect(() => {
    onOpen?.(open);
  }, [open]);
  const toggle = (word) => {
    const list = words(value);
    const next = has(value, word) ? list.filter((w) => w.toLowerCase() !== word.toLowerCase()) : [...list, word];
    const text = next.join(', ');
    onChangeText(maxLength ? text.slice(0, maxLength) : text);
  };
  return (
    <View style={{ gap: 8 }}>
      {open ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Glyph name={icon} size={16} color={danger ? 'errorText' : 'text'} />
            <Txt size={14} weight={600} color={danger ? 'errorText' : 'text'}>
              {label}
            </Txt>
          </View>
          {maxLength ? (
            <Txt size={12} weight={500} color="textSecondary" tabular accessibilityLabel={`${value.length} of ${maxLength} letters`}>
              {`${value.length}/${maxLength}`}
            </Txt>
          ) : null}
        </View>
      ) : null}
      <View
        style={[
          {
            flexDirection: 'row',
            alignItems: open ? 'flex-start' : 'center',
            gap: 10,
            borderRadius: 14,
          },
          open
            ? {
                minHeight: 88,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderWidth: 2,
                borderColor: t.c.primary,
                backgroundColor: t.c.card,
                boxShadow: `0px 0px 0px 4px ${t.c.primary}24`,
              }
            : [
                {
                  minHeight: 44,
                  paddingHorizontal: 14,
                  backgroundColor: t.c.fill,
                },
                t.outline,
              ],
        ]}
      >
        {open ? null : <Glyph name={icon} size={18} color="textSecondary" />}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder}
          placeholderTextColor={t.c.textSecondary}
          accessibilityLabel={label}
          accessibilityHint={hint}
          autoCapitalize="sentences"
          maxLength={maxLength}
          multiline
          // closed it is one line high, like the grey row it always was; open it shows three
          numberOfLines={open ? 3 : 1}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: open ? 64 : 20,
            maxHeight: open ? undefined : 44,
            paddingVertical: open ? 2 : 12,
            fontFamily: fonts[500],
            fontSize: t.text(open ? 15 : 14).fontSize,
            lineHeight: open ? 22 : 20,
            color: t.c.text,
            textAlignVertical: open ? 'top' : 'center',
            ...Platform.select({
              web: { outlineStyle: 'none', resize: 'none' },
            }),
          }}
        />
      </View>
      {open && hint ? (
        <Txt size={12} weight={500} color="textSecondary">
          {hint}
        </Txt>
      ) : null}
      {open && picks?.length ? (
        <KeepFocus style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {picks.map((word) => {
            const on = has(value, word);
            return (
              <Press
                key={word}
                onPress={() => toggle(word)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={word}
                style={[
                  {
                    height: 34,
                    paddingHorizontal: 12,
                    borderRadius: t.radius.pill,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                  },
                  on
                    ? { backgroundColor: t.c.ink }
                    : {
                        backgroundColor: t.c.card,
                        borderWidth: 1,
                        borderColor: t.c.cardLine,
                      },
                ]}
              >
                {on ? <Glyph name="check" size={14} color="onInk" /> : null}
                <Txt size={13} weight={on ? 600 : 500} color={on ? 'onInk' : 'text'}>
                  {on ? word : `+ ${word}`}
                </Txt>
              </Press>
            );
          })}
        </KeepFocus>
      ) : null}
    </View>
  );
}

// In a browser a press on a button takes the focus away from the field being typed in, and the
// keyboard goes. Inside this row it does not, so the quick-pick chips can be tapped while typing.
// (In the phone app the sheet keeps the keyboard up on its own: keyboardShouldPersistTaps.)
function KeepFocus({ style, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (Platform.OS !== 'web' || !node?.addEventListener) return undefined;
    const stop = (e) => e.preventDefault();
    node.addEventListener('mousedown', stop);
    node.addEventListener('pointerdown', stop);
    return () => {
      node.removeEventListener('mousedown', stop);
      node.removeEventListener('pointerdown', stop);
    };
  }, []);
  return (
    <View ref={ref} style={style}>
      {children}
    </View>
  );
}

//   lead    something at the left (a size tag, a drawing)
//   title   the first line, what was chosen
//   line    the second line, grey
export function SheetSummary({ lead, title, line }) {
  const t = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: t.c.background,
        borderWidth: 1,
        borderColor: t.c.line,
      }}
    >
      {lead}
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt size={14} weight={600} numberOfLines={1}>
          {title}
        </Txt>
        {line ? (
          <Txt size={12} weight={500} color="textSecondary" numberOfLines={1}>
            {line}
          </Txt>
        ) : null}
      </View>
      <Pressable onPress={hideKeyboard} accessibilityRole="button" accessibilityLabel="Edit choices" hitSlop={10}>
        <Txt size={13} weight={600} color="orangeInk">
          Edit
        </Txt>
      </Pressable>
    </View>
  );
}

// The small peach tag at the left of a summary row: "Full".
export function SummaryTag({ text }) {
  const t = useTheme();
  return (
    <View
      style={{
        height: 28,
        paddingHorizontal: 9,
        borderRadius: 8,
        backgroundColor: t.c.primaryTint,
        justifyContent: 'center',
      }}
    >
      <Txt size={12} weight={600} color="orangeInk">
        {text}
      </Txt>
    </View>
  );
}
