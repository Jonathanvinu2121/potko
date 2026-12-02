// Screens' "it worked" and "it did not load" moments.
import { View } from 'react-native';
import { useTheme } from '../theme';
import { Txt, H, Big } from './Txt';
import { Icon } from './Icon';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

// A big green tick with what just happened: "Table split successfully", "Payment successful".
// Anything below (a summary, the buttons) is passed as children.
//   tone     'warning' is for a result that is done but not all good (an import with rows left out)
//   compact  a little smaller, when much follows below
export function Success({ title, text, children, tone = 'success', compact }) {
  const t = useTheme();
  const warn = tone === 'warning';
  const size = compact ? 80 : 96;
  return (
    <View style={{ alignItems: 'center', paddingTop: compact ? 8 : 36 }}>
      <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: warn ? t.c.warningTint : t.c.success, alignItems: 'center', justifyContent: 'center' }, t.outline]}>
        <Icon name={warn ? 'alert-outline' : 'check-bold'} size={size / 2} color={warn ? 'warningText' : 'onSolid'} />
      </View>
      <Big center accessibilityLiveRegion="polite" style={{ marginTop: compact ? 16 : 22, paddingHorizontal: 12 }}>
        {title}
      </Big>
      {text ? (
        <Txt size={17} color="textSecondary" center style={{ marginTop: 8, paddingHorizontal: 12, maxWidth: 380 }}>
          {text}
        </Txt>
      ) : null}
      {children ? <View style={{ alignSelf: 'stretch', gap: 12, marginTop: compact ? 18 : 28 }}>{children}</View> : null}
    </View>
  );
}

// What a list shows while it loads, when loading failed (with a way to try again), or when it is empty.
// Returns null when there is content to show.
export function ListState({ loading, error, empty, onRetry, art, title, text, rows = 3, rowHeight = 76, children }) {
  const t = useTheme();
  if (error) {
    // Not allowed is not a connection problem: a lock, and no Try Again (it would fail the same way).
    const denied = /permission|not allowed|cannot do this/i.test(String(error));
    return (
      <EmptyState art={denied ? 'find' : 'plate'} title={denied ? 'Not available to you' : 'Couldn’t load this'} text={error}>
        {onRetry && !denied ? <Button title="Try Again" variant="secondary" small icon="refresh" onPress={onRetry} style={{ minWidth: 160 }} /> : null}
      </EmptyState>
    );
  }
  if (loading) {
    return (
      <View accessibilityLabel="Loading" style={{ gap: 12 }}>
        {Array.from({ length: rows }, (_, n) => (
          <Skeleton key={n} height={rowHeight} radius={t.radius.card} />
        ))}
      </View>
    );
  }
  if (empty)
    return (
      <EmptyState art={art} title={title} text={text}>
        {children}
      </EmptyState>
    );
  return null;
}

const NOTE = {
  neutral: ['fill', 'textSecondary'],
  primary: ['primaryTint', 'orangeInk'],
  warning: ['warningTint', 'warningText'],
  error: ['errorTint', 'errorText'],
  success: ['successTint', 'successText'],
};

// A coloured note inside a screen: why something is disabled, a rule worth knowing.
export function Notice({ icon = 'information-outline', tone = 'neutral', title, text, children, style }) {
  const t = useTheme();
  const [bg, fg] = NOTE[tone] ?? NOTE.neutral;
  return (
    <View style={[{ flexDirection: 'row', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderRadius: t.radius.button, backgroundColor: t.c[bg] }, t.outline, style]}>
      <View style={{ height: t.text(15).lineHeight, justifyContent: 'center' }}>
        <Icon name={icon} size={20} color={fg} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        {title ? (
          <Txt weight={600} color={tone === 'neutral' ? 'text' : fg}>
            {title}
          </Txt>
        ) : null}
        {text ? <Txt color={fg}>{text}</Txt> : null}
        {children}
      </View>
    </View>
  );
}

// Why a button cannot be pressed yet, said just above it.
export function Why({ children, tone = 'error' }) {
  if (!children) return null;
  return (
    <Txt weight={600} color={tone} center accessibilityLiveRegion="polite" style={{ paddingHorizontal: 12, paddingBottom: 10 }}>
      {children}
    </Txt>
  );
}

// The name of a block with the number beside it, for screens that tell what happened.
export function Fact({ label, value }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 4 }}>
      <Txt color="textSecondary" style={{ flex: 1 }}>
        {label}
      </Txt>
      <H tabular>{value}</H>
    </View>
  );
}
