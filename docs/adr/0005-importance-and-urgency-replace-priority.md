# Importance and urgency replace priority

A Task had one priority, from Low to Urgent. That mixed up how much it matters with how soon it is needed, so it couldn't describe the Tasks people with ADHD most often lose: important, but not urgent. Priority is replaced by two separate answers, and the app works both out so that nobody has to keep them up to date. Importance comes from the categories the user has marked as important. Urgency comes from an optional due date.

The backend stores only what the user has decided for themselves, with null meaning "work it out". The frontend does the working out, because it knows what day it is for the user, and because an urgency saved in the database would go stale overnight.

We considered having an AI model judge importance from a Task's title. That would send text we encrypt at rest to another company, cost money for every Task, and guess at something only the user can know. It may still suit an opt-in tool, such as suggesting a first step.

Migration V24 turned Urgent into the user's own "urgent" and High into their own "important", then dropped the column. Normal and Low both became "work it out", so the difference between them is lost.
