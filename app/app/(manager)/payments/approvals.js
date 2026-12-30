// Approvals: on a desktop a page of its own (board A4); on a phone the Payments page, opened on them.
import { useDesk } from '../../../src/lib/desk';
import { Approvals } from '../../../src/screens/desk/Approvals';
import Payments from './index';

export default function ApprovalsPage() {
  return useDesk() ? <Approvals /> : <Payments first="approvals" />;
}
