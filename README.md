# CSS MCQ Dojo

A free practice site for the CSS exam. It covers the compulsory subjects and several optional subjects.

## Subjects

- **Compulsory:**
  - English Essay (syllabus only, because the paper has no MCQs)
  - English Précis & Composition
  - General Science & Ability
  - Current Affairs
  - Pakistan Affairs
  - Islamic Studies (English, Urdu, or both side by side)
- **Optional:**
  - Political Science (Paper I & II)
  - Governance & Public Policies
  - Environmental Sciences
  - Criminology
  - Punjabi (in Shahmukhi script)

## What it includes

For each subject:

- **Past-paper MCQs.** Listed by year. Every answer was checked again, and each question has a short explanation. A note is added where the right answer has changed since the exam (for example, office-holders or numbers of members).
- **Practice questions.** Original MCQs, marked *Practice*.
- **Topic-wise practice and repeated questions.**
- **Timed mock tests.**
- **My mistakes and search.**
- **Syllabus by frequency.** The official FPSC syllabus, with every topic ranked by how often it has appeared in past papers. The score is the number of MCQs asked plus 3 × the number of descriptive questions asked.

## Accounts

Everyone must sign up or log in first. Each person's progress, mistakes and mock scores are kept separately.

## Run it locally

Open `index.html` in any browser. It has no build step and no dependencies.

## Publish on GitHub Pages

In the repository, go to **Settings → Pages**. Choose *Deploy from a branch*, then select `main` and `/ (root)`.

## Data

- `data/subjects.js` lists the subjects.
- Each subject's questions, syllabus and topic frequencies are in `data/<subject>.js`, which sets `window.MCQDATA[<subject>]`.

Each question has these fields:

| Field | Meaning |
|---|---|
| `id` | Question id |
| `p` | Paper; empty when the subject has only one paper |
| `y` | Exam year; missing for practice questions |
| `t` | Topic id |
| `q` | Question text |
| `o` | Options |
| `a` | Index of the correct option |
| `e` | Explanation |
| `d` | Update note |
| `r` | Years in which the question was repeated |
| `qu`, `ou`, `eu` | Urdu text of the question, options and explanation (Islamic Studies) |

Urdu and Punjabi text uses the bundled Noto Nastaliq Urdu font (SIL Open Font License, see `fonts/OFL.txt`).

## Login modes

The site has two login modes. You switch between them in `assets/config.js`.

### 1. Device accounts (default, no setup)

While `window.FIREBASE = null`, each person makes a username and password on the device they are using. Each account's progress is stored separately in that browser. Passwords are hashed and never stored in plain text. These accounts do not move between devices.

### 2. Online accounts with Firebase (free, recommended once the site is live)

With this mode, people sign up with an email and password or with Google, and their progress follows them to any phone or computer.

1. Go to https://console.firebase.google.com and click **Add project** (you can turn Google Analytics off).
2. Set up Authentication:
   1. Open **Build → Authentication** and click **Get started**.
   2. Enable **Email/Password**.
   3. Optionally, also enable **Google**.
3. In **Authentication → Settings → Authorized domains**, add `<username>.github.io`.
4. Set up the database:
   1. Open **Build → Firestore Database** and click **Create database** (production mode).
   2. On the **Rules** tab, paste the rules below and click **Publish**.
5. Get the site's config:
   1. Go to **Project settings** (gear icon) → **Your apps** and click the **</>** (Web) icon.
   2. Register the app.
   3. Copy the `firebaseConfig` values into `assets/config.js` as `window.FIREBASE = { ... }`.

Firestore rules (each user can read and write only their own progress):

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

The Firebase web config is not a secret: it identifies your project, and the rules above protect the data. Firebase's free (Spark) plan is enough for thousands of users.
