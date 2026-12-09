# click-drag report
STATUS: DONE. Commit f91dce9 on fix/click-after-drag.
Change: new useClickGuard in frontend/src/timeline/ui/wheel.ts (armed on release, stays active through the next click's dispatch, disarmed by next pointerdown or 1 s). Used by useDragPan, usePinchZoom and usePanZoom (panZoom.ts) replacing the three 250 ms windows. All dragged()/pinched() callers unchanged.
Tests: 5 new in interaction.test.ts (400 ms late click ignored, tap works, fresh tap after drag not swallowed, 1 s expiry, exactly one click); PropheciesView test no longer mocks Date.now.
Checks: typecheck ok, vitest 969 pass, build ok, Playwright main/regions/prophecies both projects 41 passed, 17 skipped.
Concern: dragged() now also suppresses hover until the click/pointerdown/1 s (was 250 ms).

## Fix round 1
Commit 81d2360. I1: guard armed with the chart element; consumed only by a pointer click (detail>0) whose target is the chart or its ancestor; keyboard/other clicks get a per-dispatch verdict and never consume it; not armed on pointercancel, touch release or pinch. I2: new dragging() (in-progress only) on useDragPan/usePanZoom/useWindowGesture used by MainChart hover/chapter hover/year-line and SpiralChart hover. Tests: fixed first-click-consumes test; added keyboard, elsewhere-click, cancel/touch, hover recovery, armed-unmount tests. Checks: typecheck ok, vitest 974 pass, build ok, Playwright 41 passed/17 skipped.

## Fix round 2
Touch releases now arm the guard (a short touch drag still fires a click in Chromium); only pointercancel does not. The guard stores the released pointer's id and type and, when the click is a PointerEvent with a pointerId, requires them to match; otherwise falls back to the containment check. New Playwright regression (mobile project, timeline-genealogy.spec.ts): a 4 px touch drag on a name does not select it (verified red without the fix). Unit tests: touch drag click dropped, pointer-id/type mismatch passes. Checks: typecheck ok, vitest 976 pass, build ok, Playwright main/regions/prophecies/genealogy 48 passed, 20 skipped.

## Fix round 3
Pointer id 0 is now a real id: every PointerEvent click is compared on id and type; plain MouseEvent clicks keep the containment fallback. Unit test: mouse click id 0 after a touch release id 1 is not matched. Checks: typecheck ok, vitest 977 pass, build ok, Playwright 48 passed/20 skipped.
