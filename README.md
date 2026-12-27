# ADHD Focus Companion

A calm weekly planner and focus timer, built for days that don't go to plan. Move tasks around freely, focus on one thing at a time, and see where the time really went.

**[Try the live demo](https://planner.iainkirkham.dev)**: press "Try the demo" on the home page. There is no sign-up, and you get your own temporary copy with made-up tasks. The first load can take up to half a minute if nobody has used the app for a while.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/today-dark.png">
  <img src="docs/images/today.png" alt="Today's view: the day's tasks on the left, and a timeline on the right with three of them placed at set times">
</picture>

## What it does

### Plan the week, then change your mind

Drag tasks between days, and add subtasks, due dates and coloured categories. The app marks what is important from the categories that matter to you, and what is urgent from due dates, and says why. One click overrules it. Today gets the most room. You can also place its tasks on a timeline and stretch them to fit.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/week-dark.png">
  <img src="docs/images/week.png" alt="Week view: a column of tasks for each day, with today's column wider than the rest">
</picture>

### Focus on one thing

Focus mode fills the screen with a single task, its subtasks and its notes. Instead of a ticking countdown, the timer card slowly fills with the task's colour.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/focus-dark.png">
  <img src="docs/images/focus.png" alt="Focus mode: one task with its subtasks and notes, beside a timer card partly filled with colour that says how many minutes are left">
</picture>

When a session ends, you can say how it went and whether it left you energised or drained.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/after-session-dark.png">
  <img src="docs/images/after-session.png" width="480" alt="The question asked after a session: five faces from Rough to Great, a choice of Energised or Drained, and a box for notes">
</picture>

### See where the time went

Each day's tasks are drawn to the same scale, with the time spent over the time planned.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/history-dark.png">
  <img src="docs/images/history.png" alt="Time history for one day: a bar for each task, one shorter than its plan and one longer">
</picture>

### Pick up where you left off

- **Offline:** changes to tasks are kept in the browser, even if you close it, and saved once you reconnect.
- **On another device:** start a timer on a laptop and pause it on a phone.

## Designed to be calm

Many timers and planners add pressure. This one tries not to:

- **Nothing ticks.** Time is shown in whole minutes, in words: "About 50 minutes left".
- **Going over isn't a failure.** There are no red warnings, only a small gap in the bar where the plan ended.
- **Ratings are optional,** and nothing is filled in for you.
- **Colour means something.** A task's category colour follows it from the planner to the timer to the history.

## How it's built

| | |
|---|---|
| **Frontend** | Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, TanStack Query, dnd-kit; hosted on Vercel |
| **Backend** | Spring Boot 4.1, Java 21, Spring Data JPA, Spring Security; hosted on Heroku |
| **Database** | PostgreSQL, with Flyway migrations |
| **Sign-in** | Clerk; the backend checks each request's token itself |
| **Tests** | Vitest and Playwright; JUnit and Testcontainers |

Some parts that took more thought:

- **Each person's text is encrypted with their own key.** Task titles, descriptions, categories, subtasks and session notes are encrypted with AES-256-GCM before they reach the database. Each person's key is itself encrypted with a master key held outside the database, so a leaked database copy doesn't reveal what anyone wrote. Dates, durations and ratings are not encrypted. The [encryption plan](docs/security/data-at-rest-encryption-plan.md) covers the design and its limits.
- **Timers survive several devices and lost connections.** A device sends the whole state of its timer instead of "start" and "stop" events, so messages can arrive late or twice without time being lost or counted twice. [ADR 0003](docs/adr/0003-server-tracked-runs.md) explains the trade-offs.
- **Deleting an account deletes its data.** This also works when the account is removed from Clerk's side: Clerk sends a webhook, and the backend checks its signature and age before deleting anything.
- **Every demo visitor gets a separate account,** so nobody sees what someone else typed. Old demo accounts are cleaned up through the same webhook.
- **Pull requests run the whole app.** GitHub Actions runs type checks, linting, unit tests, backend tests against a real PostgreSQL, and browser tests that sign in through Clerk. Merging to `master` deploys it.

Other decisions are recorded in [`docs/adr`](docs/adr), and [`CONTEXT.md`](CONTEXT.md) defines the terms used in the code.

## Ideas for later

- **Hyperfocus log:** which activities lead to deep focus
- **Body doubling:** a shared timer for working alongside someone
- **Forgiving habit streaks:** a missed day doesn't reset everything
- **Patterns:** how energy, activities and time relate

## Running it locally

You need [Docker](https://docs.docker.com/get-started/get-docker/) with Docker Compose, [pnpm](https://pnpm.io/), Java 21, and a free [Clerk](https://clerk.com) application for sign-in.

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/iain-kirkham/Mental_Health_App.git
    cd Mental_Health_App
    ```
2.  **Create two settings files.** Git ignores both.

    `.env` in the repo root, for the database and backend:
    ```
    POSTGRES_USER=developer
    POSTGRES_PASSWORD=password
    POSTGRES_DB=mental_planner
    DB_USERNAME=developer
    DB_PASSWORD=password
    # Your own key, from: openssl rand -base64 32
    APP_MASTER_KEY=
    # From your Clerk application's API keys page
    CLERK_ISSUER_URL=https://your-instance.clerk.accounts.dev
    CLERK_JWKS_URI=https://your-instance.clerk.accounts.dev/.well-known/jwks.json
    ```
    `mental-planner-frontend/.env.local`:
    ```
    NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_publishable_key
    CLERK_SECRET_KEY=your_clerk_secret_key
    ```
3.  **Start PostgreSQL** on port 5432:
    ```bash
    docker compose -f docker-compose-postgres.yml up -d
    ```
4.  **Run the backend** from `mental-planner-backend`. Gradle doesn't read `.env`, so load it into the terminal first.

    Linux/macOS:
    ```bash
    set -a; source ../.env; set +a
    ./gradlew bootRun
    ```
    Windows (PowerShell):
    ```powershell
    Get-Content ../.env | Where-Object { $_ -match '^\w+=' } | ForEach-Object { $name, $value = $_ -split '=', 2; Set-Item "env:$name" $value }
    .\gradlew.bat bootRun
    ```
5.  **Run the frontend** from `mental-planner-frontend`, in another terminal:
    ```bash
    pnpm install
    pnpm dev
    ```
6.  **Open** `http://localhost:3000`. The API is at `http://localhost:8080/api`.

To stop, press Ctrl+C in both terminals, then run `docker compose -f docker-compose-postgres.yml down`.

> [!NOTE]
> `docker compose up --build` runs the database, backend and frontend in containers instead, which is closer to production. It also needs the two Clerk keys from `.env.local` in the root `.env`.

## Testing

Docker must be running for the backend tests and the signed-in browser tests.

| What | Where | Command |
|---|---|---|
| Unit tests | `mental-planner-frontend` | `pnpm test:unit` |
| Browser tests, signed out | `mental-planner-frontend` | `pnpm test:e2e` |
| Browser tests, signed in | `mental-planner-frontend` | `pnpm test:e2e:signed-in` |
| Backend tests | `mental-planner-backend` | `./gradlew test` (Windows: `.\gradlew.bat test`) |

The signed-in tests use a real Clerk sign-in and the real backend with a throwaway database, on their own ports, so they never touch your dev data. They also need `JAVA_HOME` pointing to Java 21, and Clerk **development** keys in `mental-planner-frontend/.env.local`. The first run creates a test user, `e2e+clerk_test@example.com`, in that Clerk instance, and later runs reuse it.

## Deploying

Merging to `master` deploys the frontend to Vercel, and the backend to Heroku if it changed. [Deploying](docs/deploying.md) covers setting that up from scratch.
