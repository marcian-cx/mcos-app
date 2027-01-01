# mcos

A small app for one person. It does three things:

1. **Tasks.** Catch anything in two seconds, then sort it: inbox, next, waiting, someday. A weekly review makes each old item earn its place again.
2. **Habits.** A short list, ticked once a day, with a run that survives a single miss.
3. **Notes.** One free-form note, always there.

Your data is Markdown in your own private GitHub repo. There is no other server and no account with anyone else. The app works offline and syncs when you tap sync. If you turn on stats, it also asks the services you choose for your numbers.

This repo is the app with no data in it. It is updated from the author's private copy, so please open an issue rather than a pull request.

## Set up your own copy

You need a GitHub account and a free Vercel account.

1. **Make your repo.** Press **Use this template**, then **Create a new repository**, and set it to **Private**. Your tasks will live here.
2. **Import it in Vercel.** Set the root directory to `app`. Deploy once to get your address, such as `https://my-mcos.vercel.app`. Sign-in won't work yet.
3. **Make the sign-in.** On GitHub: Settings, Developer settings, GitHub Apps, New GitHub App.
   - Homepage URL: your address.
   - Callback URL: your address.
   - Webhook: off.
   - Repository permissions: Contents, read and write.
   - Create it, copy the **Client ID**, and generate a **client secret**.
   - Then choose **Install App**, and install it on your private repo only.
4. **Connect them.** In `app/src/config.ts`, put your GitHub name, your repo's name and the client ID. In Vercel, add an environment variable `GITHUB_CLIENT_SECRET` with the secret. Never put the secret in the repo.
5. **Deploy again**, open your address on your phone, and add it to the home screen.

## Stats, if you want them

Off until you turn them on, in settings. Then the dashboard shows daily numbers from the sources you add:

- **An endpoint:** any https address that answers in JSON with `{"instagram": {"followers": 1204, "views": 8800}}`, or with one of those for each day: `{"2027-01-01": {"instagram": {…}}}`. Build it with anything you like.
- **A file in your GitHub repo** is an endpoint too, and needs no key: give its address, `https://github.com/you/your-repo/blob/stats/numbers.json`, and let your sign-in app read that repo (github.com/settings/installations). `app/endpoint/numbers.yml` is a workflow that makes one daily from Instagram, Threads, YouTube, Buffer, Kit and PostHog, with the keys kept as GitHub secrets.
- **Ready-made:** Buffer, Instagram, Threads, YouTube, Kit and PostHog. Each asks for a key and little else.
- **Your own:** paste any API call as curl, with `{{key}}` where its key goes, and name the numbers in its JSON answer: `followers = data.count`, `likes = items[].likes` (adds them up), `views = data[name=views].value`.

The app asks each source once a day, while it is open. Keys stay on the device you type them into and are never saved to your repo. Use keys that can only read. Calls pass through your own copy (`app/api/call.ts`), which serves only someone who can push to your repo.

## Your data

Your `data/` files appear the first time you sync. `data/README.md` explains their format, and you can edit them by hand.

## Getting updates

```sh
git remote add upstream https://github.com/marcian-cx/mcos-app.git
git fetch upstream
git merge upstream/main --allow-unrelated-histories   # the flag is needed the first time only
```

Keep your own version of `app/src/config.ts` if it conflicts. Updates never touch your data.

## Development

```sh
cd app
npm install
npm run dev     # http://localhost:5173/?local shows ../data without signing in
npm test
```

## License

MIT: take it and make it yours. The typeface, DM Mono, has its own license, the SIL Open Font License, kept beside the font files.
