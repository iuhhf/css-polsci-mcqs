# CSS Political Science MCQs

A free practice site for the MCQ section (Part-I) of the CSS Political Science papers. It covers both Paper I and Paper II.

## What it includes

- **Past papers, 2000–2026.** Every FPSC Political Science MCQ that could be found, listed by year. Each answer was checked again, and each question has a short explanation. A note is added where the right answer has changed since the exam (for example, office-holders or numbers of members).
- **Practice questions.** Original MCQs on syllabus points that past papers have not yet asked.
- **Topic-wise practice.** Questions are grouped by topic: Western thinkers, Muslim thinkers, the Islamic state, ideologies, government systems, the USA, the UK, France, China, Turkey, Iran, India, Pakistan's constitutions, foreign policy, and international organisations.
- **Mock tests.** 20 MCQs in 30 minutes, the same format as the exam. There is also a 50-question mixed marathon.
- **Repeated MCQs.** Questions FPSC has asked in more than one year.
- **Accounts.** Everyone must sign up or log in first, and each person's progress, mistakes and mock scores are kept separately.
- **My mistakes and search.**

## Run it locally

Open `index.html` in any browser. It has no build step and no dependencies.

## Publish on GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, go to **Settings → Pages**.
3. Under **Source**, choose *Deploy from a branch*. Select `main` and the `/ (root)` folder.
4. The site appears at `https://<username>.github.io/<repo>/`.

## Data

All questions are in `data/questions.js` (`window.MCQ`). Each question has these fields:

| Field | Meaning |
|---|---|
| `id` | Question id |
| `p` | Paper: `"I"` or `"II"` |
| `y` | Exam year; missing for practice questions |
| `t` | Topic key |
| `q` | Question text |
| `o` | Options |
| `a` | Index of the correct option |
| `e` | Explanation |
| `d` | Update note, used when the answer was true only at the time of the exam |
| `r` | Years in which the question was repeated |

## Accounts and login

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
