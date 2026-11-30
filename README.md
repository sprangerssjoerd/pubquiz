# Man or Woman? Pubquiz

A song-clip pub quiz: play a short YouTube clip and guess whether a man or a woman is singing.
Plain HTML, CSS and JavaScript, no build step and no server.

- `index.html` – the page
- `data.js` – the clips (YouTube id, start, length, artist, song, answer, photos)
- `strings.js` – all on-screen text
- `app.js`, `style.css` – the quiz itself
- `img/` – artist photos for the answer slides

Clip edits made with the edit button are saved in the browser (localStorage), so they stay on that device only.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

## Host for free

Any static host works, for example GitHub Pages (public repo: Settings → Pages → Deploy from a branch → `main` / root), Netlify, Cloudflare Pages or Vercel.
