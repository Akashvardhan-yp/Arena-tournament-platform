# Firebase Storage setup for Arena League

The repository includes restrictive `storage.rules` for admin media, user profile photos, and private payment-proof files. CI cannot enable the Firebase Storage API automatically.

1. Sign in as a Firebase/Google Cloud project Owner.
2. Open the Firebase Storage API page for project `arena-tournament-ece06`:
   https://console.cloud.google.com/apis/library/firebasestorage.googleapis.com?project=arena-tournament-ece06
3. Select **Enable**.
4. Open Firebase Console → Build → Storage and initialize the default bucket if prompted. Keep the existing configured bucket region; do not create a second bucket.
5. In GitHub repository Settings → Secrets and variables → Actions, add the repository Actions variable `DEPLOY_STORAGE_RULES` with value `true`.
6. Re-run the latest workflow. Storage rules deploy separately from website and Firestore deployment.

If Storage deployment still reports permission denied, grant the GitHub Actions service account the Firebase Storage Admin role and Service Usage Viewer role. Do not grant broad Owner permissions just to make the workflow pass.

Until this is completed, Firebase Storage uploads remain unavailable. The default Storage rules deny access; do not weaken them to public writes.
