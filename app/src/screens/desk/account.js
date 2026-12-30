// What can be done with somebody's account, from the staff table and from their page: switch the
// access off or on, sign them out, a new password, a one-time code, delete. Each asks first.
//   const account = useAccount({ onChange, onDeleted });
//   account.toggle(person) …;  {account.sheets} once on the page
import { useState } from 'react';
import { api } from '../../lib/api';
import { toast } from '../../store/toast';
import { useAuth } from '../../store/auth';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { LoginCodeSheet, ResetPasswordSheet } from '../../components/StaffSheets';

const fail = (err) => toast(err.message, { icon: 'alert-circle-outline', tone: 'error', duration: 5000 });
const ASK = {
  revoke: { title: (n) => `Switch off ${n}’s access?`, text: 'They are signed out now and cannot sign in until you restore their access. Nothing is deleted.', label: 'Switch off access' },
  logout: { title: (n) => `Log ${n} out of every device?`, text: 'The screen goes back to sign-in now. They can sign in again with their password.', label: 'Log out' },
  delete: { title: (n) => `Delete ${n}?`, text: 'They can no longer sign in and leave the staff list. Their name stays on the orders, payments and reports they were part of.', label: 'Delete staff' },
};

export function useAccount({ onChange, onDeleted }) {
  const otpRoles = useAuth((s) => s.restaurant?.settings?.otp_roles);
  const [asking, setAsking] = useState(null); // { what, person }
  const [resetting, setResetting] = useState(null);
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);

  const act = async () => {
    const { what, person } = asking;
    setBusy(true);
    try {
      if (what === 'delete') {
        await api(`/users/${person.id}`, { method: 'DELETE' });
        toast(`${person.name} deleted`, { tone: 'success' });
        (onDeleted ?? onChange)();
      } else if (what === 'revoke') {
        await api(`/users/${person.id}`, { method: 'PATCH', body: { active: false } });
        toast(`${person.name} can no longer sign in`, { tone: 'success' });
        await onChange();
      } else {
        const { ended } = await api(`/users/${person.id}/logout`, { method: 'POST', body: {} });
        toast(ended ? `${person.name} is signed out everywhere` : 'Nothing was signed in', { tone: 'success' });
        await onChange();
      }
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
      setAsking(null);
    }
  };
  const restore = (person) =>
    api(`/users/${person.id}`, { method: 'PATCH', body: { active: true } })
      .then(() => {
        toast(`${person.name} can sign in again`, { tone: 'success' });
        return onChange();
      })
      .catch(fail);
  const ask = asking ? ASK[asking.what] : null;
  return {
    toggle: (person) => (person.active ? setAsking({ what: 'revoke', person }) : restore(person)),
    logout: (person) => setAsking({ what: 'logout', person }),
    remove: (person) => setAsking({ what: 'delete', person }),
    reset: setResetting,
    mayCode: (person) => !!otpRoles?.includes(person.role),
    code: (person) => api(`/users/${person.id}/otp`, { method: 'POST' }).then(setCode).catch(fail),
    sheets: (
      <>
        <ResetPasswordSheet person={resetting} onClose={() => setResetting(null)} onDone={() => onChange()} />
        <LoginCodeSheet code={code} onClose={() => setCode(null)} />
        <ConfirmSheet visible={!!asking} title={ask?.title(asking.person.name) ?? ''} text={ask?.text} confirmLabel={ask?.label ?? ''} destructive busy={busy} onConfirm={act} onClose={() => setAsking(null)} />
      </>
    ),
  };
}
