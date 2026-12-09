import { act, renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";

import { failing } from "@/features/nutrition/test-utils";
import { DbContext } from "@/lib/db/context";
import { migrate } from "@/lib/db/migrate";
import { serialized } from "@/lib/db/serial";
import { createTestDb } from "@/lib/db/test-db";
import type { Db } from "@/lib/db/types";

import type { MoveId } from "./moves/types";
import {
  DEFAULT_SETTINGS,
  FormCheckProvider,
  useFormCheck,
  type SetResult,
} from "./store";

async function setup(wrap: (db: Db) => Db = (db) => db) {
  const db = await createTestDb();
  await migrate(db);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <DbContext value={serialized(wrap(db))}>
      <FormCheckProvider>{children}</FormCheckProvider>
    </DbContext>
  );
  const hook = await renderHook(() => useFormCheck(), { wrapper });
  return { db, hook };
}

const result = (
  id: string,
  endedAt: number,
  move: MoveId = "bicep-curl",
  reps = 10,
): SetResult => ({
  id,
  move,
  goal: { type: "reps", reps: 10 },
  reps,
  records: [],
  endedAt,
});

describe("form check store", () => {
  it("starts with defaults", async () => {
    const { hook } = await setup();
    expect(hook.result.current.settings).toEqual(DEFAULT_SETTINGS);
    expect(hook.result.current.results).toEqual([]);
  });

  it("saveResult keeps newest first and caps at 200", async () => {
    const { hook } = await setup();
    for (let i = 0; i < 202; i++)
      await act(() => hook.result.current.saveResult(result(`r${i}`, i)));
    const { results } = hook.result.current;
    expect(results).toHaveLength(200);
    expect(results[0].id).toBe("r201");
    expect(results[199].id).toBe("r2");
    await act(() =>
      hook.result.current.saveResult({ ...result("r150", 150), reps: 3 }),
    );
    expect(hook.result.current.results).toHaveLength(200);
    expect(hook.result.current.results.find((r) => r.id === "r150")?.reps).toBe(
      3,
    );
  });

  it("fixReps records fixedFrom once", async () => {
    const { hook } = await setup();
    await act(() =>
      hook.result.current.saveResult(result("a", 1, "bicep-curl", 8)),
    );
    await act(() => hook.result.current.fixReps("a", 9));
    await act(() => hook.result.current.fixReps("a", 10));
    expect(hook.result.current.results[0]).toMatchObject({
      reps: 10,
      fixedFrom: 8,
    });
  });

  it("recent returns one per move", async () => {
    const { hook } = await setup();
    await act(() =>
      hook.result.current.saveResult(result("a", 1, "bicep-curl")),
    );
    await act(() =>
      hook.result.current.saveResult(result("b", 2, "bodyweight-squat")),
    );
    await act(() =>
      hook.result.current.saveResult(result("c", 3, "bicep-curl")),
    );
    expect(hook.result.current.recent(5).map((r) => r.id)).toEqual(["c", "b"]);
    expect(hook.result.current.recent(1).map((r) => r.id)).toEqual(["c"]);
    expect(hook.result.current.lastFor("bicep-curl")?.id).toBe("c");
    expect(hook.result.current.lastFor("lateral-raise")).toBeUndefined();
  });

  it("keeps what was saved when it loads again", async () => {
    const { db, hook } = await setup();
    await act(() => hook.result.current.saveResult(result("a", 1)));
    await act(() =>
      hook.result.current.saveSettings({ ...DEFAULT_SETTINGS, voice: "off" }),
    );
    const again = await renderHook(() => useFormCheck(), {
      wrapper: ({ children }) => (
        <DbContext value={serialized(db)}>
          <FormCheckProvider>{children}</FormCheckProvider>
        </DbContext>
      ),
    });
    expect(again.result.current.results.map((r) => r.id)).toEqual(["a"]);
    expect(again.result.current.settings.voice).toBe("off");
  });

  it("a failed write rejects and leaves state unchanged", async () => {
    const bad = await setup((db) => failing(db, "writes"));
    await expect(
      bad.hook.result.current.saveResult(result("b", 2)),
    ).rejects.toThrow();
    await expect(
      bad.hook.result.current.saveSettings({
        ...DEFAULT_SETTINGS,
        voice: "off",
      }),
    ).rejects.toThrow();
    expect(bad.hook.result.current.results).toEqual([]);
    expect(bad.hook.result.current.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("a failed read starts from defaults and refuses to save", async () => {
    const { hook } = await setup((db) => failing(db, "reads"));
    expect(hook.result.current.settings).toEqual(DEFAULT_SETTINGS);
    expect(hook.result.current.results).toEqual([]);
    await expect(
      hook.result.current.saveResult(result("a", 1)),
    ).rejects.toThrow();
    await expect(
      hook.result.current.saveSettings(DEFAULT_SETTINGS),
    ).rejects.toThrow();
    await expect(hook.result.current.fixReps("a", 1)).rejects.toThrow();
  });

  it("two saves fired together both land", async () => {
    const { hook } = await setup();
    await act(async () => {
      await Promise.all([
        hook.result.current.saveResult(result("a", 1)),
        hook.result.current.saveResult(result("b", 2)),
      ]);
    });
    expect(hook.result.current.results.map((r) => r.id)).toEqual(["b", "a"]);
    await act(async () => {
      await Promise.all([
        hook.result.current.saveResult(result("c", 3, "bicep-curl", 5)),
        hook.result.current.fixReps("b", 7),
      ]);
    });
    expect(hook.result.current.results.map((r) => r.id)).toEqual([
      "c",
      "b",
      "a",
    ]);
    expect(hook.result.current.results[1]).toMatchObject({
      reps: 7,
      fixedFrom: 10,
    });
  });

  it("a failed save doesn't block the next one", async () => {
    let failNext = false;
    const { hook } = await setup((db) => ({
      ...db,
      runAsync: (sql, ...params) => {
        if (failNext) {
          failNext = false;
          return Promise.reject(new Error("disk I/O error"));
        }
        return db.runAsync(sql, ...params);
      },
    }));
    failNext = true;
    await act(async () => {
      const first = hook.result.current.saveResult(result("a", 1));
      const second = hook.result.current.saveResult(result("b", 2));
      await expect(first).rejects.toThrow();
      await second;
    });
    expect(hook.result.current.results.map((r) => r.id)).toEqual(["b"]);
  });

  it("pending lives in memory only", async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.setPending(result("p", 5)));
    expect(hook.result.current.pending?.id).toBe("p");
    expect(hook.result.current.results).toEqual([]);
  });
});
