import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme';
import { qrCode } from '../lib/qr';
import { Glyph } from './Glyph';

// A QR code on a white card with POTKO's cloche in its middle (board TabPaymentL, "Scan to pay"). It is
// dark on white in every theme: that is how a phone reads it.
//   text   what it says; label  the same in words, for a screen reader
//   size   of the code itself; the card is `pad` wider on each side
export function QrCode({ text, label, size = 176, pad = 14, logo = 40, radius = 22 }) {
  const t = useTheme();
  // Dark squares next to each other are drawn as one bar, a hair taller than a square, so no thin lines
  // show between the rows.
  const { side, bars } = useMemo(() => {
    const grid = qrCode(text, 5);
    let d = '';
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        if (!row[x]) continue;
        let n = 1;
        while (row[x + n]) n += 1;
        d += `M${x} ${y}h${n}v1.04h-${n}z`;
        x += n;
      }
    });
    return { side: grid.length, bars: d };
  }, [text]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[
        { padding: pad, borderRadius: radius, backgroundColor: t.c.paper },
        t.name === 'light' ? { boxShadow: `0px 1px 2px ${t.c.shadowNear}, 0px 14px 34px ${t.c.shadowNear}` } : null,
        t.outline,
      ]}
    >
      <Svg width={size} height={size} viewBox={`-1 -1 ${side + 2} ${side + 2}`}>
        <Path d={bars} fill={t.c.paperInk} />
      </Svg>
      <View style={{ position: 'absolute', left: pad + (size - logo) / 2, top: pad + (size - logo) / 2, width: logo, height: logo, borderRadius: logo * 0.3, borderWidth: logo / 10, borderColor: t.c.paper, backgroundColor: t.c.primary, alignItems: 'center', justifyContent: 'center' }}>
        <Glyph name="cloche" size={logo * 0.45} color="onSolid" />
      </View>
    </View>
  );
}
