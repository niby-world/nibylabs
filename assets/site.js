(() => {
  'use strict';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function controls() {
    const copyButton = document.querySelector('.copy-button');
    const prompt = document.getElementById('prompt-text');
    const copyStatus = document.querySelector('.copy-status');
    let copyTimer;
    if (copyButton && prompt) {
      copyButton.hidden = false;
      // Selection.toString() can discard the source's final newline.
      document.addEventListener('copy', event => {
        const selection = window.getSelection();
        if (!event.clipboardData || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (prompt.contains(range.commonAncestorContainer) && range.toString() === prompt.textContent) {
          event.clipboardData.setData('text/plain', prompt.textContent);
          event.preventDefault();
        }
      });
      copyButton.addEventListener('click', async () => {
        clearTimeout(copyTimer);
        try {
          await navigator.clipboard.writeText(prompt.textContent);
          copyButton.textContent = 'copied';
          copyStatus.textContent = 'prompt copied to clipboard.';
        } catch (_) {
          const selection = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(prompt);
          selection.removeAllRanges();
          selection.addRange(range);
          copyButton.textContent = 'text selected';
          copyStatus.textContent = 'use your device’s copy command, or press ctrl+c / ⌘c.';
        }
        copyTimer = setTimeout(() => { copyButton.textContent = 'copy prompt'; copyStatus.textContent = ''; }, 2000);
      });
    }

    const video = document.querySelector('.clip video');
    const videoToggle = document.querySelector('.video-toggle');
    if (video && videoToggle) {
      let manuallyPaused = false;
      videoToggle.hidden = false;
      const updateVideoControl = () => {
        videoToggle.textContent = video.paused ? 'play' : 'pause';
        videoToggle.setAttribute('aria-label', `${video.paused ? 'play' : 'pause'} clip`);
      };
      const play = () => { video.play().catch(updateVideoControl); };
      const motionChanged = () => {
        video.autoplay = !reducedMotion.matches;
        if (reducedMotion.matches) video.pause();
        else if (!manuallyPaused && !document.hidden) play();
        updateVideoControl();
      };
      video.addEventListener('play', updateVideoControl);
      video.addEventListener('pause', updateVideoControl);
      videoToggle.addEventListener('click', () => {
        manuallyPaused = !video.paused;
        if (video.paused) play();
        else video.pause();
      });
      reducedMotion.addEventListener('change', motionChanged);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) video.pause();
        else if (!manuallyPaused && !reducedMotion.matches) play();
      });
      motionChanged();
    }
  }
  controls();
})();
(() => {
  // A small repeating film negative, shifted at a lower cadence than the metal.
  const tile = document.createElement('canvas');
  tile.width = tile.height = 192;
  const ctx = tile.getContext('2d');
  const noise = ctx.createImageData(192,192);
  for (let i=0; i<noise.data.length; i+=4) {
    const value = Math.random()**3 * 255;
    noise.data[i] = noise.data[i+1] = noise.data[i+2] = value;
    noise.data[i+3] = 255;
  }
  ctx.putImageData(noise,0,0);
  document.body.style.setProperty('--noise', 'url('+tile.toDataURL()+')');
  const sky = document.createElement('div');
  sky.setAttribute('aria-hidden','true');
  sky.className = 'sky';
  let seed = 7463;
  const random = () => (seed = seed*16807%2147483647)/2147483647;
  const dust = 0.00016;
  function scatter() {
    sky.replaceChildren();
    const count = Math.min(380,Math.max(58,Math.round(innerWidth*innerHeight*dust)));
    for (let i=0; i<count; i++) {
      const star = document.createElement('i');
      const size = i%17 ? random()*1.25+.55 : 2;
      star.style.cssText = `left:${random()*100}%;top:${random()*100}%;width:${size}px;height:${size}px;
        opacity:${.12+random()**3*.62};animation-delay:-${random()*12}s`;
      sky.append(star);
    }
  }
  scatter();
  document.body.prepend(sky);
  let timer;
  window.addEventListener('resize',()=>{
    clearTimeout(timer);
    timer=setTimeout(scatter,240);
  });
  document.addEventListener('visibilitychange',()=>{
    document.body.classList.toggle('paused',document.hidden);
  });
})();
