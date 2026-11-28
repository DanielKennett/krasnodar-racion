(() => {
  'use strict';
  const publicSite='https://danielkennett.github.io';
  const chosen=new URL('/'+location.search+location.hash,location.origin).href;
  document.querySelector('#home').href=chosen;
  if(!window.opener) return;
  window.addEventListener('message',function transfer(event) {
    if(event.origin!==publicSite || event.source!==window.opener || event.data?.type!=='racion-open-week' ||
        event.data.url!==chosen || !location.hash.startsWith('#plan=')) return;
    window.removeEventListener('message',transfer);
    sessionStorage.setItem('racion-home-incoming',chosen);
    window.opener=null;
    location.replace(chosen);
  });
  window.opener.postMessage('racion-home-ready',publicSite);
})();
