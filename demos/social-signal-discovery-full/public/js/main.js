/*
 * Boot: check the server, then route between views by URL hash (#research, #trace?run=RUN-0001, ...).
 * Highlights the active tab in the grouped top navigation and drives the small-screen menu toggle.
 */
(function () {
  'use strict';
  const { api } = window.SSD;
  const views = window.SSD.views;
  const view = document.getElementById('view');
  const status = document.getElementById('server-status');
  const nav = document.getElementById('topnav');
  const toggle = document.getElementById('nav-toggle');

  function setMenu(open) {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }

  /** Show the view for the current hash. focus: move keyboard focus to it (screen changes, not first load). */
  function route(focus) {
    const name = (location.hash.slice(1).split('?')[0]) || 'overview';
    const active = views[name] ? name : 'overview';
    const v = views[active];
    nav.querySelectorAll('a[data-view]').forEach((a) => {
      const on = a.dataset.view === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    document.title = `${v.title} · Social Signal Discovery · Local Demo`;
    setMenu(false);
    v.render(view);
    // On the first load focus stays at the top, so the first Tab reaches "Skip to content".
    if (focus) view.focus({ preventScroll: true });
  }

  async function checkServer() {
    try {
      const o = await api('GET', '/api/overview');
      window.SSD.state.overview = o;
      status.textContent = `Local server connected · prompt v${o.systemPrompt.version}`;
      status.title = `Provider: ${o.provider.name}. System prompt ${o.systemPrompt.id} v${o.systemPrompt.version}. No API key; nothing leaves this computer.`;
      status.className = 'pill pill-server ok';
      document.getElementById('provider-pill').textContent = `${o.provider.name} provider · not an LLM`;
      document.getElementById('provider-banner').textContent = `Classifier: ${o.provider.name}, deterministic word rules, not a language model. It does not interpret the system prompt like a real LLM.`;
    } catch (err) {
      status.textContent = `Local server not reachable: ${err.message}`;
      status.className = 'pill pill-server bad';
    }
  }

  toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
  window.addEventListener('hashchange', () => route(true));
  checkServer();
  route(false);
})();
