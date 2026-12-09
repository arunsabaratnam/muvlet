import { act, renderHook } from '@testing-library/react-native';

import { useBusy } from '@/lib/use-busy';

test('a second tap while the first is still saving does nothing', async () => {
  const { result } = await renderHook(() => useBusy());
  let calls = 0;
  let finish = () => {};
  const save = () =>
    new Promise<void>((resolve) => {
      calls++;
      finish = resolve;
    });
  await act(async () => {
    void result.current.run(save);
    void result.current.run(save);
  });
  expect(calls).toBe(1);
  expect(result.current.busy).toBe(true);
  await act(async () => finish());
  expect(result.current.busy).toBe(false);
  await act(async () => {
    void result.current.run(save);
  });
  expect(calls).toBe(2);
});
