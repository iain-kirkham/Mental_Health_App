# Deploying

- **Backend** (`mental-planner-backend`, Spring Boot API): Heroku, deployed automatically via GitHub Actions (see below)
- **Frontend** (`mental-planner-frontend`, Next.js web app): [Vercel](https://vercel.com), deployed automatically on push (configured in the Vercel dashboard, not in this repo)

## Backend: automated via GitHub Actions

Pushes to `master` that touch `mental-planner-backend/**` trigger [`.github/workflows/deploy-backend-heroku.yml`](../.github/workflows/deploy-backend-heroku.yml), which builds `mental-planner-backend/Dockerfile`, pushes the image to Heroku's container registry, and releases it via the Platform API. It can also be run manually from the Actions tab (`workflow_dispatch`).

**One-time setup** (already done for `planner-backend`, keep for reference/new environments):

```bash
heroku create your-backend-app-name
heroku stack:set container -a your-backend-app-name
heroku addons:create heroku-postgresql:mini -a your-backend-app-name
```

Set backend config vars. Keep a copy of `APP_MASTER_KEY` somewhere safe: without it, the encrypted data can't be read again.

```bash
heroku config:set APP_MASTER_KEY="$(openssl rand -base64 32)" -a your-backend-app-name
heroku config:set CORS_ALLOWED_ORIGINS=https://your-frontend-app.vercel.app -a your-backend-app-name
heroku config:set CLERK_ISSUER_URL=your_clerk_issuer_url -a your-backend-app-name
heroku config:set CLERK_JWKS_URI=your_clerk_jwks_uri -a your-backend-app-name
```

**Backups:** included with the database plan. Schedule a daily one, and check now and then that it is still running, as Heroku doesn't report failures:

```bash
heroku pg:backups:schedule DATABASE_URL --at "03:00 Europe/London" -a your-backend-app-name
heroku pg:backups -a your-backend-app-name
```

Essential plans keep 7 daily backups and 1 weekly one. A backup taken by hand (`heroku pg:backups:capture`) doesn't expire, so delete it within two weeks: the privacy page promises that deleted data is gone from backups by then. Restoring one needs the `APP_MASTER_KEY` that was in use when it was taken.

**Deletion webhook:** when an account is deleted in Clerk, the backend deletes that person's data. To set it up:

1. In the Clerk dashboard, with the right instance selected, open **Webhooks** and choose **Add Endpoint**.
2. Set the URL to `https://<your-backend-host>/webhooks/clerk`, and subscribe to `user.deleted` only.
3. Copy the endpoint's **Signing Secret** into the backend's `CLERK_WEBHOOK_SIGNING_SECRET` config var. Until that is set, the backend refuses every webhook.

**Demo:** "Try the demo" on the home page gives each visitor their own temporary Clerk account, filled with sample data. Accounts more than a day old are deleted the next time someone opens the demo, and their data goes with them through the webhook above, so set that up first.

> The app's stack **must** be `container`: the workflow deploys by pushing a Docker image, not a buildpack build. The backend itself is configured to use Heroku's `PORT` and Postgres `JDBC_DATABASE_*`/`DATABASE_URL` variables automatically (`docker-entrypoint.sh` parses `DATABASE_URL` into the JDBC vars Spring expects).

Add these as **GitHub repo secrets** (Settings → Secrets and variables → Actions) so the workflow can authenticate:

```bash
heroku authorizations:create -d "github-actions-planner-backend-deploy"
# copy the Token value from the output, then:
gh secret set HEROKU_API_KEY --repo <owner>/<repo>   # paste the token when prompted
gh secret set HEROKU_APP_NAME --repo <owner>/<repo> --body "your-backend-app-name"
```

After that, every push to `master` under `mental-planner-backend/**` deploys automatically, with no manual `git subtree push` needed for the backend.

## Frontend: Vercel

The frontend deploys via Vercel's own GitHub integration (root directory set to `mental-planner-frontend`). Pushes to `master` deploy automatically, with no workflow file. Set these as Vercel project environment variables (Project Settings → Environment Variables), not in this repo:

- `NEXT_PUBLIC_API_URL`: the backend's Heroku URL
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
- `CLERK_SECRET_KEY`
