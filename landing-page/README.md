# Vaani Tutor landing page

Static HTML and CSS. No build step and no JavaScript, so it costs nothing to run.

## Preview

```powershell
python -m http.server 5600 -d landing-page
```

## Deploy on Vercel

1. Import the repository in Vercel.
2. Set **Root Directory** to `landing-page` and **Framework Preset** to `Other`.
3. Deploy.
4. Edit the `/app` redirect in `vercel.json` to the address of your web app, then push.

Live: <https://vaani-tutor-landing.vercel.app>. Its `/app` redirect points to <https://vaani-tutor.vercel.app>.

Vercel's Hobby plan is for non-commercial use. Move to a paid plan before charging anyone.

## Content rule

Describe only built features. Every figure links to its source.

Fonts: Anek Latin, Anek Telugu and Bricolage Grotesque, under the SIL Open Font License. See `assets/fonts/`.
