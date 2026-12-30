import { useContext, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { useTheme, useSurface, fonts } from '../theme';
import { Txt, Small } from './Txt';
import { Icon } from './Icon';
import { PlainFields } from '../lib/desk';

// A labelled input. `secure` hides the text and adds a show/hide eye.
//   icon      a quiet icon at the left
//   prefix    quiet words at the left: ₹
//   optional  says "· optional" beside the label (or any words given)
//   hint      a line under the field
//   error     true draws a red ring; words draw the ring and say under the box what is wrong
//   right     something inside the field at the right
//   plain  the quieter field of the staff form (board M12): 48 high with a fine grey edge, its label
//          small and grey, the text 15
export function TextField({ label, required, optional, secure, error, hint, icon, prefix, right, style, large, plain: fine, ...inputProps }) {
  const t = useTheme();
  const plain = useContext(PlainFields) || fine;
  const surface = useSurface();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  // A field the person may only read (editable={false}) looks set back, so nobody types into it in vain.
  const readOnly = inputProps.editable === false;
  const ring = error ? t.c.error : focused ? t.c.ink : null;
  const edge = ring ? 2 : 1; // plain only: the fine edge thickens while typing or wrong

  return (
    <View style={[{ gap: 6 }, style]}>
      {label ? (
        <Txt size={plain ? 12 : 13} weight={600} color={plain ? 'textSecondary' : 'text'} style={{ paddingHorizontal: 4 }}>
          {label}
          {required ? ' *' : ''}
          {optional ? (
            <Txt size={13} weight={500} color="textSecondary">
              {' '}
              · {optional === true ? 'optional' : optional}
            </Txt>
          ) : null}
        </Txt>
      ) : null}
      <View
        style={[
          {
            flexDirection: 'row',
            alignItems: inputProps.multiline ? 'flex-start' : 'center',
            gap: 12,
            minHeight: inputProps.multiline ? 92 : plain ? 48 : t.d.control,
            borderRadius: plain ? t.radius.tile : t.radius.control,
            paddingHorizontal: 16,
            backgroundColor: surface === 'card' || readOnly ? t.c.fill : t.c.card,
          },
          surface === 'card' || readOnly || plain ? null : t.lift,
          t.outline,
          plain
            ? { borderWidth: edge, borderColor: ring ?? t.c.cardLine, paddingHorizontal: 15 - edge }
            : { borderWidth: 2.5, borderColor: ring ?? (t.name === 'contrast' ? t.c.border : 'transparent'), paddingHorizontal: 13.5 },
        ]}
      >
        {icon ? <Icon name={icon} size={20} color="textSecondary" style={inputProps.multiline ? { marginTop: 14 } : null} /> : null}
        {prefix ? (
          <Txt size={17} color="textSecondary" style={{ marginRight: -4 }}>
            {prefix}
          </Txt>
        ) : null}
        <TextInput
          placeholderTextColor={t.c.hint}
          autoCapitalize="none"
          autoCorrect={false}
          {...inputProps}
          accessibilityLabel={label ?? inputProps.accessibilityLabel ?? inputProps.placeholder}
          accessibilityHint={typeof error === 'string' ? error : hint ?? inputProps.accessibilityHint}
          secureTextEntry={secure && hidden}
          onFocus={(e) => {
            setFocused(true);
            inputProps.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            inputProps.onBlur?.(e);
          }}
          style={{
            flex: 1,
            minWidth: 0,
            // It fills its box: a tap anywhere in it types there, and the whole box is kept above the keyboard.
            minHeight: (inputProps.multiline ? 92 : plain ? 48 : t.d.control) - 2 * (plain ? edge : 2.5),
            paddingHorizontal: 0,
            paddingVertical: 0,
            // A box of several lines starts its text at the top, with the same inset as a one-line box.
            ...(inputProps.multiline ? { paddingVertical: 12, textAlignVertical: 'top' } : null),
            fontFamily: fonts[large ? 700 : plain ? 500 : 400],
            fontSize: t.text(large ? 22 : plain ? 15 : 17).fontSize,
            color: t.c.text,
            ...Platform.select({ web: { outlineStyle: 'none' } }), // the ring already shows focus
          }}
        />
        {right}
        {secure ? (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            style={{ width: 44, height: 44, marginRight: -8, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color="textSecondary" />
          </Pressable>
        ) : null}
      </View>
      {typeof error === 'string' && error ? (
        <Small color="error" accessibilityLiveRegion="polite" style={{ paddingHorizontal: 4 }}>
          {error}
        </Small>
      ) : hint ? (
        <Small style={{ paddingHorizontal: 4 }}>{hint}</Small>
      ) : null}
    </View>
  );
}
