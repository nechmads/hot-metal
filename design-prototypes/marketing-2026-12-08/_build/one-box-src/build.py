import os
HERE = os.path.dirname(os.path.abspath(__file__))
D = os.path.join(HERE, '..', '..', '03-one-box') + os.sep
R = lambda f: open(os.path.join(HERE, f)).read()
FACES = R('fontfaces.css')
BASE = R('base.css')
COMMON = R('common.js')
ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='9' fill='%231c1917'/%3E%3Ccircle cx='25' cy='25' r='5' fill='%23d97706'/%3E%3C/svg%3E"


def nav(page):
    h = '' if page == 'index' else 'index.html'
    items = [('How it works', h + '#how', None), ('For companies', 'companies.html', 'companies'),
             ('For agents', 'agents.html', 'agents'), ('Pricing', h + '#pricing', None), ('Blog', '#', None)]

    def a(t, u, k):
        return '<a href="%s"%s>%s</a>' % (u, ' aria-current="page"' if k == page else '', t)
    links = '\n      '.join(a(*i) for i in items)
    sheet = '\n    '.join(a(*i) for i in items)
    return '''<header class="top" id="top">
  <div class="top-in">
    <a class="brand" href="index.html" aria-label="Hot Metal home"><span class="mark" aria-hidden="true">H</span><span>Hot Metal</span></a>
    <nav class="links" aria-label="Main">
      %s
    </nav>
    <div class="acts">
      <a class="signin" href="#">Sign in</a>
      <a class="btn btn-p sm" href="#">Start writing free</a>
      <button class="menu" type="button" aria-expanded="false" aria-controls="sheet" aria-label="Menu"><span><span class="bar"></span><span class="bar"></span></span></button>
    </div>
  </div>
  <nav class="sheet" id="sheet" aria-label="Main" hidden>
    %s
    <a href="#">Sign in</a>
  </nav>
</header>''' % (links, sheet), h


def foot(h):
    return '''<footer class="foot">
  <div class="wrap foot-in">
    <div>
      <a class="brand" href="index.html" aria-label="Hot Metal home"><span class="mark" aria-hidden="true">H</span><span>Hot Metal</span></a>
      <p class="copy">© 2026 Hot Metal</p>
    </div>
    <nav aria-label="Footer">
      <a href="%s#how">How it works</a><a href="companies.html">For companies</a><a href="agents.html">For agents</a><a href="%s#pricing">Pricing</a><a href="#">Blog</a><a href="%s#faq">FAQ</a><a href="#">About</a><a href="#">Docs</a><a href="#">Privacy</a><a href="#">Terms</a>
    </nav>
  </div>
</footer>''' % (h, h, h)


DIALOG = '''<dialog class="su" id="signup" aria-labelledby="su-h" aria-describedby="su-d">
  <h2 class="su-h" id="su-h">You’re two clicks from your first story.</h2>
  <div class="su-idea" id="su-d"><p class="su-q" id="suIdea">“What I got wrong about pricing my first product”</p><span class="su-keep">We’ll keep it for your first story.</span></div>
  <a class="btn btn-p lg su-go" href="#" id="suGo">Create your free account</a>
  <p class="su-fine">Free plan. No credit card needed.</p>
  <button type="button" class="su-x" id="suClose" aria-label="Close"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
</dialog>
'''

TPL = '''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%s</title>
<meta name="description" content="%s">
<meta name="robots" content="noindex">
<link rel="icon" href="%s">
<script>document.documentElement.classList.add('js')</script>
<style>
%s%s
%s</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>

%s

%s
%s
%s
<script>
(function () {
  'use strict';
%s
%s})();
</script>
</body>
</html>
'''


def page(name, title, desc, css, body, js, extra=''):
    hd, h = nav(name)
    out = TPL % (title, desc, ICON, FACES, BASE, css, hd, body, foot(h), extra, COMMON, js)
    open(D + name + '.html', 'w').write(out)


page('index', 'Hot Metal: the blogging platform for the AI era',
     "The blogging platform for the AI era. Talk an idea through, out loud or in chat. Hot Metal researches it, drafts it in your voice, and publishes it. Free plan, no credit card needed.",
     R('home.css'), R('home.body.html'), R('home.js'), DIALOG)
page('companies', 'Hot Metal for companies: scale a content machine',
     'Run many blogs, each with its own topics, voice, look and custom domain, on Autopilot or semi-autopilot. Pull it all into your workflows with the API, MCP and RSS.',
     R('sub.css'), R('companies.body.html'), '')
page('agents', 'Hot Metal for agents: connect your assistant or build on the API',
     'Add the Hot Metal MCP connector to Claude or another assistant and start stories by asking. Or build your own agent on the Agents API, with an OpenAPI spec.',
     R('sub.css'), R('agents.body.html'), R('sub.js'))
print('ok')
