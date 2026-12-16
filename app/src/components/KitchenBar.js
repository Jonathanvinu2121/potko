import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKitchenSections, useKitchenOrder, sectionOf } from '../lib/kitchen';
import { useKitchenView } from '../store/kitchen';
import { TabStrip } from './NavBar';

const SECTIONS = [
  { key: 'new', label: 'New', glyph: 'bell', tone: 'info' },
  { key: 'preparing', label: 'Preparing', glyph: 'pot', tone: 'primary' },
  { key: 'done', label: 'Done', glyph: 'check-circle' },
];

// The kitchen's three sections, at the bottom of a phone and at the left of a tablet, on every
// kitchen page: New (blue count: tickets waiting for the chef), Preparing (orange count) and Done.
// The open one follows the page: on the board, the section shown; on a ticket's page, the section
// that ticket stands in now (it moves from New to Preparing as it is accepted); none on My Dishes.
export function KitchenBar({ wide }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const sections = useKitchenSections();
  const section = useKitchenView((s) => s.section);
  const show = useKitchenView((s) => s.show);
  const ticketId = pathname.startsWith('/kitchen/') ? Number(pathname.split('/')[2]) : null;
  const ticket = useKitchenOrder(ticketId);
  const open = pathname === '/board' ? section : ticket ? sectionOf(ticket) : null;

  const go = (key) => {
    show(key);
    if (pathname !== '/board') router.dismissTo('/board');
  };

  return (
    <TabStrip
      insets={insets}
      wide={wide}
      tabs={SECTIONS.map((s) => {
        const count = s.key === 'done' ? 0 : sections[s.key].length;
        return {
          key: s.key,
          label: s.label,
          icon: s.glyph,
          badge: count > 0 ? (count > 9 ? '9+' : count) : undefined,
          badgeTone: s.tone,
          focused: open === s.key,
          onPress: () => go(s.key),
        };
      })}
    />
  );
}
