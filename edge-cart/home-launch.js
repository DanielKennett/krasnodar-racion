if (location.origin === 'http://127.0.0.1:34179' && location.pathname === '/desk' && /^#[a-f0-9]{48}$/.test(location.hash)) {
  const secret = location.hash.slice(1);
  history.replaceState(null,'','/desk');
  chrome.runtime.sendMessage({action:'home:launch',secret});
}
