(() => {
  "use strict";
  if (window.__TCS_DONATION_LOADED__) return;
  window.__TCS_DONATION_LOADED__ = true;

  const SAWERIA_URL = "https://saweria.co/thechocostudios";
  const PAYPAL_CLIENT_ID = "BAAcv8iQ_BKCDXx_jLyrPqpPb00A6nMCJofmjRo7o7sQenciIx6iUsmzXSQcg9nLAAgnWt7KWTeIsjBYFg";
  const PAYPAL_BUTTON_ID = "GECFA9WJVD5PG";
  const css = `
    #tcs-donate-root{position:fixed;right:22px;bottom:22px;z-index:2147483000;font-family:inherit;color:#17283b}
    #tcs-donate-trigger{display:inline-flex;align-items:center;gap:9px;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:12px 18px;background:#10243a;color:#fff;font-family:inherit;font-size:13px;font-weight:600;line-height:1.2;letter-spacing:.01em;box-shadow:0 8px 28px rgba(16,36,58,.2);cursor:pointer;transition:transform .2s,background .2s}
    #tcs-donate-trigger:hover{background:#1b3855;transform:translateY(-2px)}
    #tcs-donate-trigger svg{width:16px;height:16px;flex:none}
    #tcs-donate-backdrop{position:fixed;inset:0;z-index:2147483001;display:none;align-items:center;justify-content:center;padding:20px;background:rgba(9,19,31,.58);backdrop-filter:blur(5px)}
    #tcs-donate-backdrop[data-open="true"]{display:flex}
    #tcs-donate-dialog{position:relative;width:min(100%,420px);max-height:min(88vh,680px);overflow:auto;border:1px solid rgba(16,36,58,.1);border-radius:20px;padding:28px;background:#fbfaf7;box-shadow:0 24px 80px rgba(0,0,0,.25);color:#17283b}
    #tcs-donate-dialog *{box-sizing:border-box}
    #tcs-donate-close{position:absolute;top:15px;right:15px;width:34px;height:34px;border:1px solid #e4e1d9;border-radius:50%;background:transparent;color:#26384a;font-size:21px;line-height:1;cursor:pointer}
    #tcs-donate-eyebrow{margin:0 0 9px;color:#8b7652;font-size:10px;font-weight:800;letter-spacing:.16em;text-transform:uppercase}
    #tcs-donate-title{margin:0 36px 9px 0;color:#10243a;font-family:Georgia,serif;font-size:27px;font-weight:500;line-height:1.15}
    #tcs-donate-copy{margin:0 0 22px;color:#687482;font-size:13px;line-height:1.65}
    .tcs-donate-choice{display:flex;width:100%;align-items:center;justify-content:space-between;gap:14px;margin-top:10px;border:1px solid #e4e1d9;border-radius:13px;padding:15px 16px;background:#fff;color:#10243a;text-align:left;cursor:pointer;transition:border-color .2s,transform .2s}
    .tcs-donate-choice:hover{border-color:#a58b5d;transform:translateY(-1px)}
    .tcs-donate-choice strong{display:block;font-size:14px}
    .tcs-donate-choice small{display:block;margin-top:4px;color:#77818c;font-size:11px}
    .tcs-donate-arrow{color:#8b7652;font-size:20px}
    #tcs-donate-paypal{margin-top:18px;min-height:48px}
    #tcs-donate-back{display:none;margin-top:15px;border:0;background:transparent;color:#667381;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
    #tcs-donate-status{margin:12px 0 0;color:#687482;font-size:12px;line-height:1.5}
    @media(max-width:520px){#tcs-donate-root{right:14px;bottom:14px}#tcs-donate-trigger{padding:11px 15px}#tcs-donate-dialog{padding:24px 20px;border-radius:17px}}
    @media(prefers-reduced-motion:reduce){#tcs-donate-trigger,.tcs-donate-choice{transition:none}}
  `;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const root = document.createElement("div");
  root.id = "tcs-donate-root";
  root.innerHTML = '<button id="tcs-donate-trigger" type="button" aria-haspopup="dialog" aria-controls="tcs-donate-dialog"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.8 8.7c0 5.1-8.8 10.2-8.8 10.2S3.2 13.8 3.2 8.7A4.7 4.7 0 0 1 12 6.2a4.7 4.7 0 0 1 8.8 2.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg> Support TCS</button>';
  document.body.appendChild(root);

  const backdrop = document.createElement("div");
  backdrop.id = "tcs-donate-backdrop";
  backdrop.dataset.open = "false";
  backdrop.innerHTML = '<section id="tcs-donate-dialog" role="dialog" aria-modal="true" aria-labelledby="tcs-donate-title"><button id="tcs-donate-close" type="button" aria-label="Close dialog">×</button><p id="tcs-donate-eyebrow">THE CHOCO STUDIOS</p><h2 id="tcs-donate-title">Where is your region?</h2><p id="tcs-donate-copy">Choose your region to see the available way to support our work.</p><div id="tcs-donate-regions"><button class="tcs-donate-choice" type="button" data-region="id"><span><strong>Indonesia</strong><small>Donate securely through Saweria</small></span><span class="tcs-donate-arrow">→</span></button><button class="tcs-donate-choice" type="button" data-region="global"><span><strong>Outside Indonesia</strong><small>Support us through PayPal in USD</small></span><span class="tcs-donate-arrow">→</span></button></div><div id="tcs-donate-paypal"></div><button id="tcs-donate-back" type="button">← Back to region selection</button><p id="tcs-donate-status" aria-live="polite"></p></section>';
  document.body.appendChild(backdrop);

  const trigger = root.querySelector("button");
  const close = backdrop.querySelector("#tcs-donate-close");
  const title = backdrop.querySelector("#tcs-donate-title");
  const copy = backdrop.querySelector("#tcs-donate-copy");
  const regions = backdrop.querySelector("#tcs-donate-regions");
  const paypal = backdrop.querySelector("#tcs-donate-paypal");
  const back = backdrop.querySelector("#tcs-donate-back");
  const status = backdrop.querySelector("#tcs-donate-status");
  let paypalPromise;

  function open() {
    backdrop.dataset.open = "true";
    document.body.style.overflow = "hidden";
    close.focus();
  }
  function dismiss() {
    backdrop.dataset.open = "false";
    document.body.style.overflow = "";
    trigger.focus();
  }
  function showRegions() {
    title.textContent = "Where is your region?";
    copy.textContent = "Choose your region to see the available way to support our work.";
    regions.hidden = false;
    paypal.replaceChildren();
    back.style.display = "none";
    status.textContent = "";
  }
  function loadPaypal() {
    if (window.paypal && window.paypal.HostedButtons) return Promise.resolve(window.paypal);
    if (paypalPromise) return paypalPromise;
    paypalPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-tcs-paypal-sdk]');
      if (existing) {
        existing.addEventListener("load", () => resolve(window.paypal), {once:true});
        existing.addEventListener("error", reject, {once:true});
        if (window.paypal && window.paypal.HostedButtons) resolve(window.paypal);
        return;
      }
      const script = document.createElement("script");
      script.dataset.tcsPaypalSdk = "true";
      script.src = "https://www.paypal.com/sdk/js?client-id=" + encodeURIComponent(PAYPAL_CLIENT_ID) + "&components=hosted-buttons&disable-funding=venmo&currency=USD";
      script.onload = () => resolve(window.paypal);
      script.onerror = () => reject(new Error("PayPal SDK could not be loaded."));
      document.head.appendChild(script);
    });
    return paypalPromise;
  }
  async function showPaypal() {
    title.textContent = "Support The Choco Studios";
    copy.textContent = "Your contribution helps support independent work from The Choco Studios. PayPal processes the payment in USD.";
    regions.hidden = true;
    back.style.display = "inline-block";
    status.textContent = "Loading secure PayPal button…";
    try {
      const sdk = await loadPaypal();
      paypal.replaceChildren();
      sdk.HostedButtons({hostedButtonId: PAYPAL_BUTTON_ID}).render("#tcs-donate-paypal");
      status.textContent = "";
    } catch (error) {
      status.textContent = "PayPal could not be loaded. Please check your connection and try again.";
      paypal.replaceChildren();
    }
  }

  trigger.addEventListener("click", open);
  close.addEventListener("click", dismiss);
  backdrop.addEventListener("click", event => { if (event.target === backdrop) dismiss(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape" && backdrop.dataset.open === "true") dismiss(); });
  regions.addEventListener("click", event => {
    const choice = event.target.closest("[data-region]");
    if (!choice) return;
    if (choice.dataset.region === "id") window.location.assign(SAWERIA_URL);
    else showPaypal();
  });
  back.addEventListener("click", showRegions);
})();
