# GitHub Actions Firebase deployment permissions

The latest deployment run successfully compiled and uploaded `firestore.rules`, but the service account received HTTP 403 when deploying Firestore indexes. It also cannot enable the Firebase Storage API automatically.

To allow the optional deployment steps, a project Owner should grant the GitHub Actions service account only the needed roles:

- `roles/datastore.indexAdmin` to deploy Firestore composite indexes.
- `roles/firebasestorage.admin` to deploy Firebase Storage rules after the Storage API and default bucket are enabled.
- `roles/serviceusage.serviceUsageViewer` to inspect enabled APIs. A project Owner must enable APIs; do not grant the workflow service account broad Owner permissions.

Then set these repository Actions variables:

- `DEPLOY_FIRESTORE_INDEXES=true`
- `DEPLOY_STORAGE_RULES=true`

Until these variables are enabled, the workflow deploys Hosting and Firestore rules without failing on optional indexes or Storage. The index definition remains in `firestore.indexes.json` and the Storage rules remain in `storage.rules`.
