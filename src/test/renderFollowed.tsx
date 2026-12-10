// Testing Library with migraine followed, for suites that render a screen or a hook below `ConditionProvider`. A test that
// follows something else wraps its own `<ConditionProvider pack={…}>`, which wins as the nearer one.
import { render as rtlRender, renderHook as rtlRenderHook } from '@testing-library/react-native';
import type { RenderHookOptions, RenderOptions } from '@testing-library/react-native';
import type { ComponentType, ReactElement, ReactNode } from 'react';

import { ConditionProvider } from '../condition/ConditionProvider';
import { migraine } from './conditionFixture';

export * from '@testing-library/react-native';

type Wrapper = ComponentType<{ children: ReactNode }>;

function following(Inner: Wrapper | undefined): Wrapper {
  return function Followed({ children }: { children: ReactNode }): React.JSX.Element {
    return <ConditionProvider pack={migraine}>{Inner === undefined ? children : <Inner>{children}</Inner>}</ConditionProvider>;
  };
}

export function render(ui: ReactElement, options: RenderOptions = {}): ReturnType<typeof rtlRender> {
  return rtlRender(ui, { ...options, wrapper: following(options.wrapper as Wrapper | undefined) });
}

export function renderHook<Result, Props>(hook: (props: Props) => Result, options: RenderHookOptions<Props> = {}): ReturnType<typeof rtlRenderHook<Result, Props>> {
  return rtlRenderHook(hook, { ...options, wrapper: following(options.wrapper as Wrapper | undefined) });
}
