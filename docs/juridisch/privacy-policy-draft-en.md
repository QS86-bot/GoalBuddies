# GoalBuddies Privacy Policy (draft)

> **DRAFT, NOT IN FORCE.** This text is not published and nothing in the app links to it. Quinten approves it and a
> lawyer reviews it first. Open points are in `docs/juridisch/open-punten-voor-de-jurist.md`. The source of each
> statement is in `docs/juridisch/privacyverklaring-onderbouwing.md`.
> Version of 22-12-2026 (QS8-973). The Dutch text is the source; this is a translation of it. It describes the code on
> `main` on that day.
>
> * Passages between `[NOT YET BUILT]` and `[/NOT YET BUILT]` may only be included once the feature works.
> * Passages between `[BUILT, NOT YET LIVE]` and `[/BUILT, NOT YET LIVE]` are on `main` but not in production.
> * `[TO BE CHECKED]` and text in CAPITALS in square brackets still have to be checked or filled in.
> * **PROPOSAL, lawyer decides** is not a decision.

## 1. Who is responsible

[NAME, ADDRESS, EMAIL, COMPANY REGISTRATION NUMBER] provides GoalBuddies and decides what your data is used for. "We"
means that party. Send questions about your privacy to [EMAIL].

If you use GoalBuddies in a team of an organisation, it has not yet been established who is responsible for what: us, that
organisation, or both. [TO BE DETERMINED BY THE LAWYER]

## 2. What data we process

