# Site diagnostics

A routine health check for midamericawatershed.org. GitHub runs it on its own servers:

- every morning at about 6:23 AM Central
- after every upload to this repository
- any time you open **Actions → Site diagnostics → Run workflow**

## Where to see results

- **Every run:** Actions tab → *Site diagnostics* → click the latest run. The report is on that page.
- **When something breaks:** an Issue titled **"Site diagnostics found a problem"** opens and GitHub emails you. It closes by itself once everything passes again.

## What it checks

| Area | Checks |
|---|---|
| Live website | Every page loads; the live site matches the newest upload; public pages run without errors; course pages send logged-out visitors to login |
| Course slides | All 1,512 slide images load; module slide ranges have no gaps or overlaps |
| Payments | All Stripe checkout links open; the payment webhook is running and rejects fake requests |
| Database & privacy | Login service is up; logged-out visitors cannot see any student records |
| Site code | No broken links; module counts match across slides, quizzes and exams; every quiz answer key is valid; final exams complete with answers kept on the server |
| Student walkthrough | Course pages run without errors; students resume where they left off and progress saves; locked modules stay locked; slides and the Next button fit the screen at 100-200% zoom, tablets, phones and full screen; quizzes fail below 80% and pass at 80%; exam rules (all quizzes first, server grading, 48-hour wait, 3 attempts); CMGI needs Certs 1-3; certificates only after passing |

## Safety

It only reads from the live site. The student walkthrough uses a fake test login and a fake database, so real students, enrollments, payments, saved progress and results are never touched.

## Note

GitHub pauses scheduled checks in a repository that has had no uploads for 60 days. If that happens, GitHub emails you; open the Actions tab and press **Enable workflow**.
