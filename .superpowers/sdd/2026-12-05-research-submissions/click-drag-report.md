# click-drag report
STATUS: DONE. Commit f91dce9 on fix/click-after-drag.
Change: new useClickGuard in frontend/src/timeline/ui/wheel.ts (armed on release, stays active through the next click's dispatch, disarmed by next pointerdown or 1 s). Used by useDragPan, usePinchZoom and usePanZoom (panZoom.ts) replacing the three 250 ms windows. All dragged()/pinched() callers unchanged.
Tests: 5 new in interaction.test.ts (400 ms late click ignored, tap works, fresh tap after drag not swallowed, 1 s expiry, exactly one click); PropheciesView test no longer mocks Date.now.
Checks: typecheck ok, vitest 969 pass, build ok, Playwright main/regions/prophecies both projects 41 passed, 17 skipped.
Concern: dragged() now also suppresses hover until the click/pointerdown/1 s (was 250 ms).
