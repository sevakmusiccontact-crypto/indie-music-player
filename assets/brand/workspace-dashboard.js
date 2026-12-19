(() => {
  const marks = {
    overview:'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
    users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m13-17a4 4 0 0 1 0 8m7 9v-2a4 4 0 0 0-3-4M9 4a4 4 0 1 0 0 8 4 4 0 1 0 0-8',
    artist:'M9 11l-6 9 2 2 9-6m2-3a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM12 4l8 8',
    releases:'M9 18V5l11-2v13M9 8l11-2M6 16c-4 0-4 5 0 5 2 0 3-1 3-3m8-4c-4 0-4 5 0 5 2 0 3-1 3-3',
    catalog:'m12 3 10 5-10 5L2 8zm-10 9 10 5 10-5M2 16l10 5 10-5',
    verification:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zm-4-11 3 3 5-6',
    genres:'M3 5h9l9 9-7 7-9-9V5zm4 3h.01',
    analytics:'M4 20v-7m5 7V8m6 12V3m5 17V6',
    reports:'M21 15a3 3 0 0 1-3 3h-8l-6 4v-4a3 3 0 0 1-2-3V6a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3zm-14-5h9m-9 4h5',
    audit:'M6 4h12a2 2 0 0 1 2 2v15H5V6a2 2 0 0 1 1-2zm2 5h9m-9 4h9m-9 4h6',
    upload:'M8 18H6a4 4 0 1 1 0-8 6 6 0 0 1 12-1 4.5 4.5 0 0 1 0 9h-2m-8-4 4-4 4 4m-4-4v11',
    play:'M9 6l10 6-10 6zM22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0z',
    headphones:'M3 15v-3a9 9 0 0 1 18 0v3M3 13H2v5a2 2 0 0 0 2 2h3v-7zm18 0h1v5a2 2 0 0 1-2 2h-3v-7z',
    activity:'M2 12h4l3-7 4 14 3-7h6'
  };
  window.indieDashboardIcon = (kind) => {
    const xmlns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(xmlns,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(xmlns,'path');
    if(kind==='wave') {
      svg.setAttribute('viewBox','0 0 120 40');
      path.setAttribute('d','M3 18v4m6-6v8m6-10v12m6-15v18m6-23v28m6-21v14m6-17v20m6-26v32m6-34v36m6-29v22m6-16v10m6-18v26m6-20v14m6-25v36m6-31v26m6-20v14m6-17v20m6-16v12m6-10v8');
    } else {
      path.setAttribute('d',marks[kind]||marks.overview);
    }
    svg.append(path);
    return svg;
  };
})();
