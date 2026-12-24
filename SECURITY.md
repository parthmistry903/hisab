# Security

Hisab holds money data, so please report a problem in private first.

**How:** on GitHub, open the tab **Security** of this repository and choose **Report a vulnerability**. Only the maintainer can read it. Please do not open a public issue for something that could expose somebody's data.

Helpful: what you did, what happened, and what somebody could do with it. Invented data is enough, never send your own.

This is a project of one person. There is no bounty and no fixed time for an answer. Fixes go into `main`, and `npm run update` brings them to your own server.

**What is known and meant to be like this**

- Nothing is encrypted beyond HTTPS and what Cloudflare does with its disks. Whoever can open your Cloudflare account can read your database.
- The lock with Face ID hides the app from somebody who holds your open phone. It does not encrypt the data.
- After 40 wrong passwords in one hour from everywhere together, nobody can log in until the hour is over, also not the owner. Phones that are logged in go on working.
