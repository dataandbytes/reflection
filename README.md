[![CI](https://github.com/dataandbytes/reflection/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/dataandbytes/reflection/actions/workflows/ci.yml)
# Reflection

One deep question a day, at a time you choose.

You don't answer in the app — you answer in a paper notebook. No account, no
sign-in, no answers stored anywhere. Just you, a pen, the paper, and your
thoughts.

- **A question a day.** A new one each day, drawn so you don't repeat until
  you've worked through every one.
- **Nothing to scroll.** A single quiet screen. The question, and the nudge to
  pick up your pen.
- **A time you choose.** Pick a time and the app hands you a recurring
  calendar reminder — it lives in your own calendar, not here.
- **Roll for it, if you like.** Tap the die and each day starts with one roll of
  a twelve-sided die, a side for each category. One roll a day, no second tries.
- **Nothing saved.** Your reflections never touch the app. The only things kept
  on your device are which questions you've already seen, so you don't repeat,
  and whether the die is on.

It's plain HTML, CSS and JavaScript — no build step, no dependencies, no
backend. That's what makes "nothing saved" honest.

The app makes no requests to anyone but the site hosting it. The typeface,
[Inter](https://rsms.me/inter/), is bundled in `fonts/`. It covers Latin
scripts; questions in other scripts show in your system font.

Light and dark follow your device's setting.

## Run it locally

Open `index.html` in a browser, or serve the folder:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Host it free on GitHub Pages

1. Create a new repository on GitHub (e.g. `reflection`).
2. Push this folder to it:

   ```bash
   git remote add origin https://github.com/<your-username>/reflection.git
   git branch -M main
   git push -u origin main
   ```

3. On GitHub: **Settings → Pages → Build and deployment**. Set **Source** to
   *GitHub Actions*.
4. Open the **Actions** tab, choose **CI**, and click **Run workflow**. (The run
   from your first push will have failed, because Pages wasn't on yet.)
5. After a minute it's live at
   `https://<your-username>.github.io/reflection/`.

From then on, every push to `main` runs the tests and publishes the site only if
they pass. If they fail, the version already online stays up.

## Writing your own questions

All questions live in [`js/questions.js`](js/questions.js) as a list of
`{ category, text }`. Add, remove, or reword freely — the app picks up whatever
is in the list. Each one is written to resist a one-word answer: it asks you to
describe, trace, or reckon with something, not just name it.

## Tests

With Node 22 or newer, and nothing to install:

```bash
node --test
```

GitHub runs them, plus a syntax check, on every pull request and every push to
`main`. The site isn't published unless they pass. The workflow is in
[`.github/workflows/ci.yml`](.github/workflows/ci.yml).

## License

MIT — see [`LICENSE`](LICENSE). Inter is under the SIL Open Font License — see
[`fonts/OFL.txt`](fonts/OFL.txt).
