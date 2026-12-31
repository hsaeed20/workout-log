# Workout Log

A log of strength workouts, tracked against a weekly training goal.

## Language

**Account**:
One person's private workout log, opened by signing in with Google and available on every device they sign in on.
_Avoid_: Profile, login

**Entry**:
One exercise logged for one day, with its sets, reps, weight and optional target. It can be added or deleted, but not edited.
_Avoid_: Workout (for a single exercise), record

**Unsynced change**:
An added or deleted **Entry** that is saved on one device but hasn't reached the **Account** yet.
_Avoid_: Pending workout, draft

**Refused change**:
An added or deleted **Entry** that the database didn't accept. It is shown until the person dismisses it.
_Avoid_: Failed sync, error

**Locked week**:
Any week before the current one. Its **Entries** can't be added or deleted, but an **Unsynced change** made before the week ended still reaches the **Account**.
_Avoid_: Closed week, archived week
