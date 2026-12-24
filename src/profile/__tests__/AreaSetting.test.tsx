import { fireEvent, render, screen } from '@testing-library/react-native';

import { translate } from '../../i18n';
import type { MessageKey } from '../../i18n';
import { captureCoarseLocation } from '../../onboarding/coarseLocation';
import { AreaSetting } from '../AreaSetting';
import { updateProfile } from '../profileRepository';

jest.mock('../../onboarding/coarseLocation', () => ({ captureCoarseLocation: jest.fn() }));
jest.mock('../profileRepository', () => ({ updateProfile: jest.fn() }));

const t = (key: MessageKey): string => translate('en', key);
const capture = jest.mocked(captureCoarseLocation);
const update = jest.mocked(updateProfile);
const saved = { ok: true, value: {} } as Awaited<ReturnType<typeof updateProfile>>;

beforeEach(() => {
  jest.clearAllMocks();
  update.mockResolvedValue(saved);
});

test('"Use my area now" reads the rounded area and saves only that', async () => {
  capture.mockResolvedValue({ lat: 4.7, lon: -74.1 });
  await render(<AreaSetting />);
  await fireEvent.press(screen.getByTestId('profile-area-use'));
  expect(await screen.findByText(t('profile.area.saved'))).toBeOnTheScreen();
  expect(update).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenCalledWith({ coarseLocation: { lat: 4.7, lon: -74.1 } });
});

test('with no permission or no fix nothing is written, so an area saved before stays', async () => {
  capture.mockResolvedValue(null);
  await render(<AreaSetting />);
  await fireEvent.press(screen.getByTestId('profile-area-use'));
  expect(await screen.findByText(t('profile.area.unread'))).toBeOnTheScreen();
  expect(update).not.toHaveBeenCalled();
});

test('"Erase my area" writes none, without asking for the location', async () => {
  await render(<AreaSetting />);
  await fireEvent.press(screen.getByTestId('profile-area-erase'));
  expect(await screen.findByText(t('profile.area.erased'))).toBeOnTheScreen();
  expect(update).toHaveBeenCalledWith({ coarseLocation: null });
  expect(capture).not.toHaveBeenCalled();
});

test('a failed save says so and claims nothing', async () => {
  capture.mockResolvedValue({ lat: 4.7, lon: -74.1 });
  update.mockResolvedValue({ ok: false, kind: 'network' });
  await render(<AreaSetting />);
  await fireEvent.press(screen.getByTestId('profile-area-use'));
  expect(await screen.findByText(t('profile.area.failed'))).toBeOnTheScreen();
  expect(screen.queryByText(t('profile.area.saved'))).not.toBeOnTheScreen();
});
