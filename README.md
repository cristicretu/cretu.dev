# cretu.dev

my corner of the internet. everything i've made and written since 2021, in one row, newest first.

<a href="https://cretu.dev">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/homepage-dark.webp" />
    <img alt="the homepage: a row of projects and essays, with a small timeline under it" src=".github/homepage-light.webp" />
  </picture>
</a>

scroll sideways to move through it. pinch out to see all of it at once. press anything to open it, and swipe it away when you're done. arrow keys and esc work too. everything has its own address, like [/writing/2026](https://cretu.dev/writing/2026/) or [/projects/pov](https://cretu.dev/projects/pov/).

## run it

you need node 24 and pnpm.

```
pnpm i && pnpm dev
```

it's an [astro](https://astro.build) site with no framework on the page, just css and a few small scripts.

## where things are

- `src/scripts/camera.ts`: the row. moving, zooming, opening and closing
- `src/components/CameraPage.astro` and `src/styles/camera.css`: how it's built and how it looks
- `src/scripts/ink/`: [/ink](https://cretu.dev/ink/), a sheet of paper everyone on it draws on together, and the same ink behind the homepage. `tools/ink-check.mjs` tests it with real browsers
- `src/pages/`: the addresses. each one is the same row, with that piece already open
- `src/data/work.ts`: the projects
- `src/content/writing/`: the essays
- `tools/`: python scripts that make the pictures

## add something

**an essay:** a new `.mdx` file in `src/content/writing/`. for a cover, save `public/static/images/p/cover-<name>.webp` and put its size in `src/data/proto-covers.json`, then

```
python3 tools/essay-tones.py
python3 tools/thumbs.py
pnpm build && python3 tools/og.py writing/<name>
```

the first one picks the page's colour from the cover, the second makes the small version, the third makes the picture a shared link shows.

**a project:** add it to `src/data/work.ts`, name its picture in `src/data/proto.ts` and in `tools/plates.py`, then

```
python3 tools/plates.py <name>
python3 tools/thumbs.py
pnpm build && python3 tools/og.py projects/<name in its address>
```

`plates.py` puts every project on the same 8 by 5 card, so a phone app, a website and a game all sit well next to each other. some of the originals only live on my laptop, so you can't remake every card from this repo.

mit. do whatever.
