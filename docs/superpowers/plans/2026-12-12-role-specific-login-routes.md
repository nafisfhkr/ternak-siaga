# Role-Specific Login Routes Implementation Plan

**Goal:** Make the peternak portal the default login entry and give coordinators a direct, separate login URL.

**Architecture:** Keep the existing role-specific authentication endpoints and session stores. `/peternak` remains the peternak login/portal, `/login/koordinator` owns the staff login form, and `/login` redirects to `/peternak` as a compatibility alias.

**Tech Stack:** Next.js App Router, React, TypeScript, existing API client and session helpers.

## Global Constraints

- Do not add public coordinator signup or a combined role-detecting login endpoint.
- Keep backend authentication endpoints, DTOs, roles, and JWT scopes unchanged.
- Public entry links to `/peternak`; staff-only pages link unauthenticated users to `/login/koordinator`.
- Preserve unrelated working-tree changes and do not commit or push.
- Do not run tests unless requested; inspect the final diff and whitespace only.

---

### Task 1: Separate coordinator login route

**Files:**
- Create: `frontend/src/app/login/koordinator/page.tsx`
- Modify: `frontend/src/app/login/page.tsx`

**Interfaces:**
- Coordinator page keeps `loginStaff`, `saveStaffSession`, and the current coordinator-only role check.
- `/login` redirects to `/peternak`.

- [x] Move the coordinator-only form into `/login/koordinator` and remove the role chooser.
- [x] Point its peternak link to `/peternak`.
- [x] Replace `/login` with a server redirect to `/peternak`.

### Task 2: Update app entry and protected-page links

**Files:**
- Modify: `frontend/src/app/page.tsx`
- Modify: `frontend/src/app/dashboard/page.tsx`
- Modify: `frontend/src/app/inventaris/page.tsx`
- Modify: `frontend/src/app/verifikasi/page.tsx`
- Modify: `frontend/src/app/rencana/page.tsx`

**Interfaces:**
- The landing CTA for unauthenticated users points to `/peternak`.
- Staff-only login prompts point to `/login/koordinator`.

- [x] Update the landing entry path and copy to remove role-selection language.
- [x] Update every unauthenticated staff prompt to the coordinator URL.

### Task 3: Review route consistency

**Files:**
- Review: all changed frontend files.

- [x] Confirm no public role chooser remains in the login path.
- [x] Confirm role-specific API calls and redirects remain separate.
- [x] Run `git diff --check`; do not run tests in this task.
