# Rework plan: bright UI, correct behaviour

Goal: a calm, bright user-admin tool in which every visible action works for the role that sees it.
Constraints: same API contract and DB schema unless a fix requires a change; no new runtime dependencies.

## 1. UI

Principles (from the apple-design skill): respond on press; restraint; hierarchy through weight, spacing and
colour rather than boxes; every screen answers "where am I, what can I do, how do I leave"; confirm only what
is destructive, otherwise offer undo.

### Tokens (`frontend/src/theme.js`, the only place colours live)

| Token | Value | Use |
| --- | --- | --- |
| background | `#F5F9FF` | page |
| paper | `#FFFFFF` | cards, dialogs, inputs |
| text / secondary | `#111827` / `#4B5563` | at least 4.5:1 on page and paper |
| primary | `#0B63E5` | main action, links, selection |
| divider | `#E3EAF4` | hairlines |
| status and role tints | pale tint + dark text of the same hue | chips; text always present, never colour alone |
| radius | 10 controls, 16 surfaces | |

Light only: no `darkTheme` is supplied, so the OS dark setting has no effect.
Type: system font. 28px titles at `-0.02em`, body at 0, small table headers slightly positive. Sizes in rem.

### Shell
- App bar: translucent white over scrolling content, always visible, dark text; shows page title and the
  signed-in person's name.
- Sidebar: sits on the page background; selected item is a blue tint. Drawer on phones (react-admin default).

### Screens

| Screen | Content | Loading | Empty | Error |
| --- | --- | --- | --- | --- |
| Login | brand, email, password, one button | button disabled, "Signing in…" | - | inline alert with the server's reason; session-expired notice |
| List | search, filters, status/role chips, export, bulk upload, create | skeleton rows | "No results found" with filters still reachable | the server's message in the card with "Try again"; rows already shown stay |
| Create / Edit | one column, max 640px | save button spinner | - | per-field server errors, input kept |
| Show | name, chips, details, edit | skeleton/progress | - | toast and return to list |
| Bulk upload | MUI Dialog, native file input, results | progress bar, dialog cannot be dismissed | - | wrapped, scrollable per-row errors |

- Below 900px the table becomes a two-line list; above, a table too wide for its card scrolls inside it.
  Below 600px the dialog is full screen. No horizontal page scroll at any width.
- Edit saves pessimistically, so a rejected save leaves the user's input in the form. It sends changed fields only,
  so a form left open does not undo somebody else's change. Delete is undoable everywhere.
- Leaving the page during an upload does not lose its outcome: it arrives as a notification.
- Corporate admin sees the person's identity read-only and one input: job role.

### Motion
- Press: buttons scale to .97 in 100ms. Dialogs and menus use short MUI fades. Nothing loops or decorates.
- `prefers-reduced-motion`: only colour and opacity transitions remain.
- `prefers-reduced-transparency` / `prefers-contrast: more`: the app bar becomes solid with a defined border.

### Accessibility
- Dialog has a title, focus trap, Escape and focus return. File input is native and labelled.
- Visible focus ring everywhere. Names in the table are real links, so rows are reachable by keyboard.

## 2. Frontend structure

- `theme.js` theme; `index.css` page reset and motion/focus rules.
- `api/apiService.js` one `request()` used by every call, throwing react-admin's `HttpError` with `status`,
  a readable message, and field errors when the server sends them.
- `dataProvider.js` passes errors through untouched; export and upload are provider methods, so an expired
  session is handled the same way everywhere.
- `authProvider.js` 401 signs out and shows the server's reason, 403 does not. Permissions are one table.
- `users/index.js` screens; `users/BulkUploadButton.js` the dialog.

## 3. Backend

- Current user is loaded from the DB per request: deleted, inactive or role-changed accounts get 401. The token
  carries a keyed fingerprint of the password hash, so a password change ends that person's sessions too.
- Roles are matched exactly; the hierarchy helper let unknown role names through and is removed.
- List and export share one query builder: sort allow-list, escaped search wildcards, stable tie-break.
- `/export-csv` is declared before `/{user_id}`.
- Update applies the fields that were sent, so `role: null` clears it; corporate admin may send `role` only.
- An admin cannot delete, deactivate or demote their own account (it would now lock them out at once).
  Removing access locks the admin rows first, so two admins cannot remove each other at the same moment.
- Unexpected errors are logged and answered with a readable 500 that carries CORS headers.
- CSV import validates with the same schema as the API; a failing row is reported by line and does
  not stop the others. At most 500 rows, as each takes a slow password hash. Export neutralises spreadsheet
  formulas; the download starts with a byte order mark so that Excel reads it as UTF-8.
- Timestamps are sent as UTC (`Z`).
- `SECRET_KEY` has no published default: when unset, a random key is generated once, atomically,
  into a git-ignored file. A blank or unreadable file stops the server with instructions.

## 4. Acceptance criteria

- [x] Create sends a POST, lands on the new user, and never shows the password.
- [x] Export downloads a CSV honouring filters and sort; `=1+1` names are neutralised.
- [x] Searching `chen@` finds Chen.
- [x] Corporate admin can change and clear a job role, gets 403 for anything else, and sees no delete.
- [x] After an upload the list shows the new rows without a reload; long errors wrap.
- [x] A 422 reads as a sentence; no `[object Object]`.
- [x] A revoked session returns to login; a 403 does not.
- [x] No horizontal page scroll at 400px on any screen.
- [x] Backend and frontend tests pass; production build has no warnings.
