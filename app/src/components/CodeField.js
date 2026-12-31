// Six boxes for a restaurant's code: 482 913. One field lies over all of them, so the keyboard, pasting
// and a screen reader treat it as one number.
import { useRef, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { useTheme, useSurface } from '../theme';
import { readCode } from '../lib/start';
import { Small, Txt } from './Txt';

export function CodeField({ value, onChange, error, hint, disabled, autoFocus, label = 'Restaurant code' }) {
  const t = useTheme();
  const surface = useSurface();
  const [focused, setFocused] = useState(false);
  const field = useRef(null);
  const box = (i) => {
    const here = focused && !disabled && i === Math.min(value.length, 5);
    return (
      <View
        key={i}
        style={{
          flex: 1,
          maxWidth: 54,
          height: 58,
          marginLeft: i === 3 ? 10 : 0,
          borderRadius: t.radius.tile,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: surface === 'card' ? t.c.fill : t.c.card,
          borderWidth: here || error ? 2 : t.name === 'contrast' ? 1.5 : 1,
          borderColor: error ? t.c.error : here ? t.c.primary : t.name === 'contrast' ? t.c.border : t.c.cardLine,
        }}
      >
        <Txt size={24} weight={600} tabular allowFontScaling={false} color={disabled ? 'textSecondary' : 'text'}>
          {value[i] ?? ''}
        </Txt>
      </View>
    );
  };
  return (
    <View style={{ gap: 8 }}>
      <View>
        <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2, 3, 4, 5].map(box)}
        </View>
        <TextInput
          ref={field}
          value={value}
          onChangeText={(text) => onChange(readCode(text))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          editable={!disabled}
          autoFocus={autoFocus}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="off"
          autoCorrect={false}
          caretHidden
          maxLength={14} // a pasted code may come with spaces; readCode keeps the six digits
          selection={{ start: value.length, end: value.length }}
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          aria-invalid={!!error}
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, color: 'transparent', backgroundColor: 'transparent', fontSize: 16, ...Platform.select({ web: { outlineStyle: 'none', caretColor: 'transparent' }, default: { opacity: 0.02 } }) }}
        />
      </View>
      {error || hint ? (
        <Small color={error ? 'errorText' : 'textSecondary'} accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined}>
          {error || hint}
        </Small>
      ) : null}
    </View>
  );
}