* **Your account:** your email address, your password (through Supabase's login service), your name and, if you add one, a
  profile photo. If you do not enter a name, we use the part of your email address before the @.
* **Your settings:** language, time zone, the day your week starts, reminders, quiet hours and appearance.
* **The questionnaire at the start**, if you fill it in: what you focus on, how much time you have, when you will do it,
  what holds you back and how you want to feel.
* **Your goals:** title, description, date, milestones, weekly goals and your answers to the Goal Coach's questions,
  including where you got stuck before.
* **What you do:** completed and missed weeks, daily check-offs, notes, proof photos, Daily Moves, tasks, points, XP,
  achievements, week passes and breathers.
* **Agreements with yourself:** penalties, weekly promises and rewards, with what you write in them.
* **Your groups:** membership, approvals, chat messages, photos and documents in the chat, your weekly review (what you
  did, what got in the way and what you will do next) and your replies to reviews.
* **Reports and blocks:** who you report or block, your explanation and a copy of the reported message.
* **Push notifications**, if you turn them on: the address and keys your browser or device provides for them.
* **Technical data:** error reports, counters that limit abuse and which notifications you received. On every visit our
  hosting services also receive your IP address; that is part of internet traffic. What they keep of it:
  [TO BE CHECKED].

[BUILT, NOT YET LIVE]
* **A trial plan without an account:** if you make a plan on the trial page and tap the save button, we keep your goal and
  your three choices, without your name, email address or IP address. We first ask whether your goal is about your health
  or an addiction. If it is, we only keep it if you agree with a separate button. We do not keep your answer to that
  question.
[/BUILT, NOT YET LIVE]

We remove hidden data from photos, such as where they were taken, before they are uploaded. We do not do this for
documents.

The app currently contains no advertising and no service that measures your clicks.

## 3. Health, addiction and other sensitive data

Data about your health or an addiction is a **special category of personal data**. It can end up in any free text field: a
goal title, an answer to the Goal Coach, a note, a photo, a weekly review or a chat message. You decide what you enter. We
do not detect such data automatically.

The app does not currently store per goal whether it is about your health, and does not shield such a goal separately. If
you link it to a group, the members see it like any other linked goal.

[BUILT, NOT YET LIVE]
If you let an AI make a plan from one sentence, the app first asks whether your goal is about your health or an addiction.
Without an answer, nothing goes to the AI service. If your answer is yes, your sentence only goes there if you give
permission with a separate button. That permission covers that one plan. The answer itself does not go to the AI service;
we keep it with your request.
[/BUILT, NOT YET LIVE]

[NOT YET BUILT]
* The same question also comes before the Goal Coach's milestones and weekly steps. If you say yes, the app asks your
  permission for each request. If you choose "I'd rather not say", that counts as no.
* We store your answer per goal. Only you can read it, and you can change it.
* If you say yes, we only link the goal to a group after you explicitly confirm it, per group. If you unlink the goal, that
  confirmation lapses. You cannot link such a goal to a team group.
* If you choose "I'd rather not say" here, we treat the goal like any other goal, without extra confirmation.
[/NOT YET BUILT]

## 4. What we use it for and on what legal basis

**PROPOSAL, lawyer decides.** The right-hand column is not an established legal basis.

| Purpose | Proposed legal basis |
|---|---|
| Your account, your goals, your groups and everything you do in them yourself | Performance of the contract with you |
| Data about your health or an addiction | Your explicit consent |
| Sending a goal to the AI service when you ask for it | Performance of the contract; for health, your explicit consent |
| Push notifications | Your consent, given and withdrawn per device |
| Dictation through your browser's speech service | Your consent |
| The questionnaire at the start | Your consent: you may skip every question |
| Being findable by name | Your consent: this is off by default |
| Limiting abuse, handling reports and securing the app | Our legitimate interest: a safe app |
| Tracking down errors | Our legitimate interest: a working app |
| Keeping track of what the AI costs | Our legitimate interest: controlling costs |

You can withdraw consent at any time. What was done before that remains valid.

## 5. Who sees your data in the app

* **Group members** see your name and profile photo, and what you link to or post in their group. For a linked goal that
  includes the description. Section 6 of the terms of use says more. A group may contain people you do not know.
* **Whoever reviews your week**, a group member, sees your note and your proof photo for that week.
* **Other members of that goal's group** do not get that note and photo on their screen when there is nothing to review.
  Someone who queries the database directly can currently read them.
* **A group or person you name in a penalty** sees that penalty once it is due. A group also sees a reward once you have
  earned it.
* **Someone with an invitation code** sees, even without an account, among other things the group's name, the number of
  members and their first names.
* **Anyone who is signed in** can find you by name, but only if you turn that on yourself. That person then sees your name
  and profile photo.
* **An admin of the group** reads a report about a member. Sometimes we do, for example if the group has no admin. The
  report does not say who made it.
* **We** can technically access the data in the database, because we run the app.

No other user sees your questionnaire, your answers to the Goal Coach or your personal point total.

[NOT YET BUILT, QS8-954]
Group members can only read your note and proof photo for a week while that week is waiting for approval. The database
enforces this.
[/NOT YET BUILT, QS8-954]

## 6. Which other parties receive your data

| Party | Purpose | Where |
|---|---|---|
| **Supabase** | Database, login, files and server code | Database in the EU (`eu-west-3`, Paris). Logs and subcontractors: [TO BE CHECKED] |
| **Hostinger** | Delivering the website | Runs through Hostinger's network. Countries: [TO BE CHECKED] |
| **Sentry** | Error reports from the app | Address in Germany. Access from outside the EU: [TO BE CHECKED] |
| **Anthropic** | The Goal Coach (AI) | Outside the EU or not: [TO BE CHECKED] |
| **Your browser's or device's push service**, such as Google's | Delivering push notifications | Depends on your browser |
| **Expo** | Push notifications in a phone app. There is currently no phone app | [TO BE CHECKED] |
| **The maker of your browser** | Turning dictation into text | Depends on your browser |
| **Google** | Signing in with Google. That button is currently off | [TO BE CHECKED] |

Which parties we have a data processing agreement with: [TO BE CHECKED].

**Anthropic.** If you ask the Goal Coach for help, this is sent:
* for a plan: your sentence and your date;
* for milestones and weekly steps: the title of your goal, the date, the title of the milestone and the answers you gave to
  the coach's questions;
* with "Split with AI" on The List: the text you spoke or typed. We delete it as soon as the suggestions are ready.

The app does not add your name or email address. If you type a name or something about your health in those fields, it is
sent too.

**Sentry.** An error report contains technical information and sometimes an internal number, for example of a group or goal.
We remove email addresses, login keys and text between quotation marks before it is sent.

**Push notifications.** We encrypt the content for your browser. It may contain the name of a buddy or group, never the
title of a goal.

**Dictation.** Your browser sends the recording to its own speech service. In Chrome and Edge that is a server of the
maker. The app tells you this before you dictate for the first time. We only receive the text.

## 7. How long we keep your data

| What | How long |
|---|---|
| Your account, goals, weeks and what you write | Until you delete it, where the app allows that, or until you delete your account |
| Photos and documents in the group chat | 21 days |
| What you asked the Goal Coach and what it answered | Until you delete your account; see below |
| What the Goal Coach cost | Stays. After you delete your account, it no longer says it was yours |
| A copy in our backup | Is erased after 30 days |
| [BUILT, NOT YET LIVE] A trial plan you saved without an account [/BUILT, NOT YET LIVE] | 7 days, or less if you turn it into a goal, discard it or delete your account |
| Error reports at Sentry, requests at Anthropic and logs at Supabase and Hostinger | [TO BE CHECKED] |

[NOT YET BUILT]
After 30 days we erase the text of every AI request: your sentence or goal title, your answers, the suggestion, the check
code of the question and the error message. What stays: that you made the request, which goal it belongs to, the status, the
model used, the amount, the volume of text and the times. A tip that is already shown with your milestone stays there.
[/NOT YET BUILT]

## 8. If you delete your account

You can delete your account yourself in the app. If you are the only admin of a group with other members, you first make
someone else admin.

* **Gone:** your profile, goals, weeks, Daily Moves, tasks, points, memberships, reports, blocks and push registrations.
  Also gone: system messages about your own penalties and rewards, and achievements you shared.
* **Gone shortly after:** your proof photos and your photos and documents in the chat. A task that runs every hour cleans
  them up.
* **Stays, without your name:** approvals you gave with your explanation, your chat messages, other system messages, your
  share in The Chain and the group's log. What you wrote in a text yourself stays, even if it contains a name or something
  about your health.
* **Stays, without your name:** your weekly reviews (what you did, what got in the way, what you were going to do) and your
  replies to reviews.
* **Stays, with a number:** counters that limit abuse. They contain the number of your old account, a type and a count. No
  name and no text.
* **Stays, without you, your goal or your text:** what the Goal Coach cost.
* **Still stays for now:** your profile photo.
* A copy in our backup is erased after 30 days.

[NOT YET BUILT, QS8-987]
Your weekly reviews are erased along with your account.
[/NOT YET BUILT, QS8-987]

[NOT YET BUILT, QS8-988]
The counters with the number of your old account are cleaned up as well.
[/NOT YET BUILT, QS8-988]

[NOT YET BUILT, QS8-970]
After you delete your account, your profile photo is erased by the task that runs every hour.
[/NOT YET BUILT, QS8-970]

## 9. Your rights

You have the right to:

* know what data we have about you and receive a copy of it;
* have data corrected or erased;
* have its use restricted or object to it;
* take data you gave us yourself to another service;
* withdraw your consent.

You can change or delete much of it yourself in the app. There is no button to download all your data. **Email us at
[EMAIL] and we will arrange it by hand, within one month.** We may ask you to show that the account is yours.

If you disagree with how we handle your data, you can file a complaint with the Dutch data protection authority, the
**Autoriteit Persoonsgegevens**.

## 10. What the app does automatically

The app itself calculates your points, your streak and whether a penalty or weekly promise takes effect. The AI only makes
suggestions; you decide what you use.

[BUILT, NOT YET LIVE]
If you look for buddies, the app itself forms a group of people with a similar goal.
[/BUILT, NOT YET LIVE]

[TO BE DETERMINED BY THE LAWYER: whether any of this is automated decision-making within the meaning of the GDPR.]

## 11. What is stored on your device

In the storage of your browser or device the app keeps what it needs to work: your login session, your appearance, an
invitation you have not completed yet and which explanations you already dismissed. The app also keeps its own screen files
there, so that it opens faster.

## 12. Age

You must be **16 or older** to use GoalBuddies. The app does not check this.

## 13. Security

The database itself enforces who may read what, not just the screen. Photos and documents are kept in storage that is not
public. No security is complete.

## 14. Changes

If we change this policy, we will let you know in advance in the app or by email.
