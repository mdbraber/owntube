import sys, pathlib, re
here = pathlib.Path(__file__).resolve().parent
out = here / "public" / "docs"; src = here / "docs-src"
out.mkdir(exist_ok=True)
nav = [
  ("Getting started", [("index.html","Overview"),("install.html","Installation"),("reverse-proxy.html","Reverse proxy and HTTPS")]),
  ("Running it", [("configuration.html","Configuration"),("updating.html","Updates and backups"),("troubleshooting.html","Troubleshooting")]),
  ("Apps", [("tv.html","TV apps"),("ios.html","iPhone and iPad")]),
  ("Extending", [("integrations.html","Podcast feeds, hooks and tokens"),("development.html","Development")]),
]
order = [p for _, items in nav for p in items]
for f in sorted(src.glob("*.html")):
    body = f.read_text()
    title = re.search(r"<h1>(.*?)</h1>", body).group(1)
    desc = re.search(r'<p class="lead">(.*?)</p>', body, re.S)
    desc = re.sub(r"<[^>]+>", "", desc.group(1)).strip().replace('"', "&quot;") if desc else ""
    side = []
    for h, items in nav:
        side.append(f"<h4>{h}</h4>")
        for href, label in items:
            cur = ' aria-current="page"' if href == f.name else ""
            side.append(f'<a href="/docs/{href}"{cur}>{label}</a>')
    i = [p[0] for p in order].index(f.name)
    prev = f'<a href="/docs/{order[i-1][0]}">&larr; {order[i-1][1]}</a>' if i > 0 else "<span></span>"
    nxt = f'<a href="/docs/{order[i+1][0]}">{order[i+1][1]} &rarr;</a>' if i < len(order)-1 else "<span></span>"
    page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{re.sub("<[^>]+>","",title)} — OwnTube docs</title>
<meta name="description" content="{desc}">
<link rel="icon" href="/img/logo.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="brand" href="/"><img src="/img/logo.svg" alt="">OwnTube</a>
    <nav>
      <a href="/#features">Features</a>
      <a href="/#apps" class="hide-sm">Apps</a>
      <a href="/docs/" aria-current="page">Docs</a>
      <a href="https://github.com/mdbraber/owntube">GitHub</a>
    </nav>
  </div>
</header>
<div class="wrap docs">
<aside>
{chr(10).join(side)}
</aside>
<article class="doc">
{body.strip()}
<div class="pager">{prev}{nxt}</div>
</article>
</div>
<footer>
  <div class="wrap">
    <span>OwnTube is open source under the MIT license.</span>
    <a href="https://github.com/mdbraber/owntube">GitHub</a>
    <a href="https://github.com/mdbraber/owntube/issues">Issues</a>
    <span class="right">Not affiliated with YouTube or Google.</span>
  </div>
</footer>
</body>
</html>
'''
    (out / f.name).write_text(page)
    print("wrote", f.name)
