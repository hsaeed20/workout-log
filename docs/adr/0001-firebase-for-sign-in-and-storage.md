# Firebase for sign-in and workout storage

Workout Log is a static site that needs accounts, sync between devices, and logging without a signal. We chose Firebase for both Google sign-in (OpenID Connect) and the database (Firestore), because it works without our own server and has offline saving built in. We accept eventual consistency: a device can be out of date until it reconnects.

## Considered Options

- **Supabase**: a standard Postgres database, but free projects pause after a week of inactivity and we would likely have to build offline saving ourselves.
- **Hand-written OpenID Connect**: teaches more, but needs a server and mistakes could expose people's data.

## Consequences

Firestore has its own data model and access rules, so moving to another service later would take real work.
