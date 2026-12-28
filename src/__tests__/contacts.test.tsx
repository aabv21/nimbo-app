// The trusted-contacts screen: inviting with its consent and the code shown once, the owner's list with when each
// contact last looked, removing access, and accepting a code.
import { fireEvent, render, screen, waitFor } from '../test/renderFollowed';
import { router } from 'expo-router';

import Contacts from '../app/contacts';
import { ConditionProvider } from '../condition/ConditionProvider';
import { acceptInvite, endContact, fetchContacts, fetchSharedWithMe, inviteContact, setContactRole } from '../contacts/contactsRepository';
import type { Contact } from '../contacts/contactsRepository';
import { translate } from '../i18n';
import type { MessageKey, Params } from '../i18n';
import { showUrgentCare } from '../redflags/urgentCare';
import { careRecord } from '../test/conditionFixture';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useFocusEffect: (effect: () => void) => {
    jest.requireActual<typeof import('react')>('react').useEffect(() => {
      effect();
    }, [effect]);
  },
}));
jest.mock('../contacts/contactsRepository', () => ({
  ...jest.requireActual<typeof import('../contacts/contactsRepository')>('../contacts/contactsRepository'),
  fetchContacts: jest.fn(),
  fetchSharedWithMe: jest.fn(),
  inviteContact: jest.fn(),
  acceptInvite: jest.fn(),
  endContact: jest.fn(),
  setContactRole: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../redflags/urgentCare', () => ({ showUrgentCare: jest.fn() }));

const t = (key: MessageKey, params?: Params): string => translate('en', key, params);
const ACTIVE: Contact = { id: 'c1', label: 'My daughter', status: 'active', codeExpiresAt: '2026-12-01T00:00:00Z', acceptedAt: '2026-12-01T10:00:00Z', lastViewedAt: '2026-12-09T15:00:00Z', role: 'viewer', current: true, covers: { moments: true, daily: true } };
const PENDING: Contact = { id: 'c2', label: 'My brother', status: 'invited', codeExpiresAt: '2026-12-12T12:00:00Z', acceptedAt: null, lastViewedAt: null, role: 'viewer', current: true, covers: { moments: true, daily: true } };

function lists(contacts: Contact[] = [], shared: { id: string; sharedName: string; since: string }[] = []): void {
  jest.mocked(fetchContacts).mockResolvedValue({ ok: true, value: contacts });
  jest.mocked(fetchSharedWithMe).mockResolvedValue({ ok: true, value: shared });
}

beforeEach(() => {
  jest.clearAllMocks();
  lists();
  jest.mocked(endContact).mockResolvedValue({ ok: true, value: undefined });
  jest.mocked(setContactRole).mockResolvedValue({ ok: true, value: undefined });
});

test('with nobody, each part says so and offers its one action', async () => {
  await render(<Contacts />);
  expect(await screen.findByText(t('contacts.mine.empty'))).toBeOnTheScreen();
  expect(screen.getByText(t('contacts.shared.empty'))).toBeOnTheScreen();
  expect(screen.getByTestId('contacts-invite')).toBeEnabled();
  expect(screen.getByTestId('contacts-have-code')).toBeEnabled();
});

describe('inviting', () => {
  test('says what the contact will and will not see before anything is created', async () => {
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    for (const key of ['contacts.consent.sees.episodes', 'contacts.consent.sees.medications', 'contacts.consent.sees.checkins', 'contacts.consent.sees.habits', 'contacts.consent.sees.moments', 'contacts.consent.sees.sheet', 'contacts.consent.sees.care_medications'] as const) {
      expect(screen.getByText(`• ${t(key)}`)).toBeOnTheScreen();
    }
    for (const key of ['contacts.consent.never', 'contacts.consent.only_followed', 'contacts.consent.revoke', 'contacts.consent.not_legal'] as const) {
      expect(screen.getByText(t(key))).toBeOnTheScreen();
    }
    expect(inviteContact).not.toHaveBeenCalled();
  });

  test('needs both names and the consent; then shows the code once, in two groups, and reloads the list', async () => {
    jest.mocked(inviteContact).mockResolvedValue({ ok: true, value: { id: 'c2', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' } });
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    const create = screen.getByTestId('contacts-create-code');
    expect(create).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('contacts-label'), '  My brother ');
    await fireEvent.changeText(screen.getByTestId('contacts-shared-name'), 'Mum');
    expect(create).toBeDisabled();
    await fireEvent.press(screen.getByTestId('contacts-consent'));
    expect(create).toBeEnabled();

    lists([PENDING]);
    await fireEvent.press(create);
    expect(await screen.findByTestId('contacts-code')).toHaveTextContent('K7QM-2XRD');
    expect(inviteContact).toHaveBeenCalledWith('My brother', 'Mum', 'viewer', 'en');
    expect(screen.getByTestId('contacts-code').props.accessibilityLabel).toBe(t('contacts.code.a11y', { code: 'K 7 Q M - 2 X R D' }));

    await fireEvent.press(screen.getByTestId('contacts-code-done'));
    expect(await screen.findByText('My brother')).toBeOnTheScreen();
    expect(screen.queryByTestId('contacts-code')).not.toBeOnTheScreen();
    expect(screen.getByText(t('contacts.status.invited', { date: 'Dec 12' }))).toBeOnTheScreen();
  });

  test('at the limit, at the daily cap and on a failure it says which; none shows a code', async () => {
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    await fireEvent.changeText(screen.getByTestId('contacts-label'), 'A');
    await fireEvent.changeText(screen.getByTestId('contacts-shared-name'), 'B');
    await fireEvent.press(screen.getByTestId('contacts-consent'));
    jest.mocked(inviteContact).mockResolvedValue({ ok: false, kind: 'limit' });
    await fireEvent.press(screen.getByTestId('contacts-create-code'));
    expect(await screen.findByText(t('contacts.limit'))).toBeOnTheScreen();
    jest.mocked(inviteContact).mockResolvedValue({ ok: false, kind: 'daily' });
    await fireEvent.press(screen.getByTestId('contacts-create-code'));
    expect(await screen.findByText(t('contacts.daily'))).toBeOnTheScreen();
    expect(screen.queryByText(t('contacts.limit'))).not.toBeOnTheScreen();
    jest.mocked(inviteContact).mockResolvedValue({ ok: false, kind: 'network' });
    await fireEvent.press(screen.getByTestId('contacts-create-code'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
    expect(screen.queryByTestId('contacts-code')).not.toBeOnTheScreen();
  });

  // The two names are free text, so they are checked like every other.
  test('a warning sign typed in a name opens urgent care and creates nothing', async () => {
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    await fireEvent.changeText(screen.getByTestId('contacts-label'), 'worst headache of my life');
    await fireEvent.changeText(screen.getByTestId('contacts-shared-name'), 'Mum');
    await fireEvent.press(screen.getByTestId('contacts-consent'));
    await fireEvent.press(screen.getByTestId('contacts-create-code'));
    expect(showUrgentCare).toHaveBeenCalled();
    expect(inviteContact).not.toHaveBeenCalled();
  });

  test('Cancel closes the form and creates nothing', async () => {
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    await fireEvent.press(screen.getByRole('button', { name: t('common.cancel') }));
    expect(screen.getByTestId('contacts-invite')).toBeOnTheScreen();
    expect(inviteContact).not.toHaveBeenCalled();
  });
});

describe('the owner\'s list', () => {
  test('shows who can see, when each last looked, and a code not used yet', async () => {
    lists([ACTIVE, PENDING, { ...ACTIVE, id: 'c3', label: 'My partner', lastViewedAt: null }]);
    await render(<Contacts />);
    expect(await screen.findByText('My daughter')).toBeOnTheScreen();
    expect(screen.getByText(t('contacts.status.viewed', { date: 'Dec 9' }))).toBeOnTheScreen();
    expect(screen.getByText(t('contacts.status.never'))).toBeOnTheScreen();
    // The flows tell the two apart by id: looked, or not yet.
    expect(screen.getAllByTestId('contacts-viewed')).toHaveLength(1);
    expect(screen.getAllByTestId('contacts-not-viewed')).toHaveLength(1);
    expect(screen.getByText(t('contacts.status.invited', { date: 'Dec 12' }))).toBeOnTheScreen();
  });

  test('removing access asks first, then ends the grant by its id and reloads', async () => {
    lists([ACTIVE]);
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-end-active'));
    expect(screen.getByText(t('contacts.revoke.confirm', { name: 'My daughter' }))).toBeOnTheScreen();
    expect(endContact).not.toHaveBeenCalled();

    lists([]);
    await fireEvent.press(screen.getByTestId('contacts-end-confirm'));
    expect(await screen.findByText(t('contacts.mine.empty'))).toBeOnTheScreen();
    expect(endContact).toHaveBeenCalledWith('c1');
  });

  test('a failed removal says so and leaves the contact listed, still asking', async () => {
    lists([ACTIVE]);
    jest.mocked(endContact).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-end-active'));
    await fireEvent.press(screen.getByTestId('contacts-end-confirm'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
    expect(screen.getByText('My daughter')).toBeOnTheScreen();
    expect(screen.getByTestId('contacts-end-confirm')).toBeOnTheScreen();
  });

  test('an invitation is cancelled the same way', async () => {
    lists([PENDING]);
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-end-invited'));
    await fireEvent.press(screen.getByTestId('contacts-end-confirm'));
    await waitFor(() => {
      expect(endContact).toHaveBeenCalledWith('c2');
    });
  });

  test('offline, the screen says so and offers to try again; nothing is listed from memory', async () => {
    jest.mocked(fetchContacts).mockResolvedValue({ ok: false, kind: 'network' });
    await render(<Contacts />);
    expect(await screen.findByText(t('contacts.offline'))).toBeOnTheScreen();
    lists([ACTIVE]);
    await fireEvent.press(screen.getByRole('button', { name: t('common.retry') }));
    expect(await screen.findByText('My daughter')).toBeOnTheScreen();
    expect(screen.queryByText(t('contacts.offline'))).not.toBeOnTheScreen();
  });
});

describe('accepting a code', () => {
  async function openForm(): Promise<void> {
    await render(<Contacts />);
    await fireEvent.press(await screen.findByTestId('contacts-have-code'));
  }

  test('says what it means to read another person\'s data, and needs the code and the consent', async () => {
    await openForm();
    // The contact's text also says what writing means: accepting under it is the consent a writer needs.
    for (const key of ['contacts.accept.title', 'contacts.accept.body', 'contacts.accept.writing', 'contacts.accept.revoke', 'contacts.accept.logged'] as const) {
      expect(screen.getByText(t(key))).toBeOnTheScreen();
    }
    const accept = screen.getByTestId('contacts-accept');
    expect(accept).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('contacts-code-field'), 'k7qm-2x');
    await fireEvent.press(screen.getByTestId('contacts-accept-consent'));
    expect(accept).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('contacts-code-field'), 'k7qm-2xrd');
    expect(accept).toBeEnabled();
  });

  test('accepted: the record appears under "Shared with me" and opens by its grant\'s id', async () => {
    jest.mocked(acceptInvite).mockResolvedValue({ ok: true, value: 'accepted' });
    await openForm();
    await fireEvent.changeText(screen.getByTestId('contacts-code-field'), 'k7qm-2xrd');
    await fireEvent.press(screen.getByTestId('contacts-accept-consent'));
    lists([], [{ id: 'c9', sharedName: 'Mum', since: '2026-12-10T10:00:00Z' }]);
    await fireEvent.press(screen.getByTestId('contacts-accept'));
    expect(await screen.findByText(t('contacts.shared.open', { name: 'Mum' }))).toBeOnTheScreen();
    expect(acceptInvite).toHaveBeenCalledWith('k7qm-2xrd', 'en');

    await fireEvent.press(screen.getByTestId('contacts-shared-open'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/shared', params: { id: 'c9' } });
  });

  test.each([
    ['refused', 'contacts.accept.refused'],
    ['locked', 'contacts.accept.locked'],
  ] as const)('a %s code says why, on the field, and the form stays', async (outcome, key) => {
    jest.mocked(acceptInvite).mockResolvedValue({ ok: true, value: outcome });
    await openForm();
    await fireEvent.changeText(screen.getByTestId('contacts-code-field'), 'ZZZZZZZZ');
    await fireEvent.press(screen.getByTestId('contacts-accept-consent'));
    await fireEvent.press(screen.getByTestId('contacts-accept'));
    expect(await screen.findByText(t(key))).toBeOnTheScreen();
    expect(screen.getByTestId('contacts-accept')).toBeOnTheScreen();
  });

  test('no connection says so', async () => {
    jest.mocked(acceptInvite).mockResolvedValue({ ok: false, kind: 'network' });
    await openForm();
    await fireEvent.changeText(screen.getByTestId('contacts-code-field'), 'ZZZZZZZZ');
    await fireEvent.press(screen.getByTestId('contacts-accept-consent'));
    await fireEvent.press(screen.getByTestId('contacts-accept'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
  });
});

// What a contact can do belongs to the care record: someone who does not follow it is never asked.
describe('what a contact can do', () => {
  const withCareRecord = (): Promise<unknown> => render(<Contacts />, { wrapper: ({ children }) => <ConditionProvider pack={careRecord}>{children}</ConditionProvider> });

  test('without the care record there is no role to choose, in the list or in the invitation', async () => {
    lists([ACTIVE]);
    await render(<Contacts />);
    expect(await screen.findByText('My daughter')).toBeOnTheScreen();
    expect(screen.queryByTestId('contacts-role-open')).not.toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('contacts-invite'));
    expect(screen.queryByTestId('contacts-role-writer')).not.toBeOnTheScreen();
  });

  test('an invitation carries the role chosen, a viewer unless said', async () => {
    jest.mocked(inviteContact).mockResolvedValue({ ok: true, value: { id: 'c2', code: 'K7QM2XRD', expiresAt: '2026-12-12T12:00:00Z' } });
    await withCareRecord();
    await fireEvent.press(await screen.findByTestId('contacts-invite'));
    expect(screen.getByTestId('contacts-role-viewer')).toBeChecked();
    await fireEvent.changeText(screen.getByTestId('contacts-label'), 'My brother');
    await fireEvent.changeText(screen.getByTestId('contacts-shared-name'), 'Mum');
    await fireEvent.press(screen.getByTestId('contacts-role-writer'));
    // Choosing to let someone write is said in the consent itself.
    expect(screen.getByText(t('contacts.role.about'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('contacts-consent'));
    await fireEvent.press(screen.getByTestId('contacts-create-code'));
    await screen.findByTestId('contacts-code');
    expect(inviteContact).toHaveBeenCalledWith('My brother', 'Mum', 'writer', 'en');
  });

  test('a row says what the contact can do; changing it needs the consent again and reloads the list', async () => {
    lists([ACTIVE]);
    await withCareRecord();
    expect(await screen.findByText(t('contacts.status.active'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('contacts-role-open'));
    expect(screen.getByTestId('contacts-role-viewer')).toBeChecked();
    const save = screen.getByTestId('contacts-role-save');
    expect(save).toBeDisabled();
    await fireEvent.press(screen.getByTestId('contacts-role-writer'));
    expect(screen.getByText(t('contacts.role.about'))).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('contacts-role-consent'));
    expect(save).toBeEnabled();

    lists([{ ...ACTIVE, role: 'writer' }]);
    await fireEvent.press(save);
    expect(await screen.findByText(t('contacts.status.writer'))).toBeOnTheScreen();
    expect(setContactRole).toHaveBeenCalledWith('c1', 'writer', 'en');
    expect(screen.queryByTestId('contacts-role-save')).not.toBeOnTheScreen();
  });

  test('ticking the consent and then changing the choice asks for it again', async () => {
    lists([ACTIVE]);
    await withCareRecord();
    await fireEvent.press(await screen.findByTestId('contacts-role-open'));
    await fireEvent.press(screen.getByTestId('contacts-role-consent'));
    await fireEvent.press(screen.getByTestId('contacts-role-writer'));
    expect(screen.getByTestId('contacts-role-save')).toBeDisabled();
  });

  test('a grant made under an earlier text says so, and reviewing it confirms the new text as it is', async () => {
    lists([{ ...ACTIVE, current: false, covers: { moments: true, daily: false } }]);
    await withCareRecord();
    expect(await screen.findByText(t('contacts.role.outdated'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('contacts.role.review') })).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('contacts-role-open'));
    for (const key of ['contacts.consent.sees.moments', 'contacts.consent.sees.sheet', 'contacts.consent.sees.care_medications'] as const) {
      expect(screen.getByText(`• ${t(key)}`)).toBeOnTheScreen();
    }
    await fireEvent.press(screen.getByTestId('contacts-role-consent'));
    await fireEvent.press(screen.getByTestId('contacts-role-save'));
    await waitFor(() => {
      expect(setContactRole).toHaveBeenCalledWith('c1', 'viewer', 'en');
    });
  });

  test('a failed save says so and keeps the choice open', async () => {
    lists([ACTIVE]);
    jest.mocked(setContactRole).mockResolvedValue({ ok: false, kind: 'network' });
    await withCareRecord();
    await fireEvent.press(await screen.findByTestId('contacts-role-open'));
    await fireEvent.press(screen.getByTestId('contacts-role-writer'));
    await fireEvent.press(screen.getByTestId('contacts-role-consent'));
    await fireEvent.press(screen.getByTestId('contacts-role-save'));
    expect(await screen.findByText(t('contacts.error'))).toBeOnTheScreen();
    expect(screen.getByTestId('contacts-role-save')).toBeOnTheScreen();
  });
});

// The care record's list shares its dose text; the line about what is never shared is about the migraine cabinet's.
test.each(['en', 'es', 'pt'] as const)('%s: the dose a contact never sees is named as the cabinet\'s, and the care record\'s list says its dose is shared', (locale) => {
  const { translate } = jest.requireActual<typeof import('../i18n')>('../i18n');
  expect(translate(locale, 'contacts.consent.never')).toContain(translate(locale, 'cabinet.title').toLowerCase());
  expect(translate(locale, 'contacts.consent.sees.care_medications')).toMatch(/dose|dosis/);
});
