# Placement Management System (Firebase Version)

Same features as the MongoDB/Express version, but uses **Firebase** instead of a
separate backend:
- **Firebase Authentication** — handles login/register (Email/Password)
- **Firestore** — stores students, drives, and applications
- React talks directly to Firebase — no separate Node/Express server needed.

Your Firebase project is already created and configured
(`placement-management-sys-595bc`), and the config is already wired into
`src/firebase/config.js` — you don't need to touch it.

## How to Run

```bash
cd placement-firebase
npm install
npm run dev
```
Open `http://localhost:3000`.

## Try It Out
1. Register an **Admin** account (select "Admin / TPO" as role).
2. Log in as admin → create a placement drive (set eligible branches, min CGPA, deadline).
3. Register a **Student** account with matching branch/CGPA.
4. Log in as student → the drive shows "Eligible: Yes" → click Apply.
5. Back in admin → "View Applicants" on that drive → change status to Shortlisted/Selected.
6. Stats panel on admin dashboard updates automatically.

## Data Structure (Firestore Collections)
- **users/{uid}** — name, email, role (student/admin), branch, cgpa, backlogs, rollNumber, phone
- **drives/{driveId}** — companyName, jobRole, package, eligibleBranches[], minCgpa, maxBacklogs, driveDate, applicationDeadline, status, createdBy
- **applications/{appId}** — studentId, driveId, companyName, jobRole, status, appliedAt

## IMPORTANT: Security Rules
Your Firestore is currently in **"test mode"** — this means ANYONE with your
project reference can read/write your data, and it **auto-expires in 30 days**,
after which nothing will work.

Before your final submission/demo, replace the rules:
1. Firebase Console → **Firestore Database → Rules** tab
2. Delete the existing test-mode rules
3. Paste the contents of `firestore.rules` (included in this folder)
4. Click **Publish**

This restricts data properly: students can only see their own applications,
only admins can create drives or update statuses, etc. — and it won't expire.

## How the Core Logic Works
- **Eligibility check** (`StudentDashboard.jsx`): compares the logged-in
  student's branch/CGPA/backlogs (from their Firestore profile) against each
  drive's requirements to decide whether "Apply" is enabled.
- **Role-based access**: `ProtectedRoute.jsx` blocks non-admins from reaching
  `/admin`; the Firestore rules additionally enforce this on the server side.
- **Application flow**: `applied → shortlisted → interview → selected/rejected`,
  updated by admin from the applicants table.

## Extending Further (for extra marks)
- Real-time updates: swap `getDocs` for `onSnapshot` so admin/student screens
  update live without refreshing
- Firebase Storage for resume PDF uploads
- Cloud Functions to send email notifications when a drive is posted
- Charts (recharts) for branch-wise placement % on the admin dashboard

## Common Issues
- **"Missing or insufficient permissions"** → you haven't published the
  security rules yet (still in test mode is fine while testing, but check
  rules are valid if you did publish them)
- **Blank dashboard after login** → check the browser console; usually means
  the Firestore user profile doc wasn't created (try registering fresh)
- **"auth/email-already-in-use"** → that email is already registered, use
  a different one or log in instead
