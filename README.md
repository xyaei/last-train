# Last Train, online version

A 60 minute first person security mystery for teams of 4. Plays in a laptop browser.

The cases and answers are encrypted in `server/cases.bin`. Without the key the server does not start and nobody can read them.

## Run it

`npm install`, then `npm start`. Needs Node 20 or newer, and the key: either a file `cases.key` in this folder or the setting `CASES_KEY`.

## Settings online

- `CASES_KEY`: the text inside `cases.key`
- `HOST_KEY`: a long password you make up for the page /host
- `TRUST_PROXY`: `1`
- `PLAYER_START`: `0` for the event. Leave it out while testing, then players can start the match.
- `MINUTES`: optional, 60 if you leave it out

Run one copy only. A restart ends the match.
