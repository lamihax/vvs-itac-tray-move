# vvs-itac-tray-move

Local Ext JS Modern package implementing the carrier move workflow used by app `ItacTrayMove`.

## Purpose

This package provides the UI and orchestration for moving serial numbers from one carrier to another with iTAC IMSAPI validation:

- Validate station, source carrier, destination carrier
- Check lock state of serials (source and optionally destination)
- Optionally empty destination carrier (with user confirmation)
- Remove serials from source carrier and assign to destination carrier

## Package Details

- Path: `packages/local/vvs-itac-tray-move`
- Namespace: `Vvs.itac.tray.move`
- Toolkit: `modern`
- Main view: `src/view/Main.js`

## Main Classes

- View: `src/view/Main.js`
- ViewController: `src/view/MainController.js`
- ViewModel: `src/view/MainModel.js`
- Styles: `src/view/Main.scss`

## UI Overview

Main form uses `xtype: 'fieldpanel'` with:

1. `stationNumber`
2. `oldTrayNumber` (source carrier)
3. `newTrayNumber` (destination carrier)
4. `Move` button
5. Progress component (`xtype: 'progress'`) with dynamic text and percentage

## Focus and Enter Behavior

- On first render, focus goes to the first empty field in order:
1. `stationNumber`
2. `oldTrayNumber`
3. `newTrayNumber`
- Enter on station -> focus old carrier field
- Enter on old carrier -> focus new carrier field
- Enter on new carrier -> trigger move if form is valid
- After success/error dialog close:
1. old/new carrier fields are cleared
2. focus returns to old carrier field
3. station remains unchanged
- Enter carryover after closing dialogs is suppressed so focus does not jump to next field accidentally.

## Move Flow

1. Validate required fields and that source/destination differ.
2. Load old carrier via `EquGetCarrierAssignedApi`.
3. Validate old carrier exists and has assigned serials.
4. Check lock state for old carrier serials via `TrGetSerialNumberInfoApi` (max 5 parallel requests).
5. Load new carrier via `EquGetCarrierAssignedApi`.
6. If new carrier has serials:
   - ask user if destination should be emptied
   - if yes, check destination lock states (max 5 parallel)
   - block if any locked serial exists
   - empty destination via `EquRemoveSerialNumberFromCarrierApi`
7. Move serials:
   - remove from source (`EquRemoveSerialNumberFromCarrierApi`)
   - assign to destination (`EquAssignSerialNumberToCarrierApi`)
8. Show success message and reset old/new fields.

## IMSAPI Notes

- Important special case: `equGetCarrierAssigned` return code `1` is a warning meaning "carrier empty".
- This is treated as:
1. old carrier -> validation failure (cannot move from empty)
2. new carrier -> valid empty destination
- Error handling uses Base/BaseWithSession helpers where applicable:
1. `hasError()`
2. `hasWarning()`
3. `hasCode(1)`
4. `throwErrorWithMessage()`
5. `throwErrorWithMessages(resultRows)`

## Progress Behavior

ViewModel fields:

- `progressValue` in range `0..1`
- `progressText` for current phase
- `progressLabel` formula combines text + percent

Controller updates progress across:

1. validation/load phases
2. per-serial lock check progress (`done/total`)
3. optional destination empty
4. remove + assign steps
5. completed/failed/cancelled

## Error Dialog Styling

Errors are displayed via:

- `Vvs.itac.imsapi.utils.Msg.createErrorDialog(...)`

Scoped style class:

- `vvs-itac-tray-move-error-dialog`

Important styling rule:

- Avoid generic selectors like `.x-body-el .x-component` inside dialog scope.
- Use panel-specific selectors only (for example `.x-body-wrap-el > .x-body-el`) to avoid affecting nested button internals (`.x-button .x-body-el`).

## Dependencies

Primary runtime dependency:

- `packages/local/vvs-itac-imsapi`

Used IMSAPI models:

- `EquGetCarrierAssignedApi`
- `TrGetSerialNumberInfoApi`
- `EquRemoveSerialNumberFromCarrierApi`
- `EquAssignSerialNumberToCarrierApi`

## What To Update When Changing This Package

Update this README when you change:

1. field structure, focus order, or Enter-key behavior
2. move validation/business rules
3. API call sequence or error handling conventions
4. progress step mapping
5. dialog/scss selector strategy

## Troubleshooting Quick Notes

- If destination empty check behaves as error: verify handling for return code `1`.
- If dialog OK button looks broken: inspect for accidental `.x-body-el` styling leakage into button internals.
- If Enter on error close jumps focus: check `suppressOldCarrierActionUntil` logic in `MainController`.
